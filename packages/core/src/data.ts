import { z } from 'zod';
import raw from './data/clinics.json' with { type: 'json' };
import type { Clinic, ClinicDataset, Preset } from './types.js';

/**
 * clinics.json은 API·상세 HTML·JSON-LD·sitemap이 함께 쓰는 단일 원본이다.
 * 파일을 고치다 형식이 깨지면 import 시점(빌드·테스트)에 바로 실패하도록 스키마로 검사한다.
 */
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM 형식이어야 합니다');
const range = z.object({ opens: time, closes: time }).nullable();
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

const datasetSchema = z.object({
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
        id: z.string().regex(/^C\d{2}$/),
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

export const dataset: ClinicDataset = datasetSchema.parse(raw);
assertUnique(
  dataset.clinics.map((c) => c.id),
  'id',
);
assertUnique(
  dataset.clinics.map((c) => c.slug),
  'slug',
);
assertUnique(
  dataset.presets.map((p) => p.id),
  'preset id',
);

export const clinics: readonly Clinic[] = [...dataset.clinics].sort((a, b) => a.id.localeCompare(b.id));
export const presets: readonly Preset[] = dataset.presets;

/** 데이터에 실제로 있는 진료과만 선택지로 쓴다(가나다순). */
export const specialties: readonly string[] = [...new Set(clinics.map((c) => c.specialty))].sort((a, b) =>
  a.localeCompare(b, 'ko'),
);

/**
 * 데이터 내용이 바뀌면 바뀌는 짧은 지문(FNV-1a 32bit).
 * API 응답과 웹 화면에 함께 노출해, 두 배포가 같은 원본에서 빌드됐는지 확인하는 데 쓴다.
 */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
export const dataVersion = `${dataset.version}+${fnv1a(JSON.stringify(dataset))}`;

export function findClinic(idOrSlug: string): Clinic | undefined {
  const key = idOrSlug.trim().toLowerCase();
  return clinics.find((c) => c.id.toLowerCase() === key || c.slug === key);
}

export function findPreset(id: string): Preset | undefined {
  return presets.find((p) => p.id === id);
}
