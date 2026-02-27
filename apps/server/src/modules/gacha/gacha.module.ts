import { Module } from '@nestjs/common';
import { GachaController } from './gacha.controller';
import { GachaService } from './gacha.service';
import { InitializerAgent } from '../../agents/initializer.agent';
import { ScheduleModule } from '../schedule/schedule.module';

@Module({
  imports: [ScheduleModule],
  controllers: [GachaController],
  providers: [GachaService, InitializerAgent],
})
export class GachaModule {}
