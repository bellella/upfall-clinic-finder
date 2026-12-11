import { cache } from 'react';
import type { Clinic, Preset } from '@upfall/core/shared';
import { apiBaseUrl } from './site';

/**
 * 서버 컴포넌트 전용 API 클라이언트. 웹은 지점 데이터를 갖고 있지 않고 Nest API에서 받는다.
 *
 * 렌더링 방식: ISR(만든 HTML을 저장해 두고, 데이터가 바뀐 페이지만 다시 만든다).
 * - 지점 정보를 고치면 /api/revalidate가 그 지점 태그와 목록 태그만 비운다. 다른 지점 페이지는 그대로다.
 * - 재생성 호출이 빠져도 REVALIDATE_SECONDS(1시간)가 지나면 다음 요청 때 다시 만든다(안전망).
 * - 다시 만들다 API·DB가 실패하면 마지막으로 만든 페이지를 계속 보여 준다.
 * React cache()로 한 번 렌더링하는 동안 generateMetadata와 페이지가 같은 호출을 한 번만 하게 한다.
 */

/** 페이지 파일의 `export const revalidate`도 같은 값(3600)으로 맞춘다. 세그먼트 설정에는 숫자만 쓸 수 있다. */
export const REVALIDATE_SECONDS = 3600;

/** 재생성 단위. /api/revalidate가 이 이름으로 비운다. */
export const TAGS = {
  /** 지점 하나의 상세 데이터 */
  clinic: (slug: string) => `clinic:${slug.toLowerCase()}`,
  /** 목록·검색 선택지·sitemap (지점 추가·삭제, 이름·진료과·토요일 운영 변경 시) */
  list: 'clinic-list',
  /** 모든 지점 데이터. "가까운 지점"처럼 다른 지점 정보를 함께 보여 주는 부분에만 붙인다 */
  all: 'clinics-all',
} as const;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function apiGet<T>(path: string, tags: string[]): Promise<T | null> {
  const res = await fetch(`${apiBaseUrl}${path}`, {
    next: { revalidate: REVALIDATE_SECONDS, tags: [...tags, TAGS.all] },
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, `API ${path} → HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function apiGetRequired<T>(path: string, tags: string[]): Promise<T> {
  const body = await apiGet<T>(path, tags);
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
  return apiGet<ClinicDetail>(`/v1/clinics/${encodeURIComponent(slug)}`, [TAGS.clinic(slug)]);
});

export const getClinics = cache(() =>
  apiGetRequired<{ count: number; results: ClinicListItem[]; dataVersion: string }>('/v1/clinics', [TAGS.list]),
);

export const getSearchOptions = cache(() => apiGetRequired<SearchOptions>('/v1/search-options', [TAGS.list]));

export const getNearby = cache((id: string) =>
  apiGetRequired<{ results: (ClinicListItem & { distanceKm: number })[] }>(
    `/v1/clinics/${encodeURIComponent(id)}/nearby?limit=3`,
    // 다른 지점의 이름·거리를 보여 주므로 지점 하나 단위로 비울 수 없다. 전체 재생성(--all)이나 1시간 안전망으로 갱신된다.
    [],
  ),
);
