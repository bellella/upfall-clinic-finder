import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  buildMedicalClinicJsonLd,
  clinics,
  clinicSummary,
  findClinic,
  haversineKm,
  hoursRows,
  parkingText,
  regionText,
  saturdayText,
} from '@upfall/core';
import { absoluteUrl } from '@/lib/site';

/** 10개 지점을 빌드 시점에 HTML로 만든다(SSG). 목록에 없는 slug는 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return clinics.map((c) => ({ slug: c.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const clinic = findClinic((await params).slug);
  if (!clinic) return {};
  const path = `/clinics/${clinic.slug}`;
  return {
    title: `${clinic.name} - ${clinic.specialty} · ${regionText(clinic)}`,
    description: clinicSummary(clinic),
    alternates: { canonical: path },
    openGraph: {
      title: clinic.name,
      description: clinicSummary(clinic),
      url: path,
    },
  };
}

export default async function ClinicPage({ params }: Params) {
  const clinic = findClinic((await params).slug);
  if (!clinic) notFound();

  const url = absoluteUrl(`/clinics/${clinic.slug}`);
  const jsonLd = buildMedicalClinicJsonLd(clinic, url);
  const nearby = clinics
    .filter((c) => c.id !== clinic.id)
    .map((c) => ({ c, d: haversineKm(clinic, c) }))
    .sort((a, b) => a.d - b.d || a.c.id.localeCompare(b.c.id))
    .slice(0, 3);

  return (
    <article className="detail">
      <script
        type="application/ld+json"
        // JSON-LD는 화면과 같은 원본(@upfall/core)에서 만든다.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <nav aria-label="현재 위치" className="breadcrumb">
        <Link href="/">지점 찾기</Link> <span aria-hidden="true">/</span> <span>{clinic.name}</span>
      </nav>

      <h1 className="page-title">{clinic.name}</h1>
      <p className="lede">{clinicSummary(clinic)}</p>

      <section aria-labelledby="info-heading" className="detail-section">
        <h2 id="info-heading">기본 정보</h2>
        <dl className="info-list">
          <div>
            <dt>지역</dt>
            <dd>{regionText(clinic)}</dd>
          </div>
          <div>
            <dt>주소</dt>
            <dd>{clinic.address.display}</dd>
          </div>
          <div>
            <dt>진료과</dt>
            <dd>{clinic.specialty}</dd>
          </div>
          <div>
            <dt>주차</dt>
            <dd>{parkingText(clinic)}</dd>
          </div>
          <div>
            <dt>좌표</dt>
            <dd>
              위도 {clinic.latitude}, 경도 {clinic.longitude} <span className="muted">(거리 계산용)</span>
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="hours-heading" className="detail-section">
        <h2 id="hours-heading">운영시간</h2>
        <table className="hours">
          <caption className="sr-only">{clinic.name} 요일별 운영시간 (한국 시간)</caption>
          <tbody>
            {hoursRows(clinic).map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">{saturdayText(clinic)} · 한국 시간 기준</p>
      </section>

      <section aria-labelledby="faq-heading" className="detail-section">
        <h2 id="faq-heading">자주 묻는 질문</h2>
        <dl className="faq">
          {clinic.faq.map((f) => (
            <div key={f.question}>
              <dt>{f.question}</dt>
              <dd>{f.answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="nearby-heading" className="detail-section">
        <h2 id="nearby-heading">가까운 다른 지점</h2>
        <ul className="nearby">
          {nearby.map(({ c, d }) => (
            <li key={c.id}>
              <Link href={`/clinics/${c.slug}`}>{c.name}</Link>
              <span className="muted">
                {' '}
                {c.specialty} · 약 {d.toFixed(1)}km
              </span>
            </li>
          ))}
        </ul>
        <p>
          <Link href="/">전체 지점에서 다시 찾기</Link>
        </p>
      </section>

      <p className="source muted">
        출처: {clinic.source} · 정보 기준일 {clinic.updatedAt} · 지점 ID {clinic.id}
      </p>
    </article>
  );
}
