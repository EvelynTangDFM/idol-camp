import { Body, Controller, Get, Post } from '@nestjs/common';
import { z } from 'zod';
import { MarketService } from './market.service';

const executeSchema = z.object({
  idolId: z.string().uuid(),
  actionId: z.string().min(1),
});

@Controller('market')
export class MarketController {
  constructor(private readonly marketService: MarketService) {}

  @Get('actions')
  getActions() {
    return this.marketService.getActions();
  }

  @Post('execute')
  execute(@Body() body: unknown) {
    const input = executeSchema.parse(body);
    return this.marketService.execute(input);
  }
}
