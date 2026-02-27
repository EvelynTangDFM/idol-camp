import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

type PrivateStats = {
  energy: number;
  sanity: number;
  trust: number;
};

@Injectable()
export class IdolService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats(idolId: string) {
    const idol = await this.prisma.idol.findUnique({
      where: { id: idolId },
      include: { user: true },
    });
    if (!idol) {
      throw new NotFoundException('Idol not found.');
    }

    return {
      idolId: idol.id,
      name: idol.name,
      day: idol.day,
      publicStats: idol.publicStats,
      funds: idol.user.funds,
    };
  }

  async getStatus(idolId: string) {
    const idol = await this.prisma.idol.findUnique({
      where: { id: idolId },
    });
    if (!idol) {
      throw new NotFoundException('Idol not found.');
    }

    const privateStats = idol.privateStats as unknown as PrivateStats;

    return {
      idolId: idol.id,
      day: idol.day,
      statusText: {
        energy: this.toStatusText('energy', privateStats.energy),
        sanity: this.toStatusText('sanity', privateStats.sanity),
        trust: this.toStatusText('trust', privateStats.trust),
      },
    };
  }

  private toStatusText(type: 'energy' | 'sanity' | 'trust', value: number) {
    if (type === 'energy') {
      if (value > 80) return { label: '精力充沛', level: 'green' };
      if (value > 40) return { label: '微微出汗', level: 'yellow' };
      if (value > 10) return { label: '极度疲惫', level: 'orange' };
      return { label: '体力透支', level: 'red' };
    }
    if (type === 'sanity') {
      if (value > 80) return { label: '状态稳定', level: 'green' };
      if (value > 40) return { label: '情绪波动', level: 'yellow' };
      if (value > 10) return { label: '濒临崩溃', level: 'orange' };
      return { label: '精神失控', level: 'red' };
    }
    if (value > 80) return { label: '完全信赖', level: 'green' };
    if (value > 40) return { label: '有所保留', level: 'yellow' };
    if (value > 10) return { label: '态度冷淡', level: 'orange' };
    return { label: '极度抗拒', level: 'red' };
  }
}
