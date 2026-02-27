import { Module } from '@nestjs/common';
import { ScheduleController } from './schedule.controller';
import { ScheduleService } from './schedule.service';
import { ArbiterAgent } from '../../agents/arbiter.agent';
import { DirectorAgent } from '../../agents/director.agent';

@Module({
  controllers: [ScheduleController],
  providers: [ScheduleService, ArbiterAgent, DirectorAgent],
  exports: [ScheduleService],
})
export class ScheduleModule {}
