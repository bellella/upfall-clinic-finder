import type { Clinic, TimeRange } from './types.js';

/** 화면, FAQ, JSON-LD 설명문이 같은 표기를 쓰도록 표기 규칙을 한곳에 둔다. */

export function formatRange(range: TimeRange | null): string {
  return range ? `${range.opens}-${range.closes}` : '휴무';
}

export interface HoursRow {
  key: 'weekdays' | 'saturday' | 'sunday';
  label: string;
  value: string;
}

export function hoursRows(clinic: Clinic): HoursRow[] {
  const h = clinic.openingHours;
  return [
    { key: 'weekdays', label: '평일 (월-금)', value: formatRange(h.weekdays) },
    { key: 'saturday', label: '토요일', value: formatRange(h.saturday) },
    { key: 'sunday', label: '일요일', value: formatRange(h.sunday) },
  ];
}

export function saturdayText(clinic: Clinic): string {
  const sat = clinic.openingHours.saturday;
  return sat ? `토요일 운영 (${formatRange(sat)})` : '토요일 운영하지 않음';
}

export function parkingText(clinic: Clinic): string {
  return clinic.parking ? '주차 가능' : '주차 불가 (전용 주차 공간 없음)';
}

/** 지역 표기. 예: "서울특별시 중구" */
export function regionText(clinic: Clinic): string {
  return `${clinic.address.city} ${clinic.address.district}`;
}

export function formatDistanceKm(km: number): string {
  return `${km.toFixed(2)}km`;
}

/** 상세 페이지 첫 문단이자 meta description. 질문에 바로 답할 수 있는 사실만 담는다. */
export function clinicSummary(clinic: Clinic): string {
  const h = clinic.openingHours;
  const weekday = h.weekdays ? `평일(월-금) ${formatRange(h.weekdays)}` : '평일 휴무';
  const sat = h.saturday ? `토요일 ${formatRange(h.saturday)}` : '토요일 휴무';
  const sun = h.sunday ? `일요일 ${formatRange(h.sunday)}` : '일요일 휴무';
  return `${clinic.name}은 ${regionText(clinic)}에 있는 과제용 가상 ${clinic.specialty}입니다. ${weekday}, ${sat}, ${sun}이며 ${clinic.parking ? '주차가 가능합니다' : '전용 주차 공간이 없습니다'}.`;
}
