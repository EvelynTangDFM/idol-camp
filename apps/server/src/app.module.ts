import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule as NestScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AmbientModule } from './modules/ambient/ambient.module';
import { ChatModule } from './modules/chat/chat.module';
import { GachaModule } from './modules/gacha/gacha.module';
import { GameModule } from './modules/game/game.module';
import { IdolModule } from './modules/idol/idol.module';
import { MarketModule } from './modules/market/market.module';
import { ScheduleModule } from './modules/schedule/schedule.module';
import { StorylineModule } from './modules/storyline/storyline.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    NestScheduleModule.forRoot(),
    PrismaModule,
    AmbientModule,
    ChatModule,
    GachaModule,
    ScheduleModule,
    IdolModule,
    MarketModule,
    GameModule,
    StorylineModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
