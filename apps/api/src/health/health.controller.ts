import { Controller, Get } from '@nestjs/common';
import { clinics, dataVersion } from '@upfall/core';

@Controller()
export class HealthController {
  @Get()
  root() {
    return {
      name: '업폴 데모클리닉 검색 API (과제용 가상 데이터)',
      endpoints: [
        '/health',
        '/v1/search-options',
        '/v1/clinics',
        '/v1/clinics/search',
        '/v1/clinics/:id',
        '/v1/clinics/:id/nearby',
      ],
    };
  }

  @Get('health')
  health() {
    return { status: 'ok', dataVersion, clinicCount: clinics.length };
  }
}
