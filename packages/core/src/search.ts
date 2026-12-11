import { clinics as allClinics } from './data.js';
import { haversineKm } from './geo.js';
import type { Clinic, Coordinates } from './types.js';

export const RADIUS_OPTIONS_KM = [1, 3, 5, 10] as const;
export type RadiusKm = (typeof RADIUS_OPTIONS_KM)[number];
export const DEFAULT_RADIUS_KM: RadiusKm = 3;

export interface SearchCriteria {
  origin: Coordinates;
  radiusKm: number;
  /** null이면 진료과 조건 없음 */
  specialty: string | null;
  saturdayOnly: boolean;
}

export interface SearchHit {
  clinic: Clinic;
  /** 반올림하지 않은 거리(km) */
  distanceKm: number;
}

export function isOpenOnSaturday(clinic: Clinic): boolean {
  return clinic.openingHours.saturday !== null;
}

/**
 * 반경·진료과·토요일 조건을 AND로 결합하고,
 * 반올림 전 거리 오름차순 → 같으면 지점 ID 오름차순으로 정렬한다.
 */
export function searchClinics(criteria: SearchCriteria, source: readonly Clinic[] = allClinics): SearchHit[] {
  return source
    .map((clinic) => ({
      clinic,
      distanceKm: haversineKm(criteria.origin, clinic),
    }))
    .filter(({ clinic, distanceKm }) => {
      if (distanceKm > criteria.radiusKm) return false;
      if (criteria.specialty !== null && clinic.specialty !== criteria.specialty) return false;
      if (criteria.saturdayOnly && !isOpenOnSaturday(clinic)) return false;
      return true;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm || a.clinic.id.localeCompare(b.clinic.id));
}
