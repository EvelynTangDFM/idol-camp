import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { InitializerAgent } from '../../agents/initializer.agent';
import { ScheduleService } from '../schedule/schedule.service';
import { Buffer } from 'node:buffer';

type DrawTokenPayload = {
  tagIds: string[];
  createdAt: string;
};

@Injectable()
export class GachaService {
  private readonly redrawCost = 1000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly initializerAgent: InitializerAgent,
    private readonly scheduleService: ScheduleService,
  ) {}

  async getPool() {
    const tags = await this.prisma.personaTag.findMany({
      where: { isActive: true },
      orderBy: [{ category: 'asc' }, { rarity: 'desc' }, { name: 'asc' }],
    });
    return {
      total: tags.length,
      tags,
    };
  }

  async draw() {
    const tags = await this.buildDrawResult();
    const drawToken = this.encodeDrawToken({
      tagIds: tags.map((tag) => tag.tagId),
      createdAt: new Date().toISOString(),
    });
    return this.formatDrawResponse(tags, drawToken, true);
  }

  async redraw() {
    const tags = await this.buildDrawResult();
    const drawToken = this.encodeDrawToken({
      tagIds: tags.map((tag) => tag.tagId),
      createdAt: new Date().toISOString(),
    });
    return this.formatDrawResponse(tags, drawToken, false);
  }

  async confirm(input: {
    username: string;
    idolName: string;
    drawToken: string;
  }) {
    const username = input.username?.trim();
    const idolName = input.idolName?.trim();
    if (!username || !idolName) {
      throw new BadRequestException('username and idolName are required.');
    }

    const payload = this.decodeDrawToken(input.drawToken);
    if (!payload.tagIds.length) {
      throw new BadRequestException('drawToken is invalid.');
    }

    const tags = await this.prisma.personaTag.findMany({
      where: { tagId: { in: payload.tagIds }, isActive: true },
    });
    if (!tags.length) {
      throw new BadRequestException('No valid tags in drawToken.');
    }

    const personalityTags = tags
      .filter((tag) => tag.category === 'PERSONALITY')
      .map((tag) => tag.name);
    const skillTags = tags
      .filter((tag) => tag.category === 'SKILL_TENDENCY')
      .map((tag) => tag.name);
    const hiddenTags = tags
      .filter((tag) => tag.category === 'HIDDEN')
      .map((tag) => tag.name);

    const profile = await this.initializerAgent.generateProfile({
      idolName,
      personalityTags,
      skillTags,
      hiddenTags,
    });

    const user = await this.prisma.user.upsert({
      where: { username },
      create: { username },
      update: {},
    });

    const gameStartDate = new Date();

    const idol = await this.prisma.idol.create({
      data: {
        userId: user.id,
        name: idolName,
        day: 1,
        gameStartDate,
        traits: {
          ...profile.traits,
          personality: personalityTags,
          hidden_tags: hiddenTags,
          prompt_additions: profile.persona_prompt_additions,
        },
        publicStats: profile.initial_public_stats,
        privateStats: profile.initial_private_stats,
        storyFlags: {},
      },
    });

    await this.scheduleService.initializeDaySchedule(idol.id, gameStartDate, true);

    return {
      idol: {
        id: idol.id,
        name: idol.name,
        day: idol.day,
        gameStartDate: idol.gameStartDate,
      },
      user: {
        id: user.id,
        username: user.username,
        funds: user.funds,
      },
      profile,
      selectedTags: {
        personalityTags,
        skillTags,
        hiddenTagsCount: hiddenTags.length,
      },
    };
  }

  private async buildDrawResult() {
    const [personalityPool, skillPool, extraPool] = await Promise.all([
      this.prisma.personaTag.findMany({
        where: { category: 'PERSONALITY', isActive: true },
      }),
      this.prisma.personaTag.findMany({
        where: { category: 'SKILL_TENDENCY', isActive: true },
      }),
      this.prisma.personaTag.findMany({
        where: {
          category: { in: ['PERSONALITY', 'SKILL_TENDENCY', 'HIDDEN'] },
          isActive: true,
        },
      }),
    ]);

    if (!personalityPool.length || !skillPool.length || !extraPool.length) {
      throw new BadRequestException('Tag pool is empty.');
    }

    const picked = [
      this.pickRandom(personalityPool),
      this.pickRandom(skillPool),
      this.pickByRarity(extraPool),
    ];

    const uniqueMap = new Map(picked.map((tag) => [tag.tagId, tag]));
    return Array.from(uniqueMap.values());
  }

  private pickByRarity<T extends { rarity: string }>(pool: T[]): T {
    const roll = Math.random();
    const targetRarity = roll < 0.1 ? 'SSR' : roll < 0.4 ? 'RARE' : 'COMMON';
    const filtered = pool.filter((item) => item.rarity === targetRarity);
    if (!filtered.length) {
      return this.pickRandom(pool);
    }
    return this.pickRandom(filtered);
  }

  private pickRandom<T>(items: T[]): T {
    return items[Math.floor(Math.random() * items.length)];
  }

  private encodeDrawToken(payload: DrawTokenPayload) {
    return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  }

  private decodeDrawToken(token: string): DrawTokenPayload {
    try {
      const decoded = Buffer.from(token, 'base64url').toString('utf8');
      const parsed = JSON.parse(decoded) as DrawTokenPayload;
      if (!Array.isArray(parsed.tagIds)) {
        throw new Error('Invalid token payload.');
      }
      return parsed;
    } catch {
      throw new BadRequestException('drawToken is invalid.');
    }
  }

  private formatDrawResponse(
    tags: Array<{
      tagId: string;
      name: string;
      category: string;
      rarity: string;
      description: string;
    }>,
    drawToken: string,
    isFree: boolean,
  ) {
    const revealedTags = tags
      .filter((tag) => tag.category !== 'HIDDEN')
      .map((tag) => ({
        tagId: tag.tagId,
        name: tag.name,
        category: tag.category,
        rarity: tag.rarity,
        description: tag.description,
      }));

    const hiddenCount = tags.filter((tag) => tag.category === 'HIDDEN').length;

    return {
      drawToken,
      revealedTags,
      hiddenTagCount: hiddenCount,
      redraw: {
        isFree,
        costFunds: isFree ? 0 : this.redrawCost,
      },
    };
  }
}
