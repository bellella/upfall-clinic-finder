import { BadRequestException, Controller, Get, Inject, Param, Query } from '@nestjs/common';
import type { SearchQuery } from '@upfall/core';
import { ClinicsService } from './clinics.service.js';
import { SearchQueryPipe } from './search-query.pipe.js';

@Controller('v1')
export class ClinicsController {
  constructor(@Inject(ClinicsService) private readonly clinics: ClinicsService) {}

  /** 검색 폼 선택지: 기준 위치 3곳, 반경, 진료과 */
  @Get('search-options')
  searchOptions() {
    return this.clinics.searchOptions();
  }

  /** 위치·반경·진료과·토요일 조건 검색 (가까운 순) */
  @Get('clinics/search')
  search(@Query(SearchQueryPipe) query: SearchQuery) {
    return this.clinics.search(query);
  }

  @Get('clinics')
  list() {
    return this.clinics.list();
  }

  /** 가까운 다른 지점. limit 1~9, 기본 3 */
  @Get('clinics/:id/nearby')
  nearby(@Param('id') id: string, @Query('limit') limit?: string) {
    const n = limit === undefined || limit === '' ? 3 : Number(limit);
    if (!Number.isInteger(n) || n < 1 || n > 9) {
      throw new BadRequestException({
        error: 'INVALID_QUERY',
        message: '검색 조건이 올바르지 않습니다.',
        issues: [{ field: 'limit', message: 'limit는 1 이상 9 이하의 정수여야 합니다.' }],
      });
    }
    return this.clinics.nearby(id, n);
  }

  @Get('clinics/:id')
  detail(@Param('id') id: string) {
    return this.clinics.detail(id);
  }
}
