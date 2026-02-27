import {
  ForbiddenException,
  Injectable,
  OnModuleDestroy,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { ChatGateway } from './chat.gateway';

type CurfewStatus = {
  isLocked: boolean;
  lockExpiry: number | null;
  vigilance: number;
};

@Injectable()
export class CurfewService implements OnModuleDestroy {
  private readonly redis: Redis;

  constructor(
    private readonly configService: ConfigService,
    private readonly chatGateway: ChatGateway,
  ) {
    const redisUrl =
      this.configService.get<string>('REDIS_URL') ?? 'redis://localhost:6379';
    this.redis = new Redis(redisUrl, { maxRetriesPerRequest: 1 });
  }

  async onModuleDestroy() {
    await this.redis.quit();
  }

  @Interval(60000)
  async emitUnlockEventsForExpiredLocks() {
    const lockedIdolIds = await this.redis.smembers('idol:locked_ids');
    if (!lockedIdolIds.length) return;

    for (const idolId of lockedIdolIds) {
      const lockKey = this.lockKey(idolId);
      const ttl = await this.redis.ttl(lockKey);
      if (ttl === -2) {
        await this.redis.srem('idol:locked_ids', idolId);
        this.chatGateway.emitChatUnlocked(idolId, {
          idolId,
        });
      }
    }
  }

  async guardBeforeChat(idolId: string, isSleepTime: boolean) {
    const lockStatus = await this.getLockStatus(idolId);
    if (lockStatus.isLocked) {
      throw new ForbiddenException({
        message: 'CHAT_LOCKED',
        lockExpiry: lockStatus.lockExpiry,
      });
    }

    if (!isSleepTime) {
      return;
    }

    const vigilance = await this.incrementVigilance(idolId);
    if (vigilance <= 80) return;
    if (Math.random() > 0.5) return;

    const lockTtlSeconds = 6 * 60 * 60;
    const lockExpiry = Date.now() + lockTtlSeconds * 1000;

    await this.redis.set(this.lockKey(idolId), String(lockExpiry), 'EX', lockTtlSeconds);
    await this.redis.sadd('idol:locked_ids', idolId);

    this.chatGateway.emitChatLocked(idolId, {
      idolId,
      lockExpiry,
    });

    throw new ForbiddenException({
      message: 'CHAT_LOCKED',
      lockExpiry,
    });
  }

  async getStatus(idolId: string): Promise<CurfewStatus> {
    const lockStatus = await this.getLockStatus(idolId);
    const vigilance = Number((await this.redis.get(this.vigilanceKey(idolId))) ?? 0);
    return {
      isLocked: lockStatus.isLocked,
      lockExpiry: lockStatus.lockExpiry,
      vigilance,
    };
  }

  private async incrementVigilance(idolId: string) {
    const key = this.vigilanceKey(idolId);
    const next = await this.redis.incrby(key, 20);

    const ttl = await this.redis.ttl(key);
    if (ttl < 0) {
      const expireAt = this.nextMidnightEpochSeconds();
      await this.redis.expireat(key, expireAt);
    }
    return next;
  }

  private async getLockStatus(idolId: string) {
    const lockKey = this.lockKey(idolId);
    const [lockValue, ttl] = await Promise.all([
      this.redis.get(lockKey),
      this.redis.ttl(lockKey),
    ]);

    if (!lockValue || ttl === -2) {
      return { isLocked: false, lockExpiry: null };
    }

    const lockExpiry = Number(lockValue);
    return {
      isLocked: Date.now() < lockExpiry,
      lockExpiry,
    };
  }

  private vigilanceKey(idolId: string) {
    return `idol:${idolId}:vigilance`;
  }

  private lockKey(idolId: string) {
    return `idol:${idolId}:lock`;
  }

  private nextMidnightEpochSeconds() {
    const next = new Date();
    next.setHours(24, 0, 0, 0);
    return Math.floor(next.getTime() / 1000);
  }
}
