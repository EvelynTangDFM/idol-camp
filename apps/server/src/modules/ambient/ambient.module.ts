import { Module } from '@nestjs/common';
import { AmbientService } from './ambient.service';
import { ChatModule } from '../chat/chat.module';
import { PersonaAgent } from '../../agents/persona.agent';
import { AmbientAgent } from '../../agents/ambient.agent';
import { InitiativeAgent } from '../../agents/initiative.agent';
import { DirectorAgent } from '../../agents/director.agent';

@Module({
  imports: [ChatModule],
  providers: [
    AmbientService,
    PersonaAgent,
    AmbientAgent,
    InitiativeAgent,
    DirectorAgent,
  ],
})
export class AmbientModule {}
