import { Module } from '@nestjs/common';
import { MarketController } from './market.controller';
import { MarketService } from './market.service';
import { ChatModule } from '../chat/chat.module';
import { DirectorAgent } from '../../agents/director.agent';

@Module({
  imports: [ChatModule],
  controllers: [MarketController],
  providers: [MarketService, DirectorAgent],
  exports: [MarketService],
})
export class MarketModule {}
