import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { parseSearchQuery, type SearchQuery } from '@upfall/core';

/** 쿼리 문자열 → 검증된 SearchQuery. 규칙은 @upfall/core의 parseSearchQuery 한곳에 있다. */
@Injectable()
export class SearchQueryPipe implements PipeTransform<Record<string, unknown>, SearchQuery> {
  transform(value: Record<string, unknown>): SearchQuery {
    const result = parseSearchQuery(value ?? {});
    if (!result.ok) {
      throw new BadRequestException({
        error: 'INVALID_QUERY',
        message: '검색 조건이 올바르지 않습니다.',
        issues: result.issues,
      });
    }
    return result.value;
  }
}
