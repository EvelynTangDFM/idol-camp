import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ChatGateway } from '../chat/chat.gateway';
import { ScheduleService } from '../schedule/schedule.service';
import { PerformanceEngine } from '../../engines/performance.engine';
import { DirectorAgent } from '../../agents/director.agent';
import { buildSeasonLeaderboard } from '../game/leaderboard.util';

const GAME_TIMEZONE_OFFSET_HOURS = 8;
const GAME_TIMEZONE_OFFSET_MS = GAME_TIMEZONE_OFFSET_HOURS * 60 * 60 * 1000;

type PublicStats = {
  popularity: number;
  skills: Record<string, number>;
};

type PrivateStats = {
  energy: number;
  sanity: number;
  trust: number;
  vigilance: number;
};

@Injectable()
export class StorylineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatGateway: ChatGateway,
    private readonly scheduleService: ScheduleService,
    private readonly performanceEngine: PerformanceEngine,
    private readonly directorAgent: DirectorAgent,
  ) {}

  @Interval(60000)
  async processDayAdvance() {
    const idols = await this.prisma.idol.findMany();
    const now = new Date();

    for (const idol of idols) {
      await this.handleBoundaryConditions(idol.id);

      const expectedDay = this.computeExpectedDay(idol.gameStartDate, now);

      if (expectedDay <= idol.day && expectedDay <= 30) {
        await this.handleHiddenTagSpecialEvents(idol.id, idol.day);
        continue;
      }

      const targetDay = Math.min(expectedDay, 30);
      for (let nextDay = idol.day + 1; nextDay <= targetDay; nextDay++) {
        await this.prisma.idol.update({
          where: { id: idol.id },
          data: { day: nextDay },
        });

        const dayDate = this.resolveDayDate(idol.gameStartDate, nextDay);
        await this.scheduleService.initializeDaySchedule(
          idol.id,
          dayDate,
          nextDay === 1,
        );

        this.chatGateway.server.to(idol.id).emit('DAY_ADVANCE', {
          idolId: idol.id,
          day: nextDay,
        });

        await this.triggerStorylineForDay(idol.id, nextDay);
        await this.handleHiddenTagSpecialEvents(idol.id, nextDay);
        await this.updateLeaderboardSnapshot(idol.id, nextDay);
      }

      if (expectedDay > 30) {
        await this.settleGameIfNeeded(idol.id);
      }
    }
  }

  private computeExpectedDay(gameStartDate: Date, now: Date) {
    const nowGameClock = this.toGameClockDate(now);
    const startGameClock = this.toGameClockDate(gameStartDate);
    const firstDayEnd = new Date(startGameClock);
    firstDayEnd.setHours(24, 0, 0, 0);

    if (nowGameClock < firstDayEnd) return 1;

    const afterFirstDayMs = nowGameClock.getTime() - firstDayEnd.getTime();
    return 2 + Math.floor(afterFirstDayMs / 86400000);
  }

  private resolveDayDate(gameStartDate: Date, day: number) {
    const gameClockDate = this.toGameClockDate(gameStartDate);
    gameClockDate.setHours(0, 0, 0, 0);
    gameClockDate.setDate(gameClockDate.getDate() + (day - 1));
    return this.fromGameClockDate(gameClockDate);
  }

  private toGameClockDate(date: Date) {
    return new Date(date.getTime() + GAME_TIMEZONE_OFFSET_MS);
  }

  private fromGameClockDate(date: Date) {
    return new Date(date.getTime() - GAME_TIMEZONE_OFFSET_MS);
  }

  async triggerStorylineForDay(idolId: string, day: number) {
    const templates = await this.prisma.storylineTemplate.findMany({
      where: { triggerDay: day, isActive: true },
    });
    if (!templates.length) return;

    const template =
      templates.find((item) => item.source === 'MANUAL') ?? templates[0];
    const content = template.content as Record<string, any>;

    const storylineEvent = await this.prisma.eventLog.create({
      data: {
        idolId,
        type: 'STORYLINE',
        severity: this.storylineSeverity(String(content.type ?? 'STORYLINE')),
        content: {
          title: content.title ?? `Day ${day} 剧情`,
          scene_text: content.scene_text ?? '',
          type: content.type ?? 'STORYLINE',
          triggerDay: day,
        },
      },
    });
    this.chatGateway.server.to(idolId).emit('STORYLINE_EVENT', storylineEvent);

    if (content.type === 'PERFORMANCE' && content.performance_config) {
      await this.resolvePerformance(idolId, content);
    }

    if (content.has_decision && content.decision) {
      const decisionEvent = await this.prisma.eventLog.create({
        data: {
          idolId,
          type: 'DECISION',
          severity: 'MODERATE',
          content: {
            phase: 'PENDING',
            prompt: content.decision.prompt ?? '请选择',
            options: content.decision.options ?? [],
            chosen: null,
            outcome_text: null,
            effects_applied: null,
            storyline_event_id: storylineEvent.id,
          },
        },
      });
      this.chatGateway.server.to(idolId).emit('DECISION_PUSH', decisionEvent);
    }
  }

  async chooseDecision(input: {
    idolId: string;
    decisionEventId: string;
    optionKey: string;
  }) {
    const decisionEvent = await this.prisma.eventLog.findFirst({
      where: {
        id: input.decisionEventId,
        idolId: input.idolId,
        type: 'DECISION',
      },
    });
    if (!decisionEvent) {
      throw new Error('Decision event not found.');
    }

    const content = decisionEvent.content as Record<string, any>;
    if (content.phase !== 'PENDING') {
      throw new Error('Decision already resolved.');
    }

    const options = Array.isArray(content.options) ? content.options : [];
    const chosen = options.find((item: any) => item.key === input.optionKey);
    if (!chosen) {
      throw new Error('Decision option not found.');
    }

    const effects = (chosen.effects ?? {}) as Record<string, number>;
    await this.applyEffects(input.idolId, effects);

    const idol = await this.prisma.idol.findUnique({
      where: { id: input.idolId },
    });
    const outcome = await this.directorAgent.generateDecisionOutcome({
      idolName: idol?.name ?? '偶像',
      decisionPrompt: String(content.prompt ?? ''),
      chosenOptionLabel: String(chosen.label ?? chosen.key),
      effects,
    });

    const resolvedContent = {
      ...content,
      phase: 'RESOLVED',
      chosen: input.optionKey,
      outcome_text: outcome.outcome_text,
      effects_applied: effects,
    };

    const updated = await this.prisma.eventLog.update({
      where: { id: decisionEvent.id },
      data: { content: resolvedContent },
    });

    this.chatGateway.server.to(input.idolId).emit('DECISION_RESULT', updated);
    return updated;
  }

  private async resolvePerformance(idolId: string, storylineContent: Record<string, any>) {
    const idol = await this.prisma.idol.findUnique({
      where: { id: idolId },
    });
    if (!idol) return;

    const publicStats = idol.publicStats as unknown as PublicStats;
    const privateStats = idol.privateStats as unknown as PrivateStats;
    const traits = idol.traits as Record<string, number>;

    const result = this.performanceEngine.evaluate(
      {
        publicStats: { skills: publicStats.skills },
        privateStats: {
          energy: privateStats.energy ?? 100,
          sanity: privateStats.sanity ?? 70,
        },
        traits,
      },
      storylineContent.performance_config,
    );

    await this.applyEffects(idolId, result.effects);

    const narrative = await this.directorAgent.generatePerformanceNarrative({
      idolName: idol.name,
      grade: result.grade,
      score: result.score,
      effects: result.effects,
    });

    for (const item of narrative.timeline_events) {
      const event = await this.prisma.eventLog.create({
        data: {
          idolId,
          type: 'STORYLINE',
          severity: item.severity,
          content: {
            title: item.title,
            description: item.description,
            performance_result: {
              score: result.score,
              grade: result.grade,
              effects: result.effects,
            },
          },
        },
      });
      this.chatGateway.emitTimelineAlert(idolId, event);
    }
  }

  private async applyEffects(idolId: string, effects: Record<string, number>) {
    const idol = await this.prisma.idol.findUnique({
      where: { id: idolId },
    });
    if (!idol) return;

    const publicStats = idol.publicStats as unknown as PublicStats;
    const privateStats = idol.privateStats as unknown as PrivateStats;
    const nextPublic = {
      ...publicStats,
      skills: { ...publicStats.skills },
    };
    const nextPrivate = { ...privateStats };

    for (const [key, value] of Object.entries(effects)) {
      if (key in nextPublic.skills) {
        nextPublic.skills[key] = Math.max(
          0,
          Number(nextPublic.skills[key] ?? 0) + Number(value),
        );
        continue;
      }
      if (key === 'popularity') {
        nextPublic.popularity = Math.max(
          0,
          Number(nextPublic.popularity ?? 0) + Number(value),
        );
        continue;
      }
      if (key === 'energy') {
        nextPrivate.energy = this.clamp(
          Number(nextPrivate.energy ?? 100) + Number(value),
          0,
          100,
        );
        continue;
      }
      if (key === 'sanity') {
        nextPrivate.sanity = this.clamp(
          Number(nextPrivate.sanity ?? 70) + Number(value),
          0,
          100,
        );
        continue;
      }
      if (key === 'trust') {
        nextPrivate.trust = this.clamp(
          Number(nextPrivate.trust ?? 40) + Number(value),
          0,
          100,
        );
      }
    }

    await this.prisma.idol.update({
      where: { id: idolId },
      data: {
        publicStats: nextPublic,
        privateStats: nextPrivate,
      },
    });
  }

  private storylineSeverity(type: string): 'MINOR' | 'MODERATE' | 'MAJOR' {
    if (['PERFORMANCE', 'ELIMINATION', 'FINAL', 'SEMIFINAL'].includes(type)) {
      return 'MAJOR';
    }
    if (['MENTOR_MEETING', 'GROUP_ASSIGNMENT', 'FAN_MEETING'].includes(type)) {
      return 'MODERATE';
    }
    return 'MINOR';
  }

  private clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
  }

  private async settleGameIfNeeded(idolId: string) {
    const existing = await this.prisma.eventLog.findFirst({
      where: { idolId, type: 'GAME_OVER' },
      orderBy: { timestamp: 'desc' },
    });
    if (existing) return;

    const idol = await this.prisma.idol.findUnique({
      where: { id: idolId },
      include: { user: true },
    });
    if (!idol) return;

    const publicStats = idol.publicStats as unknown as PublicStats;
    const privateStats = idol.privateStats as unknown as PrivateStats;
    const skills = Object.values(publicStats.skills ?? {});
    const avgSkill = skills.length
      ? skills.reduce((sum, value) => sum + Number(value), 0) / skills.length
      : 0;
    const finalScore =
      Number(publicStats.popularity ?? 0) * 0.001 +
      avgSkill * 8 +
      Number(privateStats.trust ?? 40) * 1.5 +
      Number(privateStats.sanity ?? 70) * 0.8;

    const leaderboard = buildSeasonLeaderboard({
      idolId: idol.id,
      idolName: idol.name,
      day: idol.day,
      playerPopularity: Number(publicStats.popularity ?? 0),
    });
    const finalRank = leaderboard.find((item) => item.isPlayer)?.rank ?? 7;
    const endingText =
      finalRank === 1
        ? `${idol.name} 以压倒性热度夺得出道位，迎来高光结局。`
        : finalRank <= 3
          ? `${idol.name} 成功站上出道名单，完成了 30 天挑战。`
          : `${idol.name} 遗憾止步决赛，但积累了宝贵舞台经验。`;

    const gameOverEvent = await this.prisma.eventLog.create({
      data: {
        idolId,
        type: 'GAME_OVER',
        severity: 'MAJOR',
        content: {
          title: '赛季结算',
          description: endingText,
          final_rank: finalRank,
          final_score: Math.round(finalScore),
          popularity: Number(publicStats.popularity ?? 0),
          avg_skill: Number(avgSkill.toFixed(1)),
          user_funds: idol.user.funds,
        },
      },
    });

    this.chatGateway.emitTimelineAlert(idolId, gameOverEvent);
    this.chatGateway.server.to(idolId).emit('GAME_SETTLED', gameOverEvent);
  }

  private async updateLeaderboardSnapshot(idolId: string, day: number) {
    const idol = await this.prisma.idol.findUnique({
      where: { id: idolId },
    });
    if (!idol) return;

    const publicStats = idol.publicStats as unknown as PublicStats;
    const entries = buildSeasonLeaderboard({
      idolId,
      idolName: idol.name,
      day,
      playerPopularity: Number(publicStats.popularity ?? 0),
    });

    const snapshot = await this.prisma.eventLog.create({
      data: {
        idolId,
        type: 'LEADERBOARD_SNAPSHOT',
        severity: 'MINOR',
        content: { day, entries },
      },
    });

    this.chatGateway.server.to(idolId).emit('LEADERBOARD_UPDATE', entries);
    this.chatGateway.emitTimelineAlert(idolId, snapshot);
  }

  private async handleBoundaryConditions(idolId: string) {
    const idol = await this.prisma.idol.findUnique({
      where: { id: idolId },
      include: { user: true },
    });
    if (!idol) return;

    const privateStats = idol.privateStats as unknown as PrivateStats;
    const storyFlags = (idol.storyFlags ?? {}) as Record<string, unknown>;
    let nextStoryFlags = storyFlags;

    if (
      Number(privateStats.sanity ?? 70) <= 0 &&
      !Boolean(storyFlags.boundaryBreakdownTriggered)
    ) {
      const event = await this.prisma.eventLog.create({
        data: {
          idolId: idol.id,
          type: 'STORYLINE',
          severity: 'MAJOR',
          content: {
            title: '情绪崩溃',
            type: 'BOUNDARY_BREAKDOWN',
            description:
              '连续高压导致状态失衡，偶像进入短期崩溃期，后续安排风险显著上升。',
          },
        },
      });
      this.chatGateway.emitTimelineAlert(idol.id, event);
      nextStoryFlags = { ...nextStoryFlags, boundaryBreakdownTriggered: true };
    }

    if (
      Number(privateStats.trust ?? 40) <= 0 &&
      !Boolean(storyFlags.boundaryTrustBrokenTriggered)
    ) {
      const event = await this.prisma.eventLog.create({
        data: {
          idolId: idol.id,
          type: 'STORYLINE',
          severity: 'MAJOR',
          content: {
            title: '信任破裂',
            type: 'BOUNDARY_TRUST_BROKEN',
            description:
              '偶像对经纪人失去信任，暂时拒绝配合关键安排与临时干预。',
          },
        },
      });
      this.chatGateway.emitTimelineAlert(idol.id, event);
      nextStoryFlags = { ...nextStoryFlags, boundaryTrustBrokenTriggered: true };
    }

    if (
      Number(idol.user.funds ?? 0) <= 0 &&
      !Boolean(storyFlags.boundaryBankruptTriggered)
    ) {
      const event = await this.prisma.eventLog.create({
        data: {
          idolId: idol.id,
          type: 'STORYLINE',
          severity: 'MAJOR',
          content: {
            title: '资金耗尽',
            type: 'BOUNDARY_BANKRUPT',
            description: '公司资金触底，资本操作与资源投放将受到严重限制。',
          },
        },
      });
      this.chatGateway.emitTimelineAlert(idol.id, event);
      nextStoryFlags = { ...nextStoryFlags, boundaryBankruptTriggered: true };
    }

    if (nextStoryFlags !== storyFlags) {
      await this.prisma.idol.update({
        where: { id: idol.id },
        data: { storyFlags: nextStoryFlags as Prisma.InputJsonValue },
      });
    }
  }

  private async handleHiddenTagSpecialEvents(idolId: string, day: number) {
    const idol = await this.prisma.idol.findUnique({
      where: { id: idolId },
    });
    if (!idol) return;

    const storyFlags = (idol.storyFlags ?? {}) as Record<string, unknown>;
    const traits = (idol.traits ?? {}) as Record<string, unknown>;
    const hiddenTags = Array.isArray(traits.hidden_tags)
      ? (traits.hidden_tags as unknown[]).map((item) => String(item))
      : [];
    const hasGreenTea = hiddenTags.some((tag) => tag.includes('绿茶'));
    const hasSecretTalent = hiddenTags.some((tag) => tag.includes('隐藏才华'));
    const publicStats = idol.publicStats as unknown as PublicStats;

    let nextStoryFlags = storyFlags;
    let nextPublic = publicStats;

    if (hasGreenTea && day >= 12 && !Boolean(storyFlags.specialGreenTeaTriggered)) {
      nextPublic = {
        ...nextPublic,
        popularity: Math.max(0, Number(nextPublic.popularity ?? 0) - 3500),
      };
      const event = await this.prisma.eventLog.create({
        data: {
          idolId,
          type: 'STORYLINE',
          severity: 'MAJOR',
          content: {
            title: '人设翻车',
            type: 'SPECIAL_GREEN_TEA_BACKFIRE',
            description:
              '“耿直人设”相关物料被质疑，舆论反噬导致热度和口碑同步下滑。',
            effects: { popularity: -3500 },
          },
        },
      });
      this.chatGateway.emitTimelineAlert(idolId, event);
      nextStoryFlags = { ...nextStoryFlags, specialGreenTeaTriggered: true };
    }

    if (
      hasSecretTalent &&
      day >= 16 &&
      !Boolean(storyFlags.specialSecretTalentTriggered)
    ) {
      const skillKeys = Object.keys(nextPublic.skills ?? {});
      if (skillKeys.length > 0) {
        const awakenIdx = Math.floor((day + skillKeys.length) % skillKeys.length);
        const awakenSkill = skillKeys[awakenIdx];
        nextPublic = {
          ...nextPublic,
          skills: {
            ...nextPublic.skills,
            [awakenSkill]: Math.max(
              0,
              Number(nextPublic.skills[awakenSkill] ?? 0) + 30,
            ),
          },
        };
        const event = await this.prisma.eventLog.create({
          data: {
            idolId,
            type: 'STORYLINE',
            severity: 'MAJOR',
            content: {
              title: '隐藏天赋觉醒',
              type: 'SPECIAL_SECRET_TALENT_AWAKEN',
              description: `${idol.name} 在关键训练中突然开窍，${awakenSkill} 能力显著提升。`,
              effects: { [awakenSkill]: 30 },
            },
          },
        });
        this.chatGateway.emitTimelineAlert(idolId, event);
      }
      nextStoryFlags = { ...nextStoryFlags, specialSecretTalentTriggered: true };
    }

    if (nextStoryFlags !== storyFlags || nextPublic !== publicStats) {
      await this.prisma.idol.update({
        where: { id: idolId },
        data: {
          storyFlags: nextStoryFlags as Prisma.InputJsonValue,
          publicStats: nextPublic,
        },
      });
    }
  }
}
