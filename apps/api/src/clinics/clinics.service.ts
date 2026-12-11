import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type Clinic,
  clinics,
  dataVersion,
  DEFAULT_RADIUS_KM,
  findClinic,
  hoursRows,
  isOpenOnSaturday,
  presets,
  RADIUS_OPTIONS_KM,
  regionText,
  searchClinics,
  type SearchQuery,
  specialties,
  toSearchCriteria,
} from '@upfall/core';

function toListItem(c: Clinic) {
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    specialty: c.specialty,
    region: regionText(c),
    address: c.address.display,
    latitude: c.latitude,
    longitude: c.longitude,
    saturdayOpen: isOpenOnSaturday(c),
    parking: c.parking,
    hours: hoursRows(c).map(({ label, value }) => ({ label, value })),
    detailPath: `/clinics/${c.slug}`,
  };
}

@Injectable()
export class ClinicsService {
  searchOptions() {
    return {
      presets,
      radiusOptionsKm: RADIUS_OPTIONS_KM,
      defaultRadiusKm: DEFAULT_RADIUS_KM,
      specialties,
      dataVersion,
    };
  }

  list() {
    return {
      count: clinics.length,
      results: clinics.map(toListItem),
      dataVersion,
    };
  }

  search(query: SearchQuery) {
    const hits = searchClinics(toSearchCriteria(query));
    return {
      query,
      count: hits.length,
      results: hits.map((h) => ({
        ...toListItem(h.clinic),
        // 정렬은 반올림 전 값으로 끝났다. 응답은 읽기 쉽게 소수 4자리.
        distanceKm: Math.round(h.distanceKm * 10000) / 10000,
      })),
      dataVersion,
    };
  }

  detail(id: string) {
    const clinic = findClinic(id);
    if (!clinic) {
      throw new NotFoundException({
        error: 'CLINIC_NOT_FOUND',
        message: `지점을 찾을 수 없습니다: ${id}`,
      });
    }
    return {
      ...clinic,
      region: regionText(clinic),
      detailPath: `/clinics/${clinic.slug}`,
      dataVersion,
    };
  }
}
