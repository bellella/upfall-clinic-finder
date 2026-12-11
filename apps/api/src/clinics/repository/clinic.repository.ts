import type { ClinicDataset } from '@upfall/core';

/**
 * 지점 데이터 저장소. 서비스는 이 인터페이스만 안다.
 * - PostgresClinicRepository: 운영(DATABASE_URL 있을 때)
 * - JsonClinicRepository: 로컬·테스트(DATABASE_URL 없을 때), 저장소의 clinics.json
 * 어느 쪽이든 결과는 @upfall/core의 parseDataset으로 같은 규칙의 검사를 거친다.
 */
export abstract class ClinicRepository {
  abstract readonly kind: 'postgres' | 'json';
  /** 요청마다 호출한다. 데이터가 10건이라 한 번에 읽고 거리 계산·필터는 core에서 한다. */
  abstract load(): Promise<ClinicDataset>;
}
