import { describe, expect, it } from 'vitest';
import cases from './cases.json' with { type: 'json' };
import { findClinic, parseSearchQuery, searchClinics, toSearchCriteria } from '../src/index.js';

const TOLERANCE_KM = 0.05;

function run(input: { preset: string; radiusKm: number; specialty: string | null; saturdayOnly: boolean }) {
  const parsed = parseSearchQuery({
    preset: input.preset,
    radiusKm: String(input.radiusKm),
    specialty: input.specialty ?? undefined,
    saturdayOnly: String(input.saturdayOnly),
  });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return searchClinics(toSearchCriteria(parsed.value));
}

describe('공통 검색 사례 S1-S4 (cases.json)', () => {
  for (const c of cases.searchCases) {
    it(`${c.id}: ${JSON.stringify(c.input)}`, () => {
      const hits = run(c.input);
      expect(hits.map((h) => h.clinic.id)).toEqual(c.expectedIds);
      for (const h of hits) {
        const expected = (c.expectedDistanceKm as Record<string, number>)[h.clinic.id];
        expect(Math.abs(h.distanceKm - expected)).toBeLessThanOrEqual(TOLERANCE_KM);
      }
    });
  }
});

describe('S5 입력 검증', () => {
  it.each([
    [{ latitude: '91', longitude: '127' }, 'latitude'],
    [{ preset: 'gangnam', radiusKm: '-1' }, 'radiusKm'],
    [{ latitude: 'abc', longitude: '127' }, 'latitude'],
    [{ preset: 'gangnam', radiusKm: '2' }, 'radiusKm'],
    [{ preset: 'busan' }, 'preset'],
    [{ preset: 'gangnam', latitude: '37.5', longitude: '127' }, 'preset'],
    [{ latitude: '37.5' }, 'longitude'],
    [{}, 'preset'],
    [{ preset: 'gangnam', specialty: '안과' }, 'specialty'],
    [{ preset: 'gangnam', saturdayOnly: 'yes' }, 'saturdayOnly'],
    [{ preset: 'gangnam', radius: '3' }, 'radius'],
    [{ preset: ['gangnam', 'hongdae'] }, 'preset'],
  ])('%j → %s 오류', (input, field) => {
    const r = parseSearchQuery(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.map((i) => i.field)).toContain(field);
  });

  it('현재 위치 좌표 + 기본값', () => {
    const r = parseSearchQuery({ latitude: '37.4979', longitude: '127.0276' });
    expect(r).toMatchObject({
      ok: true,
      value: {
        radiusKm: 3,
        specialty: null,
        saturdayOnly: false,
        origin: { type: 'coordinates' },
      },
    });
  });
});

describe('S6 존재하지 않는 지점', () => {
  it('id·slug로 찾고, 없으면 undefined', () => {
    expect(findClinic('C01')?.slug).toBe('c01');
    expect(findClinic('c10')?.id).toBe('C10');
    expect(findClinic('C99')).toBeUndefined();
  });
});

describe('정렬 규칙', () => {
  it('같은 거리면 지점 ID 오름차순', () => {
    const a = { ...findClinic('C02')!, id: 'C02' };
    const b = { ...findClinic('C02')!, id: 'C01' };
    const hits = searchClinics(
      {
        origin: { latitude: 37.5, longitude: 127 },
        radiusKm: 10,
        specialty: null,
        saturdayOnly: false,
      },
      [a, b],
    );
    expect(hits.map((h) => h.clinic.id)).toEqual(['C01', 'C02']);
  });
});
