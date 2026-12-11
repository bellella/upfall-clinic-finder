import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type Clinic,
  clinics,
  dataset,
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
    updatedAt: c.updatedAt,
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
      dataset: {
        version: dataset.version,
        notice: dataset.notice,
        source: clinics[0]?.source ?? null,
        updatedAt:
          clinics
            .map((c) => c.updatedAt)
            .sort()
            .at(-1) ?? null,
      },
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

  /** 기준 지점에서 가까운 다른 지점 (상세 페이지의 내부 링크용). 거리 계산은 서버에서 한다. */
  nearby(id: string, limit: number) {
    const clinic = this.findOrThrow(id);
    const hits = searchClinics({
      origin: { latitude: clinic.latitude, longitude: clinic.longitude },
      radiusKm: Number.POSITIVE_INFINITY,
      specialty: null,
      saturdayOnly: false,
    })
      .filter((h) => h.clinic.id !== clinic.id)
      .slice(0, limit);
    return {
      origin: { id: clinic.id, slug: clinic.slug, name: clinic.name },
      count: hits.length,
      results: hits.map((h) => ({ ...toListItem(h.clinic), distanceKm: Math.round(h.distanceKm * 10000) / 10000 })),
      dataVersion,
    };
  }

  detail(id: string) {
    const clinic = this.findOrThrow(id);
    return {
      ...clinic,
      region: regionText(clinic),
      detailPath: `/clinics/${clinic.slug}`,
      dataVersion,
    };
  }

  private findOrThrow(id: string): Clinic {
    const clinic = findClinic(id);
    if (!clinic) {
      throw new NotFoundException({ error: 'CLINIC_NOT_FOUND', message: `지점을 찾을 수 없습니다: ${id}` });
    }
    return clinic;
  }
}
