import { Module } from '@nestjs/common';
import { StorylineService } from './storyline.service';
import { StorylineController } from './storyline.controller';
import { ChatModule } from '../chat/chat.module';
import { ScheduleModule } from '../schedule/schedule.module';
import { PerformanceEngine } from '../../engines/performance.engine';
import { DirectorAgent } from '../../agents/director.agent';

@Module({
  imports: [ChatModule, ScheduleModule],
  controllers: [StorylineController],
  providers: [StorylineService, PerformanceEngine, DirectorAgent],
  exports: [StorylineService],
})
export class StorylineModule {}
