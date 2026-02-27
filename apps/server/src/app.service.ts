import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHealth() {
    return {
      status: 'ok',
      service: 'idol-server',
      timestamp: new Date().toISOString(),
    };
  }
}
