import { Controller, Get, Inject } from '@nestjs/common';
import { ClinicsService } from '../clinics/clinics.service.js';

@Controller()
export class HealthController {
  constructor(@Inject(ClinicsService) private readonly clinics: ClinicsService) {}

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

  /** 저장소(DB)까지 실제로 읽어 본다. DB가 응답하지 않으면 500. */
  @Get('health')
  health() {
    return this.clinics.health();
  }
}
