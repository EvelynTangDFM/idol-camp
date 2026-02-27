import { Body, Controller, Post } from '@nestjs/common';
import { z } from 'zod';
import { StorylineService } from './storyline.service';

const chooseDecisionSchema = z.object({
  idolId: z.string().uuid(),
  decisionEventId: z.string().uuid(),
  optionKey: z.string().min(1),
});

@Controller('decision')
export class StorylineController {
  constructor(private readonly storylineService: StorylineService) {}

  @Post('choose')
  choose(@Body() body: unknown) {
    const input = chooseDecisionSchema.parse(body);
    return this.storylineService.chooseDecision(input);
  }
}
