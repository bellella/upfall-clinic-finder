import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  type Clinic,
  type ClinicDataset,
  computeDataVersion,
  DEFAULT_RADIUS_KM,
  deriveSpecialties,
  findClinicIn,
  hoursRows,
  isOpenOnSaturday,
  parseSearchQuery,
  RADIUS_OPTIONS_KM,
  regionText,
  searchClinics,
  toSearchCriteria,
} from '@upfall/core';
import { ClinicRepository } from './repository/clinic.repository.js';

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

const roundKm = (km: number) => Math.round(km * 10000) / 10000;

/**
 * 요청마다 저장소에서 데이터를 한 번 읽고, 검증·거리 계산·필터·정렬은 @upfall/core 순수 함수로 한다.
 * 저장소가 JSON이든 Postgres든 이 클래스는 바뀌지 않는다.
 */
@Injectable()
export class ClinicsService {
  constructor(@Inject(ClinicRepository) private readonly repo: ClinicRepository) {}

  get dataSource() {
    return this.repo.kind;
  }

  private async load() {
    const data = await this.repo.load();
    return { data, dataVersion: computeDataVersion(data) };
  }

  async health() {
    const { data, dataVersion } = await this.load();
    return { status: 'ok', dataSource: this.repo.kind, dataVersion, clinicCount: data.clinics.length };
  }

  async searchOptions() {
    const { data, dataVersion } = await this.load();
    return {
      presets: data.presets,
      radiusOptionsKm: RADIUS_OPTIONS_KM,
      defaultRadiusKm: DEFAULT_RADIUS_KM,
      specialties: deriveSpecialties(data.clinics),
      dataset: {
        version: data.version,
        notice: data.notice,
        source: data.clinics[0]?.source ?? null,
        updatedAt:
          data.clinics
            .map((c) => c.updatedAt)
            .sort()
            .at(-1) ?? null,
      },
      dataVersion,
    };
  }

  async list() {
    const { data, dataVersion } = await this.load();
    return { count: data.clinics.length, results: data.clinics.map(toListItem), dataVersion };
  }

  async search(rawQuery: Record<string, unknown>) {
    const { data, dataVersion } = await this.load();
    // 기준 위치·진료과 선택지는 저장소의 현재 데이터 기준으로 검증한다
    const parsed = parseSearchQuery(rawQuery ?? {}, {
      presets: data.presets,
      specialties: deriveSpecialties(data.clinics),
    });
    if (!parsed.ok) {
      throw new BadRequestException({
        error: 'INVALID_QUERY',
        message: '검색 조건이 올바르지 않습니다.',
        issues: parsed.issues,
      });
    }
    const hits = searchClinics(toSearchCriteria(parsed.value), data.clinics);
    return {
      query: parsed.value,
      count: hits.length,
      // 정렬은 반올림 전 값으로 끝났다. 응답은 읽기 쉽게 소수 4자리.
      results: hits.map((h) => ({ ...toListItem(h.clinic), distanceKm: roundKm(h.distanceKm) })),
      dataVersion,
    };
  }

  /** 기준 지점에서 가까운 다른 지점 (상세 페이지의 내부 링크용) */
  async nearby(id: string, limit: number) {
    const { data, dataVersion } = await this.load();
    const clinic = this.findOrThrow(data, id);
    const hits = searchClinics(
      {
        origin: { latitude: clinic.latitude, longitude: clinic.longitude },
        radiusKm: Number.POSITIVE_INFINITY,
        specialty: null,
        saturdayOnly: false,
      },
      data.clinics,
    )
      .filter((h) => h.clinic.id !== clinic.id)
      .slice(0, limit);
    return {
      origin: { id: clinic.id, slug: clinic.slug, name: clinic.name },
      count: hits.length,
      results: hits.map((h) => ({ ...toListItem(h.clinic), distanceKm: roundKm(h.distanceKm) })),
      dataVersion,
    };
  }

  async detail(id: string) {
    const { data, dataVersion } = await this.load();
    const clinic = this.findOrThrow(data, id);
    return { ...clinic, region: regionText(clinic), detailPath: `/clinics/${clinic.slug}`, dataVersion };
  }

  private findOrThrow(data: ClinicDataset, id: string): Clinic {
    const clinic = findClinicIn(data.clinics, id);
    if (!clinic) {
      throw new NotFoundException({ error: 'CLINIC_NOT_FOUND', message: `지점을 찾을 수 없습니다: ${id}` });
    }
    return clinic;
  }
}
