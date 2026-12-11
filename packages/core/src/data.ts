import raw from './data/clinics.json' with { type: 'json' };
import { computeDataVersion, deriveSpecialties, findClinicIn, findPresetIn, parseDataset } from './dataset.js';
import type { Clinic, ClinicDataset, Preset } from './types.js';

/**
 * 저장소에 포함된 공통 데이터(clinics.json).
 * 운영 원본은 Postgres이고, 이 파일은 DB 초기 시드, 테스트 기준 데이터, DATABASE_URL이 없을 때(로컬)의 대체 저장소로 쓴다.
 */
export const dataset: ClinicDataset = parseDataset(raw);
export const clinics: readonly Clinic[] = dataset.clinics;
export const presets: readonly Preset[] = dataset.presets;
export const specialties: readonly string[] = deriveSpecialties(clinics);
export const dataVersion = computeDataVersion(dataset);

export const findClinic = (idOrSlug: string) => findClinicIn(clinics, idOrSlug);
export const findPreset = (id: string) => findPresetIn(presets, id);
