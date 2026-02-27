import { Body, Controller, Get, Post } from '@nestjs/common';
import { z } from 'zod';
import { GachaService } from './gacha.service';

const confirmSchema = z.object({
  username: z.string().min(1),
  idolName: z.string().min(1),
  drawToken: z.string().min(1),
});

@Controller('gacha')
export class GachaController {
  constructor(private readonly gachaService: GachaService) {}

  @Get('pool')
  getPool() {
    return this.gachaService.getPool();
  }

  @Post('draw')
  draw() {
    return this.gachaService.draw();
  }

  @Post('redraw')
  redraw() {
    return this.gachaService.redraw();
  }

  @Post('confirm')
  confirm(@Body() body: unknown) {
    const input = confirmSchema.parse(body);
    return this.gachaService.confirm(input);
  }
}
