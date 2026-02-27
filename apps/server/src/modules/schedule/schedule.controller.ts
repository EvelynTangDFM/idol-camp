import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { ScheduleService } from './schedule.service';

const interveneSchema = z.object({
  idolId: z.string().uuid(),
  intent: z.string().min(1),
});

@Controller('schedule')
export class ScheduleController {
  constructor(private readonly scheduleService: ScheduleService) {}

  @Get(':idolId')
  getDaySchedule(@Param('idolId') idolId: string) {
    return this.scheduleService.getDaySchedule(idolId);
  }

  @Post('intervene')
  intervene(@Body() body: unknown) {
    const input = interveneSchema.parse(body);
    return this.scheduleService.intervene(input);
  }
}
