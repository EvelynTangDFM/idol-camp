import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { ChatService } from './chat.service';

const sendSchema = z.object({
  idolId: z.string().uuid(),
  content: z.string().min(1),
});

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('history/:idolId')
  getHistory(@Param('idolId') idolId: string) {
    return this.chatService.getHistory(idolId);
  }

  @Post('send')
  send(@Body() body: unknown) {
    const input = sendSchema.parse(body);
    return this.chatService.sendMessage(input);
  }
}
