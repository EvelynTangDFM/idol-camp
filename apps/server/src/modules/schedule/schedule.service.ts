import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { ArbiterAgent } from '../../agents/arbiter.agent';
import { DirectorAgent } from '../../agents/director.agent';

const GAME_TIMEZONE_OFFSET_HOURS = 8;
const GAME_TIMEZONE_OFFSET_MS = GAME_TIMEZONE_OFFSET_HOURS * 60 * 60 * 1000;

type PublicStats = {
  popularity: number;
  skills: {
    vocal: number;
    dance: number;
    rap: number;
    visual: number;
    variety: number;
  };
};

type PrivateStats = {
  energy: number;
  sanity: number;
  trust: number;
  vigilance: number;
};

@Injectable()
export class ScheduleService {
  private readonly logger = new Logger(ScheduleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly arbiterAgent: ArbiterAgent,
    private readonly directorAgent: DirectorAgent,
  ) {}

  @Interval(60000)
  async settleSchedulesInterval() {
    await this.settleDueSchedules();
  }

  async initializeDaySchedule(idolId: string, dayDate: Date, isFirstDay = false) {
    const dayWindow = this.buildDayWindow(dayDate);
    const existing = await this.prisma.schedule.count({
      where: {
        idolId,
        startTime: {
          gte: dayWindow.startUtc,
          lt: dayWindow.endUtc,
        },
      },
    });
    if (existing > 0) return;

    const idol = await this.prisma.idol.findUnique({ where: { id: idolId } });
    if (!idol) return;

    const gameStart = this.toGameClockDate(idol.gameStartDate);
    const firstStartHour =
      gameStart.getMinutes() > 0 || gameStart.getSeconds() > 0
        ? Math.min(23, gameStart.getHours() + 1)
        : gameStart.getHours();
    const startHour = isFirstDay ? firstStartHour : 0;

    const activities = await this.prisma.scheduleActivityConfig.findMany();
    const activityNames = activities.map((a) => a.activity);

    let template: Array<{ activity: string; startHour: number; durationHours: number }>;
    try {
      template = await this.directorAgent.generateDaySchedule({
        idolName: idol.name,
        traits: JSON.stringify(idol.traits),
        day: idol.day,
        startHour,
        availableActivities: activityNames,
      });
    } catch (err) {
      this.logger.warn(`AI schedule generation failed, using fallback: ${err}`);
      template = this.directorAgent['fallbackSchedule'](startHour);
    }

    const scheduleRows = template.map((item) => {
      const start = this.toGameClockDate(dayWindow.startUtc);
      start.setHours(item.startHour, 0, 0, 0);
      const end = new Date(start.getTime() + item.durationHours * 60 * 60 * 1000);
      return {
        idolId,
        activity: item.activity,
        startTime: this.fromGameClockDate(start),
        endTime: this.fromGameClockDate(end),
      };
    });

    await this.prisma.schedule.createMany({
      data: scheduleRows,
    });
  }

  async getDaySchedule(idolId: string) {
    await this.settleDueSchedules(idolId);

    const idol = await this.prisma.idol.findUnique({ where: { id: idolId } });
    if (!idol) throw new NotFoundException('Idol not found.');

    const targetDate = this.resolveDayDate(idol.gameStartDate, idol.day);
    const dayWindow = this.buildDayWindow(targetDate);
    await this.initializeDaySchedule(idolId, targetDate, idol.day === 1);

    const schedules = await this.prisma.schedule.findMany({
      where: {
        idolId,
        startTime: {
          gte: dayWindow.startUtc,
          lt: dayWindow.endUtc,
        },
      },
      orderBy: { startTime: 'asc' },
    });

    return {
      idolId,
      day: idol.day,
      date: targetDate.toISOString(),
      schedules,
    };
  }

  async intervene(input: { idolId: string; intent: string }) {
    const intent = input.intent?.trim();
    if (!intent) throw new BadRequestException('intent is required.');

    await this.settleDueSchedules(input.idolId);

    const idol = await this.prisma.idol.findUnique({ where: { id: input.idolId } });
    if (!idol) throw new NotFoundException('Idol not found.');
    const privateStats = idol.privateStats as unknown as PrivateStats;

    if (Number(privateStats.trust ?? 40) <= 0) {
      return {
        accept: false,
        reason: '信任已归零，当前拒绝配合行程干预。',
        actionTrigger: 'TRUST_BROKEN',
      };
    }

    const currentSchedule = await this.prisma.schedule.findFirst({
      where: {
        idolId: idol.id,
        startTime: { lte: new Date() },
        endTime: { gte: new Date() },
      },
      orderBy: { startTime: 'asc' },
    });

    const decision = await this.arbiterAgent.decide({
      idolName: idol.name,
      traitsDescription: JSON.stringify(idol.traits),
      trust: privateStats.trust ?? 40,
      sanity: privateStats.sanity ?? 70,
      energy: privateStats.energy ?? 100,
      currentSchedule: currentSchedule?.activity ?? 'UNKNOWN',
      userIntent: intent,
    });

    if (!decision.accept || !currentSchedule) {
      return {
        accept: false,
        reason: decision.reason_for_user,
        actionTrigger: 'NONE',
      };
    }

    const upperIntent = intent.toUpperCase();
    let updatedActivity = currentSchedule.activity;
    if (upperIntent.includes('REST') || intent.includes('休息')) {
      updatedActivity = 'REST';
    } else if (upperIntent.includes('DANCE') || intent.includes('舞')) {
      updatedActivity = 'DANCE_TRAINING';
    } else if (upperIntent.includes('VOCAL') || intent.includes('声乐')) {
      updatedActivity = 'VOCAL_TRAINING';
    } else if (upperIntent.includes('RAP') || intent.includes('说唱')) {
      updatedActivity = 'RAP_TRAINING';
    }

    const updated = await this.prisma.schedule.update({
      where: { id: currentSchedule.id },
      data: { activity: updatedActivity },
    });

    return {
      accept: true,
      reason: decision.reason_for_user,
      actionTrigger: decision.action_trigger,
      schedule: updated,
    };
  }

  async settleDueSchedules(idolId?: string) {
    const now = new Date();
    const dueSchedules = await this.prisma.schedule.findMany({
      where: {
        isCompleted: false,
        endTime: { lte: now },
        ...(idolId ? { idolId } : {}),
      },
      orderBy: { endTime: 'asc' },
      include: { idol: true },
    });

    for (const schedule of dueSchedules) {
      await this.settleOneSchedule(schedule.idolId, schedule.id);
    }
  }

  private async settleOneSchedule(idolId: string, scheduleId: string) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id: scheduleId },
    });
    if (!schedule || schedule.isCompleted) return;

    const idol = await this.prisma.idol.findUnique({ where: { id: idolId } });
    if (!idol) return;

    const config = await this.prisma.scheduleActivityConfig.findUnique({
      where: { activity: schedule.activity },
    });
    if (!config) {
      await this.prisma.schedule.update({
        where: { id: schedule.id },
        data: { isCompleted: true },
      });
      return;
    }

    const publicStats = idol.publicStats as unknown as PublicStats;
    const privateStats = idol.privateStats as unknown as PrivateStats;
    const traits = idol.traits as Record<string, number>;

    const stateMultiplier = Math.min(
      this.energyMultiplier(privateStats.energy ?? 100),
      this.sanityMultiplier(privateStats.sanity ?? 70),
    );
    const interactionMultiplier = await this.interactionMultiplier(
      idolId,
      schedule.startTime,
      schedule.endTime,
      privateStats.trust ?? 40,
    );
    const traitMultiplier = this.traitMultiplier(schedule.activity, traits);
    const energyCostRate = Number(traits.energyCostRate ?? 1);

    const baseRewards = (config.baseRewards ?? {}) as Record<string, number>;
    const baseCosts = (config.baseCosts ?? {}) as Record<string, number>;

    const nextSkills = { ...publicStats.skills };
    for (const [skill, baseValue] of Object.entries(baseRewards)) {
      if (!(skill in nextSkills)) continue;
      const value =
        Number(baseValue) * stateMultiplier * interactionMultiplier * traitMultiplier;
      nextSkills[skill as keyof typeof nextSkills] += Math.round(value);
    }

    let nextEnergy = privateStats.energy ?? 100;
    let nextSanity = privateStats.sanity ?? 70;
    let nextTrust = privateStats.trust ?? 40;

    if (typeof baseCosts.energy === 'number') {
      const delta =
        baseCosts.energy < 0
          ? Math.round(baseCosts.energy * energyCostRate)
          : Math.round(baseCosts.energy);
      nextEnergy += delta;
    }
    if (typeof baseCosts.sanity === 'number') {
      nextSanity += Math.round(baseCosts.sanity);
    }
    if (typeof baseCosts.trust === 'number') {
      nextTrust += Math.round(baseCosts.trust);
    }

    nextEnergy = this.clamp(nextEnergy, 0, 100);
    nextSanity = this.clamp(nextSanity, 0, 100);
    nextTrust = this.clamp(nextTrust, 0, 100);

    await this.prisma.idol.update({
      where: { id: idolId },
      data: {
        publicStats: {
          ...publicStats,
          skills: nextSkills,
        },
        privateStats: {
          ...privateStats,
          energy: nextEnergy,
          sanity: nextSanity,
          trust: nextTrust,
        },
      },
    });

    await this.prisma.schedule.update({
      where: { id: schedule.id },
      data: { isCompleted: true },
    });
  }

  private async interactionMultiplier(
    idolId: string,
    startTime: Date,
    endTime: Date,
    trust: number,
  ) {
    const chatEvents = await this.prisma.eventLog.findMany({
      where: {
        idolId,
        type: 'CHAT_INTERACTION',
        timestamp: {
          gte: startTime,
          lte: endTime,
        },
      },
      orderBy: { timestamp: 'desc' },
      take: 5,
    });

    if (!chatEvents.length) return 1;

    let aggregate = 0;
    let positiveCount = 0;
    let negativeCount = 0;
    for (let idx = 0; idx < chatEvents.length; idx++) {
      const content = chatEvents[idx].content as Record<string, unknown>;
      const weight = Math.max(0.4, 1 - idx * 0.15);
      const quality = String(content.interaction_quality ?? 'NEUTRAL');
      const moodDelta = Number(content.mood_delta ?? 0);
      const storedScore = Number(content.interaction_score);

      let score = 0;
      if (Number.isFinite(storedScore)) {
        score = storedScore;
      } else if (quality === 'POSITIVE') {
        score = 1 + moodDelta / 20;
      } else if (quality === 'NEGATIVE') {
        score = -1 + moodDelta / 20;
      } else {
        score = moodDelta / 20;
      }

      if (quality === 'POSITIVE') positiveCount += 1;
      if (quality === 'NEGATIVE') negativeCount += 1;
      aggregate += score * weight;
    }

    let multiplier = 1 + aggregate * 0.12;
    if (positiveCount > negativeCount && trust >= 60) {
      multiplier += 0.08;
    } else if (negativeCount > positiveCount && trust < 40) {
      multiplier -= 0.08;
    }

    return this.clamp(multiplier, 0.65, 1.5);
  }

  private energyMultiplier(energy: number) {
    if (energy > 60) return 1;
    if (energy >= 30) return 0.7;
    return 0.4;
  }

  private sanityMultiplier(sanity: number) {
    if (sanity > 50) return 1;
    if (sanity >= 20) return 0.8;
    return 0.5;
  }

  private traitMultiplier(activity: string, traits: Record<string, number>) {
    let multiplier = Number(traits.trainingEfficiency ?? 1);
    if (activity === 'DANCE_TRAINING' && typeof traits.danceBonus === 'number') {
      multiplier *= Number(traits.danceBonus);
    }
    if (activity === 'BEAUTY_CARE' && typeof traits.visualBonus === 'number') {
      multiplier *= Number(traits.visualBonus);
    }
    return multiplier;
  }

  private clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
  }

  private resolveDayDate(gameStartDate: Date, day: number) {
    const gameClockDate = this.toGameClockDate(gameStartDate);
    gameClockDate.setHours(0, 0, 0, 0);
    gameClockDate.setDate(gameClockDate.getDate() + (day - 1));
    return this.fromGameClockDate(gameClockDate);
  }

  private buildDayWindow(dayDateUtc: Date) {
    const gameClockDayStart = this.toGameClockDate(dayDateUtc);
    gameClockDayStart.setHours(0, 0, 0, 0);
    const startUtc = this.fromGameClockDate(gameClockDayStart);
    const endUtc = new Date(startUtc.getTime() + 24 * 60 * 60 * 1000);
    return { startUtc, endUtc };
  }

  private toGameClockDate(date: Date) {
    return new Date(date.getTime() + GAME_TIMEZONE_OFFSET_MS);
  }

  private fromGameClockDate(date: Date) {
    return new Date(date.getTime() - GAME_TIMEZONE_OFFSET_MS);
  }
}
