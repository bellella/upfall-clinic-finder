import { cache } from 'react';
import type { Clinic, Preset } from '@upfall/core/shared';
import { apiBaseUrl } from './site';

/**
 * 서버 컴포넌트 전용 API 클라이언트.
 * 웹은 지점 데이터를 갖고 있지 않다. 요청마다 Nest API에서 받아 HTML을 만든다(SSR).
 * React cache()로 같은 요청 안에서 generateMetadata와 페이지가 같은 호출을 한 번만 하게 한다.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function apiGet<T>(path: string): Promise<T | null> {
  const res = await fetch(`${apiBaseUrl}${path}`, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, `API ${path} → HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function apiGetRequired<T>(path: string): Promise<T> {
  const body = await apiGet<T>(path);
  if (body === null) throw new ApiError(404, `API ${path} → HTTP 404`);
  return body;
}

export interface ClinicListItem {
  id: string;
  slug: string;
  name: string;
  specialty: string;
  region: string;
  address: string;
  latitude: number;
  longitude: number;
  saturdayOpen: boolean;
  parking: boolean;
  detailPath: string;
  updatedAt: string;
}

export interface ClinicDetail extends Clinic {
  region: string;
  detailPath: string;
  dataVersion: string;
}

export interface SearchOptions {
  presets: Preset[];
  radiusOptionsKm: number[];
  defaultRadiusKm: number;
  specialties: string[];
  dataset: { version: string; notice: string; source: string | null; updatedAt: string | null };
  dataVersion: string;
}

const SLUG_PATTERN = /^[a-z0-9-]{1,40}$/i;

/** 없는 지점이면 null (페이지에서 404 처리) */
export const getClinic = cache(async (slug: string): Promise<ClinicDetail | null> => {
  if (!SLUG_PATTERN.test(slug)) return null;
  return apiGet<ClinicDetail>(`/v1/clinics/${encodeURIComponent(slug)}`);
});

export const getClinics = cache(() =>
  apiGetRequired<{ count: number; results: ClinicListItem[]; dataVersion: string }>('/v1/clinics'),
);

export const getSearchOptions = cache(() => apiGetRequired<SearchOptions>('/v1/search-options'));

export const getNearby = cache((id: string) =>
  apiGetRequired<{ results: (ClinicListItem & { distanceKm: number })[] }>(
    `/v1/clinics/${encodeURIComponent(id)}/nearby?limit=3`,
  ),
);
