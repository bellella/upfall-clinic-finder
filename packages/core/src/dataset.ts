import { z } from 'zod';
import type { Clinic, ClinicDataset, Preset } from './types.js';

/**
 * 데이터셋 형식 규칙. 어떤 저장소(JSON 파일, Postgres)에서 읽었든 같은 규칙으로 검사한다.
 * 형식이 깨진 데이터는 API 응답이나 HTML로 나가기 전에 여기서 막힌다.
 */
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM 형식이어야 합니다');
const range = z.object({ opens: time, closes: time }).nullable();
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

export const datasetSchema = z.object({
  version: z.string(),
  notice: z.string(),
  timezone: z.string(),
  presets: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        latitude: lat,
        longitude: lng,
      }),
    )
    .min(1),
  clinics: z
    .array(
      z.object({
        id: z.string().regex(/^C\d{2,}$/),
        slug: z.string().regex(/^[a-z0-9-]+$/),
        name: z.string().min(1),
        address: z.object({
          country: z.string(),
          city: z.string(),
          district: z.string(),
          display: z.string(),
        }),
        latitude: lat,
        longitude: lng,
        specialty: z.string().min(1),
        openingHours: z.object({
          weekdays: range,
          saturday: range,
          sunday: range,
        }),
        parking: z.boolean(),
        source: z.string(),
        updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        faq: z
          .array(
            z.object({
              question: z.string().min(1),
              answer: z.string().min(1),
            }),
          )
          .length(3),
      }),
    )
    .min(1),
});

function assertUnique(values: string[], label: string) {
  const dup = values.find((v, i) => values.indexOf(v) !== i);
  if (dup) throw new Error(`clinics.json: 중복된 ${label} "${dup}"`);
}

/**
 * 데이터 내용이 바뀌면 바뀌는 짧은 지문(FNV-1a 32bit).
 * API 응답과 웹 화면에 함께 노출해, 두 배포가 같은 원본에서 빌드됐는지 확인하는 데 쓴다.
 */
export function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function parseDataset(raw: unknown): ClinicDataset {
  const parsed = datasetSchema.parse(raw);
  assertUnique(
    parsed.clinics.map((c) => c.id),
    'id',
  );
  assertUnique(
    parsed.clinics.map((c) => c.slug),
    'slug',
  );
  assertUnique(
    parsed.presets.map((p) => p.id),
    'preset id',
  );
  return { ...parsed, clinics: [...parsed.clinics].sort((a, b) => a.id.localeCompare(b.id)) };
}

/** 데이터 내용 지문. 저장소가 달라도 내용이 같으면 같은 값이 나온다(웹·API·DB 일치 확인용). */
export function computeDataVersion(dataset: ClinicDataset): string {
  return `${dataset.version}+${fnv1a(JSON.stringify(dataset))}`;
}

/** 데이터에 실제로 있는 진료과만 선택지로 쓴다(가나다순). */
export function deriveSpecialties(clinics: readonly Clinic[]): string[] {
  return [...new Set(clinics.map((c) => c.specialty))].sort((a, b) => a.localeCompare(b, 'ko'));
}

export function findClinicIn(clinics: readonly Clinic[], idOrSlug: string): Clinic | undefined {
  const key = idOrSlug.trim().toLowerCase();
  return clinics.find((c) => c.id.toLowerCase() === key || c.slug === key);
}

export function findPresetIn(presets: readonly Preset[], id: string): Preset | undefined {
  return presets.find((p) => p.id === id);
}
