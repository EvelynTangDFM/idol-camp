import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ChatGateway } from './chat.gateway';
import { PersonaAgent } from '../../agents/persona.agent';
import { CurfewService } from './curfew.service';
import { ScheduleService } from '../schedule/schedule.service';

type PrivateStats = {
  energy: number;
  sanity: number;
  trust: number;
  vigilance: number;
};

type EventLogContent = Record<string, unknown>;
type LeaderboardEntry = {
  rank?: number;
  name?: string;
  popularity?: number;
  score?: number;
  isPlayer?: boolean;
};
type ReplySegment = {
  text: string;
  delay_ms: number;
};

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatGateway: ChatGateway,
    private readonly personaAgent: PersonaAgent,
    private readonly curfewService: CurfewService,
    private readonly scheduleService: ScheduleService,
  ) {}

  async getHistory(idolId: string) {
    const idol = await this.prisma.idol.findUnique({ where: { id: idolId } });
    if (!idol) {
      throw new NotFoundException('Idol not found.');
    }

    const isSleepTime = await this.isSleepTime(idol.id);
    await this.curfewService.guardBeforeChat(idol.id, isSleepTime);

    const messages = await this.prisma.message.findMany({
      where: { idolId },
      orderBy: { timestamp: 'asc' },
      take: 100,
    });
    return { idolId, messages };
  }

  private static readonly INTERVENE_PREFIXES = ['/干预 ', '/干预', '/intervene '];

  private extractInterveneIntent(content: string): string | null {
    for (const prefix of ChatService.INTERVENE_PREFIXES) {
      if (content.startsWith(prefix)) {
        return content.slice(prefix.length).trim() || null;
      }
    }
    return null;
  }

  async sendMessage(input: { idolId: string; content: string }) {
    const content = input.content?.trim();
    if (!content) {
      throw new BadRequestException('Message content is required.');
    }

    const idol = await this.prisma.idol.findUnique({
      where: { id: input.idolId },
    });
    if (!idol) {
      throw new NotFoundException('Idol not found.');
    }

    const interveneIntent = this.extractInterveneIntent(content);
    if (interveneIntent) {
      return this.handleInterveneViaChat(idol, content, interveneIntent);
    }

    const userMessage = await this.prisma.message.create({
      data: {
        idolId: idol.id,
        sender: 'USER',
        content,
        readStatus: 'sent',
      },
    });
    this.chatGateway.emitChatMessage(idol.id, userMessage);

    const recentMessages = await this.prisma.message.findMany({
      where: { idolId: idol.id },
      orderBy: { timestamp: 'desc' },
      take: 10,
    });
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    const [
      currentSchedule,
      todaySchedules,
      todayEvents,
      leaderboardSnapshot,
      interactionEvents,
      storylineEvents,
    ] = await Promise.all([
      this.prisma.schedule.findFirst({
        where: {
          idolId: idol.id,
          startTime: { lte: now },
          endTime: { gte: now },
        },
        orderBy: { startTime: 'asc' },
      }),
      this.prisma.schedule.findMany({
        where: {
          idolId: idol.id,
          startTime: { gte: todayStart, lt: todayEnd },
        },
        orderBy: { startTime: 'asc' },
      }),
      this.prisma.eventLog.findMany({
        where: {
          idolId: idol.id,
          timestamp: { gte: todayStart, lt: todayEnd },
          type: {
            notIn: ['CHAT_INTERACTION', 'LEADERBOARD_SNAPSHOT', 'MARKET_PENDING'],
          },
        },
        orderBy: { timestamp: 'desc' },
        take: 20,
      }),
      this.prisma.eventLog.findFirst({
        where: { idolId: idol.id, type: 'LEADERBOARD_SNAPSHOT' },
        orderBy: { timestamp: 'desc' },
      }),
      this.prisma.eventLog.findMany({
        where: {
          idolId: idol.id,
          type: 'CHAT_INTERACTION',
          timestamp: { gte: todayStart, lt: todayEnd },
        },
        orderBy: { timestamp: 'desc' },
        take: 5,
      }),
      this.prisma.eventLog.findMany({
        where: {
          idolId: idol.id,
          type: 'STORYLINE',
        },
        orderBy: { timestamp: 'desc' },
        take: 40,
      }),
    ]);

    const privateStats = idol.privateStats as unknown as PrivateStats;
    const reply = await this.personaAgent.reply({
      idolName: idol.name,
      traitsDescription: JSON.stringify(idol.traits),
      energy: privateStats.energy ?? 100,
      sanity: privateStats.sanity ?? 70,
      trust: privateStats.trust ?? 40,
      currentActivitySummary: this.buildCurrentActivitySummary(currentSchedule?.activity),
      todayScheduleSummary: this.buildTodayScheduleSummary(todaySchedules, now),
      todayEventsSummary: this.buildTodayEventsSummary(todayEvents),
      dailyRankSummary: this.buildDailyRankSummary(leaderboardSnapshot?.content),
      interactionSummary: this.buildInteractionSummary(interactionEvents),
      resolvedType1StorylineSummary: this.buildResolvedType1StorylineSummary(storylineEvents),
      chatHistory: recentMessages
        .reverse()
        .map((message) => ({ sender: message.sender, content: message.content })),
      userMessage: content,
    });

    const updatedSanity = Math.min(
      100,
      Math.max(0, (privateStats.sanity ?? 70) + reply.mood_delta),
    );
    await this.prisma.idol.update({
      where: { id: idol.id },
      data: {
        privateStats: {
          ...privateStats,
          sanity: updatedSanity,
        },
      },
    });

    const interactionScore = this.calculateInteractionScore(
      reply.interaction_quality,
      reply.mood_delta,
    );

    void this.schedulePersonaReply({
      idolId: idol.id,
      userMessageId: userMessage.id,
      interactionQuality: reply.interaction_quality,
      moodDelta: reply.mood_delta,
      interactionScore,
      replyAfterMs: reply.reply_after_ms,
      messages: reply.messages,
    });

    return {
      userMessage,
      idolMessage: null,
      interactionQuality: reply.interaction_quality,
      moodDelta: reply.mood_delta,
      queued: true,
      replyAfterMs: this.clampDelay(reply.reply_after_ms, 0, 40 * 60 * 1000),
    };
  }

  private async handleInterveneViaChat(
    idol: { id: string; name: string },
    rawContent: string,
    intent: string,
  ) {
    const userMessage = await this.prisma.message.create({
      data: {
        idolId: idol.id,
        sender: 'USER',
        content: rawContent,
        readStatus: 'sent',
      },
    });
    this.chatGateway.emitChatMessage(idol.id, userMessage);

    const result = await this.scheduleService.intervene({
      idolId: idol.id,
      intent,
    });

    const replyText = result.accept
      ? `[行程干预] 已接受：${result.reason}`
      : `[行程干预] 被拒绝：${result.reason}`;

    const readMessage = await this.prisma.message.update({
      where: { id: userMessage.id },
      data: { readStatus: 'read' },
    });
    this.chatGateway.emitChatRead(idol.id, {
      messageId: readMessage.id,
      readStatus: readMessage.readStatus,
    });

    const idolMessage = await this.prisma.message.create({
      data: {
        idolId: idol.id,
        sender: 'IDOL',
        content: replyText,
      },
    });
    this.chatGateway.emitChatMessage(idol.id, idolMessage);

    if (result.accept) {
      const daySchedule = await this.scheduleService.getDaySchedule(idol.id);
      this.chatGateway.emitScheduleUpdate(idol.id, daySchedule.schedules);
    }

    return {
      userMessage: readMessage,
      idolMessage,
      interactionQuality: result.accept ? 'POSITIVE' : 'NEUTRAL',
      moodDelta: 0,
      intervene: result,
    };
  }

  private async isSleepTime(idolId: string) {
    const now = new Date();
    const currentSchedule = await this.prisma.schedule.findFirst({
      where: {
        idolId,
        startTime: { lte: now },
        endTime: { gte: now },
      },
      orderBy: { startTime: 'asc' },
    });

    if (currentSchedule?.activity === 'SLEEP') {
      return true;
    }

    const hour = now.getHours();
    return hour >= 23 || hour < 7;
  }

  private calculateInteractionScore(
    quality: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE',
    moodDelta: number,
  ) {
    const qualityBase =
      quality === 'POSITIVE' ? 1 : quality === 'NEGATIVE' ? -1 : 0;
    return Math.max(-2, Math.min(2, qualityBase + moodDelta / 20));
  }

  private async schedulePersonaReply(input: {
    idolId: string;
    userMessageId: string;
    interactionQuality: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
    moodDelta: number;
    interactionScore: number;
    replyAfterMs: number;
    messages: ReplySegment[];
  }) {
    try {
      const replyAfterMs = this.clampDelay(input.replyAfterMs, 0, 40 * 60 * 1000);
      await this.delay(replyAfterMs);

      const readMessage = await this.prisma.message
        .update({
          where: { id: input.userMessageId },
          data: { readStatus: 'read' },
        })
        .catch(() => null);
      if (readMessage) {
        this.chatGateway.emitChatRead(input.idolId, {
          messageId: readMessage.id,
          readStatus: readMessage.readStatus,
        });
      }

      const idolMessageIds: string[] = [];
      for (let idx = 0; idx < input.messages.length; idx++) {
        const segment = input.messages[idx];
        const text = segment.text?.trim();
        if (!text) continue;

        const delayMs =
          idx === 0 ? 0 : this.clampDelay(segment.delay_ms, 300, 5000);
        if (delayMs > 0) {
          await this.delay(delayMs);
        }

        const idolMessage = await this.prisma.message.create({
          data: {
            idolId: input.idolId,
            sender: 'IDOL',
            content: text,
          },
        });
        idolMessageIds.push(idolMessage.id);
        this.chatGateway.emitChatMessage(input.idolId, idolMessage);
      }

      await this.prisma.eventLog.create({
        data: {
          idolId: input.idolId,
          type: 'CHAT_INTERACTION',
          severity: 'MINOR',
          content: {
            interaction_quality: input.interactionQuality,
            mood_delta: input.moodDelta,
            interaction_score: input.interactionScore,
            user_message_id: input.userMessageId,
            idol_message_id: idolMessageIds[0] ?? null,
            idol_message_ids: idolMessageIds,
            idol_message_count: idolMessageIds.length,
            reply_after_ms: replyAfterMs,
          },
        },
      });
    } catch {
      // No-op: best effort async delivery, avoid crashing request lifecycle.
    }
  }

  private delay(ms: number) {
    return new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  private clampDelay(value: number, min: number, max: number) {
    if (!Number.isFinite(value)) return min;
    return Math.max(min, Math.min(max, Math.trunc(value)));
  }

  private buildCurrentActivitySummary(activity?: string) {
    return activity ? `当前处于 ${activity}` : '当前行程未知';
  }

  private buildTodayScheduleSummary(
    schedules: Array<{ activity: string; startTime: Date; endTime: Date }>,
    now: Date,
  ) {
    if (!schedules.length) return '今日暂无行程记录';

    const upcoming = schedules.filter((item) => item.endTime >= now).slice(0, 3);
    const base = upcoming.length > 0 ? upcoming : schedules.slice(-3);
    return base
      .map(
        (item) =>
          `${this.formatTime(item.startTime)}-${this.formatTime(item.endTime)} ${item.activity}`,
      )
      .join('；');
  }

  private buildTodayEventsSummary(
    events: Array<{ type: string; content: unknown; timestamp: Date }>,
  ) {
    if (!events.length) return '今天暂无关键事件';

    return events
      .slice(0, 5)
      .reverse()
      .map((event) => {
        const content = (event.content ?? {}) as EventLogContent;
        const title = this.pickFirstString(content, [
          'title',
          'event_title',
          'prompt',
          'description',
        ]);
        return `${this.formatTime(event.timestamp)} [${event.type}] ${title ?? '事件已记录'}`;
      })
      .join('；');
  }

  private buildDailyRankSummary(snapshotContent?: unknown) {
    const content = (snapshotContent ?? {}) as EventLogContent;
    const day = typeof content.day === 'number' ? content.day : null;
    const entries = Array.isArray(content.entries)
      ? (content.entries as LeaderboardEntry[])
      : [];
    const player = entries.find((item) => item?.isPlayer);
    if (!player) return day ? `Day ${day} 暂无排名数据` : '暂无排名数据';

    const pieces = [
      `当前第 ${player.rank ?? '?'} 名`,
      `人气 ${player.popularity ?? 0}`,
      `综合分 ${player.score ?? 0}`,
    ];
    return day ? `Day ${day}：${pieces.join('，')}` : pieces.join('，');
  }

  private buildInteractionSummary(
    events: Array<{ content: unknown; timestamp: Date }>,
  ) {
    if (!events.length) return '今天暂无聊天互动结算';

    return events
      .slice(0, 5)
      .reverse()
      .map((event) => {
        const content = (event.content ?? {}) as EventLogContent;
        const quality = this.pickFirstString(content, ['interaction_quality']) ?? 'NEUTRAL';
        const moodDelta = this.toNumber(content.mood_delta, 0);
        const interactionScore = this.toNumber(content.interaction_score, 0);
        return `${this.formatTime(event.timestamp)} quality=${quality}, mood_delta=${moodDelta}, score=${interactionScore}`;
      })
      .join('；');
  }

  private buildResolvedType1StorylineSummary(
    events: Array<{ content: unknown; timestamp: Date }>,
  ) {
    const type1Set = new Set(['PERFORMANCE', 'ELIMINATION', 'SEMIFINAL', 'FINAL']);
    const items = events
      .map((event) => ({
        timestamp: event.timestamp,
        content: (event.content ?? {}) as EventLogContent,
      }))
      .filter((event) => type1Set.has(String(event.content.type ?? '').toUpperCase()))
      .slice(0, 5)
      .reverse();

    if (!items.length) return '暂无已结算的 Type1 剧情';

    return items
      .map((item) => {
        const title = this.pickFirstString(item.content, ['title']) ?? '剧情事件';
        const desc = this.pickFirstString(item.content, ['description', 'scene_text']) ?? '';
        const briefDesc = desc ? ` - ${desc}` : '';
        return `${this.formatTime(item.timestamp)} ${title}${briefDesc}`;
      })
      .join('；');
  }

  private pickFirstString(content: EventLogContent, keys: string[]) {
    for (const key of keys) {
      const value = content[key];
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }
    return null;
  }

  private toNumber(value: unknown, fallback: number) {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  }

  private formatTime(date: Date) {
    const hour = String(date.getHours()).padStart(2, '0');
    const minute = String(date.getMinutes()).padStart(2, '0');
    return `${hour}:${minute}`;
  }
}
