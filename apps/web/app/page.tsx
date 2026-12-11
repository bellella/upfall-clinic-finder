import { SearchPanel, type ClinicRow } from '@/components/SearchPanel';
import { getClinics, getSearchOptions } from '@/lib/api';
import { apiBaseUrl } from '@/lib/site';

export const metadata = { alternates: { canonical: '/' } };

export default async function HomePage() {
  const [list, options] = await Promise.all([getClinics(), getSearchOptions()]);
  const allClinics: ClinicRow[] = list.results.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    specialty: c.specialty,
    region: c.region,
    saturdayOpen: c.saturdayOpen,
    parking: c.parking,
  }));

  return (
    <>
      <h1 className="page-title">지점 찾기</h1>
      <p className="lede">기준 위치에서 가까운 지점을 찾습니다. 반경, 진료과, 토요일 운영 여부로 좁힐 수 있습니다.</p>
      <SearchPanel
        apiBaseUrl={apiBaseUrl}
        presets={options.presets.map((p) => ({ id: p.id, label: p.label }))}
        specialties={options.specialties}
        radiusOptions={options.radiusOptionsKm}
        defaultRadiusKm={options.defaultRadiusKm}
        allClinics={allClinics}
      />
    </>
  );
}
