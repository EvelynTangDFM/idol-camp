import { Controller, Get, Param } from '@nestjs/common';
import { IdolService } from './idol.service';

@Controller('idol')
export class IdolController {
  constructor(private readonly idolService: IdolService) {}

  @Get(':idolId/stats')
  getStats(@Param('idolId') idolId: string) {
    return this.idolService.getStats(idolId);
  }

  @Get(':idolId/status')
  getStatus(@Param('idolId') idolId: string) {
    return this.idolService.getStatus(idolId);
  }
}
