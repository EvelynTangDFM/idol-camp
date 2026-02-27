import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  },
})
export class ChatGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket) {
    client.emit('SYSTEM', { message: 'connected' });
  }

  @SubscribeMessage('JOIN_IDOL_ROOM')
  handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { idolId?: string },
  ) {
    if (!body?.idolId) return;
    client.join(body.idolId);
    client.emit('ROOM_JOINED', { idolId: body.idolId });
  }

  emitChatMessage(idolId: string, payload: unknown) {
    this.server.to(idolId).emit('CHAT_MESSAGE', payload);
  }

  emitChatRead(idolId: string, payload: unknown) {
    this.server.to(idolId).emit('CHAT_READ', payload);
  }

  emitTimelineAlert(idolId: string, payload: unknown) {
    this.server.to(idolId).emit('TIMELINE_ALERT', payload);
  }

  emitChatLocked(idolId: string, payload: unknown) {
    this.server.to(idolId).emit('CHAT_LOCKED', payload);
  }

  emitChatUnlocked(idolId: string, payload: unknown) {
    this.server.to(idolId).emit('CHAT_UNLOCKED', payload);
  }

  emitStatsUpdate(idolId: string, payload: unknown) {
    this.server.to(idolId).emit('STATS_UPDATE', payload);
  }

  emitBillboardUpdate(idolId: string, payload: unknown) {
    this.server.to(idolId).emit('BILLBOARD_UPDATE', payload);
  }

  emitScheduleUpdate(idolId: string, payload: unknown) {
    this.server.to(idolId).emit('SCHEDULE_UPDATE', payload);
  }
}
