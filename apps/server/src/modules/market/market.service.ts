import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { ChatGateway } from '../chat/chat.gateway';
import { DirectorAgent } from '../../agents/director.agent';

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
export class MarketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatGateway: ChatGateway,
    private readonly directorAgent: DirectorAgent,
  ) {}

  @Interval(60000)
  async settlePendingMarketActions() {
    const now = Date.now();
    const pending = await this.prisma.eventLog.findMany({
      where: {
        type: 'MARKET_PENDING',
      },
      orderBy: { timestamp: 'asc' },
      take: 50,
    });

    for (const event of pending) {
      const content = event.content as Record<string, any>;
      if (content.status !== 'PENDING') continue;
      if (Number(content.settleAt ?? 0) > now) continue;
      await this.settleOne(event.id);
    }
  }

  async getActions() {
    const actions = await this.prisma.marketActionTemplate.findMany({
      where: { isActive: true },
      orderBy: { costFunds: 'asc' },
    });
    return { actions };
  }

  async execute(input: { idolId: string; actionId: string }) {
    const idol = await this.prisma.idol.findUnique({
      where: { id: input.idolId },
      include: { user: true },
    });
    if (!idol) throw new NotFoundException('Idol not found.');

    const action = await this.prisma.marketActionTemplate.findUnique({
      where: { actionId: input.actionId },
    });
    if (!action || !action.isActive) {
      throw new NotFoundException('Market action not found.');
    }

    if (idol.user.funds < action.costFunds) {
      throw new BadRequestException('Insufficient funds.');
    }

    await this.prisma.user.update({
      where: { id: idol.user.id },
      data: { funds: idol.user.funds - action.costFunds },
    });
    this.chatGateway.emitStatsUpdate(idol.id, {
      idolId: idol.id,
      publicStats: idol.publicStats,
      privateStats: idol.privateStats,
      funds: idol.user.funds - action.costFunds,
    });

    const settleAt = Date.now() + 60 * 60 * 1000;
    const pending = await this.prisma.eventLog.create({
      data: {
        idolId: idol.id,
        type: 'MARKET_PENDING',
        severity: 'MINOR',
        content: {
          status: 'PENDING',
          settleAt,
          actionId: action.actionId,
          actionName: action.name,
          costFunds: action.costFunds,
        },
      },
    });

    return {
      queued: true,
      settleAt,
      pendingEventId: pending.id,
      action: {
        actionId: action.actionId,
        name: action.name,
        costFunds: action.costFunds,
      },
      user: {
        id: idol.user.id,
        funds: idol.user.funds - action.costFunds,
      },
    };
  }

  private async settleOne(pendingEventId: string) {
    const pendingEvent = await this.prisma.eventLog.findUnique({
      where: { id: pendingEventId },
    });
    if (!pendingEvent) return;
    const pending = pendingEvent.content as Record<string, any>;
    if (pending.status !== 'PENDING') return;

    const idol = await this.prisma.idol.findUnique({
      where: { id: pendingEvent.idolId },
      include: { user: true },
    });
    if (!idol) return;

    const action = await this.prisma.marketActionTemplate.findUnique({
      where: { actionId: String(pending.actionId) },
    });
    if (!action) return;

    const publicStats = idol.publicStats as unknown as PublicStats;
    const privateStats = idol.privateStats as unknown as PrivateStats;

    const checkRule = action.checkRule as Record<string, any>;
    const targetSkill = String(checkRule.target_skill ?? '');
    const targetStat = String(checkRule.target_stat ?? '');
    const threshold = Number(checkRule.threshold ?? 0);
    const currentSkill = Number(publicStats.skills[targetSkill] ?? 0);
    const currentStat =
      targetStat in privateStats
        ? Number(privateStats[targetStat as keyof PrivateStats] ?? 0)
        : targetStat === 'popularity'
          ? Number(publicStats.popularity ?? 0)
          : 0;
    const checkValue = targetSkill ? currentSkill : currentStat;
    const success = checkValue >= threshold;

    const outcome = (success
      ? action.successOutcome
      : action.failureOutcome) as Record<string, any>;
    const effects = (outcome.effects ?? {}) as Record<string, number>;

    const nextPublic: PublicStats = {
      ...publicStats,
      skills: { ...publicStats.skills },
      popularity: Number(publicStats.popularity ?? 0),
    };
    const nextPrivate: PrivateStats = {
      ...privateStats,
      energy: Number(privateStats.energy ?? 100),
      sanity: Number(privateStats.sanity ?? 70),
      trust: Number(privateStats.trust ?? 40),
      vigilance: Number(privateStats.vigilance ?? 0),
    };

    for (const [key, value] of Object.entries(effects)) {
      if (key in nextPublic.skills) {
        nextPublic.skills[key] = Math.max(
          0,
          Number(nextPublic.skills[key] ?? 0) + Number(value),
        );
        continue;
      }
      if (key === 'popularity') {
        nextPublic.popularity = Math.max(0, nextPublic.popularity + Number(value));
        continue;
      }
      if (key === 'energy') {
        nextPrivate.energy = this.clamp(nextPrivate.energy + Number(value), 0, 100);
        continue;
      }
      if (key === 'sanity') {
        nextPrivate.sanity = this.clamp(nextPrivate.sanity + Number(value), 0, 100);
        continue;
      }
      if (key === 'trust') {
        nextPrivate.trust = this.clamp(nextPrivate.trust + Number(value), 0, 100);
      }
    }

    await this.prisma.idol.update({
      where: { id: idol.id },
      data: {
        publicStats: nextPublic,
        privateStats: nextPrivate,
      },
    });

    await this.prisma.eventLog.update({
      where: { id: pendingEvent.id },
      data: {
        content: {
          ...pending,
          status: 'SETTLED',
          success,
          effects,
        },
      },
    });

    const narrative = await this.directorAgent.generateMarketNarrative({
      idolName: idol.name,
      actionName: action.name,
      success,
      effects,
    });

    const marketResult = await this.prisma.eventLog.create({
      data: {
        idolId: idol.id,
        type: 'MARKET_RESULT',
        severity: success ? 'MODERATE' : 'MAJOR',
        content: {
          title: narrative.title,
          description: narrative.description,
          actionId: action.actionId,
          success,
          effects,
          keyword: narrative.keyword,
          heat: Math.max(1000, nextPublic.popularity),
        },
      },
    });

    this.chatGateway.emitTimelineAlert(idol.id, marketResult);
    this.chatGateway.emitStatsUpdate(idol.id, {
      idolId: idol.id,
      publicStats: nextPublic,
      privateStats: nextPrivate,
      funds: idol.user.funds,
    });

    const billboard = await this.buildBillboard(idol.id);
    this.chatGateway.emitBillboardUpdate(idol.id, billboard);
  }

  async buildBillboard(idolId: string) {
    const entries = await this.prisma.eventLog.findMany({
      where: {
        idolId,
        type: 'MARKET_RESULT',
      },
      orderBy: { timestamp: 'desc' },
      take: 10,
    });

    return entries.map((item, idx) => {
      const content = item.content as Record<string, any>;
      return {
        rank: idx + 1,
        keyword: String(content.keyword ?? content.title ?? '热搜词条'),
        heat: Number(content.heat ?? 1000 - idx * 50),
      };
    });
  }

  private clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
  }
}
