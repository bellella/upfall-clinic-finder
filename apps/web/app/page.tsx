import { SearchPanel, type ClinicRow } from '@/components/SearchPanel';
import { getClinics, getSearchOptions } from '@/lib/api';
import { apiBaseUrl } from '@/lib/site';

export const metadata = { alternates: { canonical: '/' } };

/**
 * 첫 화면(전체 지점 목록)은 모두에게 같아서 ISR로 캐시한다. 지점 목록이 바뀌면 clinic-list 태그로 다시 만든다.
 * 조건 검색 결과는 사람마다 달라서 브라우저가 API를 바로 호출한다.
 */
export const revalidate = 3600;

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
    latitude: c.latitude,
    longitude: c.longitude,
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
      <section className="data-info muted" aria-label="데이터 정보">
        <p>
          데이터: {options.dataset.source} · 기준일 {options.dataset.updatedAt} · 버전 {options.dataVersion}
        </p>
        <p>{options.dataset.notice}</p>
      </section>
    </>
  );
}
