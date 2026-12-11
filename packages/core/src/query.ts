import { z } from 'zod';
import { presets as seedPresets, specialties as seedSpecialties } from './data.js';
import { findPresetIn } from './dataset.js';
import type { Preset } from './types.js';
import { DEFAULT_RADIUS_KM, RADIUS_OPTIONS_KM, type RadiusKm, type SearchCriteria } from './search.js';

/**
 * 검색 API 쿼리 문자열 검증.
 * API(Nest)는 이 함수만 호출하고, 웹 폼도 같은 규칙(RADIUS_OPTIONS_KM, specialties, presets)으로 선택지를 만든다.
 */

export type SearchOrigin =
  | {
      type: 'preset';
      presetId: string;
      label: string;
      latitude: number;
      longitude: number;
    }
  | { type: 'coordinates'; label: string; latitude: number; longitude: number };

export interface SearchQuery {
  origin: SearchOrigin;
  radiusKm: RadiusKm;
  specialty: string | null;
  saturdayOnly: boolean;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

export type ParseSearchQueryResult = { ok: true; value: SearchQuery } | { ok: false; issues: ValidationIssue[] };

export const SEARCH_QUERY_KEYS = ['preset', 'latitude', 'longitude', 'radiusKm', 'specialty', 'saturdayOnly'] as const;

const NUMBER_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

const text = (field: string) => z.string({ error: `${field}는 한 번만, 문자열로 전달해야 합니다.` }).trim();

const coordinate = (field: string, min: number, max: number) =>
  text(field)
    .regex(NUMBER_PATTERN, `${field}는 숫자여야 합니다.`)
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, `${field}는 ${min} 이상 ${max} 이하여야 합니다.`)
        .max(max, `${field}는 ${min} 이상 ${max} 이하여야 합니다.`),
    );

const radiusValues = RADIUS_OPTIONS_KM.map(String) as [string, ...string[]];

/** 검증에 필요한 데이터 의존 값. 저장소(DB)에서 읽은 값을 넘긴다. 생략하면 시드 데이터 기준. */
export interface QueryContext {
  presets: readonly Preset[];
  specialties: readonly string[];
}

const buildSchema = ({ presets, specialties }: QueryContext) =>
  z
    .strictObject(
      {
        preset: text('preset').optional(),
        latitude: coordinate('latitude', -90, 90).optional(),
        longitude: coordinate('longitude', -180, 180).optional(),
        radiusKm: z
          .enum(radiusValues, {
            error: `radiusKm는 ${RADIUS_OPTIONS_KM.join(', ')} 중 하나여야 합니다.`,
          })
          .optional(),
        specialty: text('specialty').optional(),
        saturdayOnly: z
          .enum(['true', 'false', '1', '0'], {
            error: 'saturdayOnly는 true 또는 false여야 합니다.',
          })
          .optional(),
      },
      {
        error: (iss) =>
          iss.code === 'unrecognized_keys' ? `지원하지 않는 파라미터입니다: ${iss.keys.join(', ')}` : undefined,
      },
    )
    .superRefine((q, ctx) => {
      const hasLat = q.latitude !== undefined;
      const hasLng = q.longitude !== undefined;
      if (q.preset !== undefined && (hasLat || hasLng)) {
        ctx.addIssue({
          code: 'custom',
          path: ['preset'],
          message: 'preset과 latitude·longitude는 함께 쓸 수 없습니다. 하나만 보내세요.',
        });
      } else if (q.preset === undefined && !hasLat && !hasLng) {
        ctx.addIssue({
          code: 'custom',
          path: ['preset'],
          message: '위치가 필요합니다. preset 또는 latitude·longitude를 보내세요.',
        });
      } else if (hasLat !== hasLng) {
        ctx.addIssue({
          code: 'custom',
          path: [hasLat ? 'longitude' : 'latitude'],
          message: 'latitude와 longitude는 함께 보내야 합니다.',
        });
      }
      if (q.preset !== undefined && !findPresetIn(presets, q.preset)) {
        ctx.addIssue({
          code: 'custom',
          path: ['preset'],
          message: `알 수 없는 preset입니다. 사용 가능: ${presets.map((p) => p.id).join(', ')}`,
        });
      }
      if (q.specialty !== undefined && !specialties.includes(q.specialty)) {
        ctx.addIssue({
          code: 'custom',
          path: ['specialty'],
          message: `알 수 없는 진료과입니다. 사용 가능: ${specialties.join(', ')}`,
        });
      }
    });

/** Express/Next가 넘겨주는 쿼리 객체를 그대로 받는다. 빈 문자열은 "조건 없음"으로 본다. */
export function parseSearchQuery(
  input: Record<string, unknown>,
  ctx: QueryContext = { presets: seedPresets, specialties: seedSpecialties },
): ParseSearchQueryResult {
  const schema = buildSchema(ctx);
  const cleaned = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined && v !== ''));
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    return {
      ok: false,
      issues: result.error.issues.map((issue) => ({
        field: issue.code === 'unrecognized_keys' ? issue.keys.join(',') : issue.path.join('.') || 'query',
        message: issue.message,
      })),
    };
  }
  const q = result.data;
  let origin: SearchOrigin;
  if (q.preset !== undefined) {
    const p = findPresetIn(ctx.presets, q.preset)!;
    origin = {
      type: 'preset',
      presetId: p.id,
      label: p.label,
      latitude: p.latitude,
      longitude: p.longitude,
    };
  } else {
    origin = {
      type: 'coordinates',
      label: '입력한 위치',
      latitude: q.latitude!,
      longitude: q.longitude!,
    };
  }
  return {
    ok: true,
    value: {
      origin,
      radiusKm: (q.radiusKm ? Number(q.radiusKm) : DEFAULT_RADIUS_KM) as RadiusKm,
      specialty: q.specialty ?? null,
      saturdayOnly: q.saturdayOnly === 'true' || q.saturdayOnly === '1',
    },
  };
}

export function toSearchCriteria(query: SearchQuery): SearchCriteria {
  return {
    origin: {
      latitude: query.origin.latitude,
      longitude: query.origin.longitude,
    },
    radiusKm: query.radiusKm,
    specialty: query.specialty,
    saturdayOnly: query.saturdayOnly,
  };
}
