import { Module } from '@nestjs/common';
import { GameController } from './game.controller';
import { GameService } from './game.service';
import { ChatModule } from '../chat/chat.module';
import { IdolModule } from '../idol/idol.module';
import { MarketModule } from '../market/market.module';

@Module({
  imports: [IdolModule, ChatModule, MarketModule],
  controllers: [GameController],
  providers: [GameService],
})
export class GameModule {}
