import {
  clinics,
  DEFAULT_RADIUS_KM,
  isOpenOnSaturday,
  presets,
  RADIUS_OPTIONS_KM,
  regionText,
  specialties,
} from '@upfall/core';
import { SearchPanel, type ClinicRow } from '@/components/SearchPanel';
import { apiBaseUrl } from '@/lib/site';

export const metadata = { alternates: { canonical: '/' } };

export default function HomePage() {
  const allClinics: ClinicRow[] = clinics.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    specialty: c.specialty,
    region: regionText(c),
    saturdayOpen: isOpenOnSaturday(c),
    parking: c.parking,
  }));

  return (
    <>
      <h1 className="page-title">지점 찾기</h1>
      <p className="lede">기준 위치에서 가까운 지점을 찾습니다. 반경, 진료과, 토요일 운영 여부로 좁힐 수 있습니다.</p>
      <SearchPanel
        apiBaseUrl={apiBaseUrl}
        presets={presets.map((p) => ({ id: p.id, label: p.label }))}
        specialties={[...specialties]}
        radiusOptions={[...RADIUS_OPTIONS_KM]}
        defaultRadiusKm={DEFAULT_RADIUS_KM}
        allClinics={allClinics}
      />
    </>
  );
}
