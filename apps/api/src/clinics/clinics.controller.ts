import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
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

  @Get('clinics/:id')
  detail(@Param('id') id: string) {
    return this.clinics.detail(id);
  }
}
