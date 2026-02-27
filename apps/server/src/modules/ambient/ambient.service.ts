import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { ChatGateway } from '../chat/chat.gateway';
import { PersonaAgent } from '../../agents/persona.agent';
import { AmbientAgent } from '../../agents/ambient.agent';
import { InitiativeAgent } from '../../agents/initiative.agent';
import { DirectorAgent } from '../../agents/director.agent';

type PrivateStats = {
  energy: number;
  sanity: number;
  trust: number;
  vigilance: number;
};

@Injectable()
export class AmbientService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatGateway: ChatGateway,
    private readonly personaAgent: PersonaAgent,
    private readonly ambientAgent: AmbientAgent,
    private readonly initiativeAgent: InitiativeAgent,
    private readonly directorAgent: DirectorAgent,
  ) {}

  @Interval(600000)
  async ambientLoop() {
    const now = new Date();
    const activeSchedules = await this.prisma.schedule.findMany({
      where: {
        startTime: { lte: now },
        endTime: { gte: now },
      },
      include: { idol: true },
    });

    for (const schedule of activeSchedules) {
      const idol = schedule.idol;
      const privateStats = idol.privateStats as unknown as PrivateStats;
      const energy = privateStats.energy ?? 100;

      const baseRate = 0.08;
      const probability = Math.min(0.7, baseRate + (100 - energy) * 0.003);
      if (Math.random() > probability) continue;

      const generated = await this.ambientAgent.generateEvent({
        idolName: idol.name,
        activity: schedule.activity,
        traitsDescription: JSON.stringify(idol.traits),
        energy,
        sanity: privateStats.sanity ?? 70,
        trust: privateStats.trust ?? 40,
      });
      const narrative = await this.directorAgent.generateAmbientNarrative({
        idolName: idol.name,
        activity: schedule.activity,
        eventTitle: generated.title,
        eventDescription: generated.description,
        severity: generated.severity,
        effects: generated.effects,
      });

      const nextEnergy = this.clamp(energy + (generated.effects.energy ?? 0), 0, 100);
      const nextSanity = this.clamp(
        (privateStats.sanity ?? 70) + (generated.effects.sanity ?? 0),
        0,
        100,
      );

      await this.prisma.idol.update({
        where: { id: idol.id },
        data: {
          privateStats: {
            ...privateStats,
            energy: nextEnergy,
            sanity: nextSanity,
          },
        },
      });

      const event = await this.prisma.eventLog.create({
        data: {
          idolId: idol.id,
          type: 'AMBIENT',
          severity: generated.severity,
          content: {
            title: narrative.title,
            description: narrative.description,
            activity: schedule.activity,
            effects: generated.effects,
          },
        },
      });

      this.chatGateway.emitTimelineAlert(idol.id, event);

      const initiative = await this.initiativeAgent.decide({
        idolName: idol.name,
        traitsDescription: JSON.stringify(idol.traits),
        severity: generated.severity,
        eventTitle: narrative.title,
        eventDescription: narrative.description,
        energy: nextEnergy,
        sanity: nextSanity,
        trust: privateStats.trust ?? 40,
      });
      if (!initiative.should_send) continue;

      const proactiveText = await this.personaAgent.proactiveMessage({
        idolName: idol.name,
        traitsDescription: JSON.stringify(idol.traits),
        eventTitle: generated.title,
        eventDescription: generated.description,
        messageTone: initiative.tone,
        messageHint: initiative.hint || generated.proactive_hint,
        energy: nextEnergy,
        sanity: nextSanity,
        trust: privateStats.trust ?? 40,
      });

      const message = await this.prisma.message.create({
        data: {
          idolId: idol.id,
          sender: 'IDOL',
          content: proactiveText,
        },
      });
      this.chatGateway.emitChatMessage(idol.id, message);
    }
  }

  private clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
  }
}
