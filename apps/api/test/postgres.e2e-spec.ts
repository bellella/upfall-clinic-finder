import { computeDataVersion, dataset } from '@upfall/core';
import { PostgresClinicRepository } from '../src/clinics/repository/postgres-clinic.repository.js';

/**
 * DATABASE_URL이 있을 때만 실행한다(로컬 기본 테스트는 DB 없이 돈다).
 * 시드 직후의 DB가 clinics.json과 정확히 같은 데이터로 읽히는지 확인한다.
 *   DATABASE_URL=... npm run db:migrate -w api && npm run db:seed -w api -- --yes && npm run test:db -w api
 */
describe.skipIf(!process.env.DATABASE_URL)('Postgres 저장소 (실제 DB)', () => {
  it('시드한 DB = clinics.json (필드·순서·데이터 버전까지)', async () => {
    const repo = new PostgresClinicRepository(process.env.DATABASE_URL!);
    const fromDb = await repo.load();
    expect(fromDb).toEqual(dataset);
    expect(computeDataVersion(fromDb)).toBe(computeDataVersion(dataset));
  });
});
