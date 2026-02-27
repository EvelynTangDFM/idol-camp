import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { IdolService } from '../idol/idol.service';
import { CurfewService } from '../chat/curfew.service';
import { MarketService } from '../market/market.service';
import { buildSeasonLeaderboard } from './leaderboard.util';

@Injectable()
export class GameService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idolService: IdolService,
    private readonly curfewService: CurfewService,
    private readonly marketService: MarketService,
  ) {}

  async getState(idolId: string) {
    const idol = await this.prisma.idol.findUnique({
      where: { id: idolId },
      include: { user: true },
    });
    if (!idol) {
      throw new NotFoundException('Idol not found.');
    }

    const [
      status,
      marketActions,
      timelineEvents,
      messages,
      curfew,
      billboard,
      leaderboardSnapshot,
    ] =
      await Promise.all([
        this.idolService.getStatus(idolId),
        this.prisma.marketActionTemplate.findMany({
          where: { isActive: true },
          orderBy: { costFunds: 'asc' },
        }),
        this.prisma.eventLog.findMany({
          where: {
            idolId,
            type: {
              notIn: [
                'CHAT_INTERACTION',
                'LEADERBOARD_SNAPSHOT',
                'MARKET_PENDING',
              ],
            },
          },
          orderBy: { timestamp: 'desc' },
          take: 30,
        }),
        this.prisma.message.findMany({
          where: { idolId },
          orderBy: { timestamp: 'asc' },
          take: 100,
        }),
        this.curfewService.getStatus(idolId),
        this.marketService.buildBillboard(idolId),
        this.prisma.eventLog.findFirst({
          where: { idolId, type: 'LEADERBOARD_SNAPSHOT' },
          orderBy: { timestamp: 'desc' },
        }),
      ]);

    const pendingDecision = timelineEvents.find((event) => {
      if (event.type !== 'DECISION') return false;
      const content = event.content as Record<string, unknown>;
      return content.phase === 'PENDING';
    });

    const latestStorylineEvent = timelineEvents.find(
      (event) => event.type === 'STORYLINE',
    );
    const finalSettlement = timelineEvents.find((event) => event.type === 'GAME_OVER');
    const leaderboard = Array.isArray(
      (leaderboardSnapshot?.content as Record<string, unknown> | undefined)?.entries,
    )
      ? ((leaderboardSnapshot?.content as Record<string, any>).entries as Array<{
          rank: number;
          name: string;
          popularity: number;
          score: number;
          isPlayer: boolean;
          isNpc: boolean;
        }>)
      : buildSeasonLeaderboard({
          idolId: idol.id,
          idolName: idol.name,
          day: idol.day,
          playerPopularity: Number(
            (idol.publicStats as Record<string, any>).popularity ?? 0,
          ),
        });

    return {
      idol: {
        id: idol.id,
        name: idol.name,
        day: idol.day,
        publicStats: idol.publicStats,
        statusText: status.statusText,
      },
      user: {
        id: idol.user.id,
        funds: idol.user.funds,
      },
      timelineEvents,
      billboard,
      marketActions,
      pendingDecision: pendingDecision ?? null,
      storylineOverlay: latestStorylineEvent ?? null,
      finalSettlement: finalSettlement ?? null,
      leaderboard,
      isChatLocked: curfew.isLocked,
      chatLockExpiry: curfew.lockExpiry,
      messages,
    };
  }
}
