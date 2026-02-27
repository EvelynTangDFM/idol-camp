import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatGateway } from './chat.gateway';
import { PersonaAgent } from '../../agents/persona.agent';
import { CurfewService } from './curfew.service';
import { ScheduleModule } from '../schedule/schedule.module';

@Module({
  imports: [ScheduleModule],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway, PersonaAgent, CurfewService],
  exports: [ChatGateway, CurfewService],
})
export class ChatModule {}
