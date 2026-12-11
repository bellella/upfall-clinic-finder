import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import cases from '../../../packages/core/test/cases.json' with { type: 'json' };
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

const TOLERANCE_KM = 0.05;

describe('검색 API (HTTP)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  for (const c of cases.searchCases) {
    it(`${c.id}: ${JSON.stringify(c.input)}`, async () => {
      const res = await request(app.getHttpServer())
        .get('/v1/clinics/search')
        .query({
          preset: c.input.preset,
          radiusKm: c.input.radiusKm,
          saturdayOnly: c.input.saturdayOnly,
          ...(c.input.specialty ? { specialty: c.input.specialty } : {}),
        })
        .expect(200);
      expect(res.body.results.map((r: { id: string }) => r.id)).toEqual(c.expectedIds);
      for (const r of res.body.results as { id: string; distanceKm: number }[]) {
        const expected = (c.expectedDistanceKm as Record<string, number>)[r.id];
        expect(Math.abs(r.distanceKm - expected)).toBeLessThanOrEqual(TOLERANCE_KM);
      }
    });
  }

  it.each([
    ['latitude=91&longitude=127', 'latitude'],
    ['preset=gangnam&radiusKm=-1', 'radiusKm'],
  ])('S5: %s → 400, 스택 미노출', async (qs, field) => {
    const res = await request(app.getHttpServer()).get(`/v1/clinics/search?${qs}`).expect(400);
    expect(res.body.error).toBe('INVALID_QUERY');
    expect(res.body.issues.map((i: { field: string }) => i.field)).toContain(field);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toMatch(/\bat\s.+\(.+:\d+:\d+\)|node_modules|stack/i);
  });

  it('S6: 존재하지 않는 지점 ID → 404', async () => {
    const res = await request(app.getHttpServer()).get('/v1/clinics/C99').expect(404);
    expect(res.body.error).toBe('CLINIC_NOT_FOUND');
  });

  it('상세: id와 slug 모두 허용', async () => {
    const a = await request(app.getHttpServer()).get('/v1/clinics/C03').expect(200);
    const b = await request(app.getHttpServer()).get('/v1/clinics/c03').expect(200);
    expect(a.body.name).toBe(b.body.name);
    expect(a.body.faq).toHaveLength(3);
  });

  it('현재 위치 좌표 검색', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/clinics/search')
      .query({ latitude: 37.4979, longitude: 127.0276, radiusKm: 1 })
      .expect(200);
    expect(res.body.query.origin.type).toBe('coordinates');
    expect(res.body.results[0].id).toBe('C01');
  });

  it('가까운 다른 지점: 자기 자신 제외, 거리순, limit 검증', async () => {
    const res = await request(app.getHttpServer()).get('/v1/clinics/C01/nearby').expect(200);
    expect(res.body.results.map((r: { id: string }) => r.id)).toEqual(['C02', 'C07', 'C06']);
    await request(app.getHttpServer()).get('/v1/clinics/C01/nearby?limit=0').expect(400);
    await request(app.getHttpServer()).get('/v1/clinics/C99/nearby').expect(404);
  });

  it('CORS: 허용 출처에만 헤더', async () => {
    const res = await request(app.getHttpServer()).get('/health').set('Origin', 'http://localhost:3000').expect(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });
});
