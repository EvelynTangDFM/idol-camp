import { Controller, Get, Param } from '@nestjs/common';
import { GameService } from './game.service';

@Controller('game')
export class GameController {
  constructor(private readonly gameService: GameService) {}

  @Get('state/:idolId')
  getState(@Param('idolId') idolId: string) {
    return this.gameService.getState(idolId);
  }
}
