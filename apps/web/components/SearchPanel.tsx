'use client';

import Link from 'next/link';
import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ResultsMap } from './ResultsMap';

/**
 * 검색 폼과 결과 목록.
 * 거리 계산·필터·정렬·입력 검증은 모두 서버(Nest API)가 한다. 여기서는 요청을 만들고 상태를 보여 준다.
 */

export interface ClinicRow {
  id: string;
  slug: string;
  name: string;
  specialty: string;
  region: string;
  saturdayOpen: boolean;
  parking: boolean;
  latitude: number;
  longitude: number;
  distanceKm?: number;
}

interface SearchResponse {
  query: {
    origin: { type: 'preset' | 'coordinates'; label: string; latitude: number; longitude: number };
    radiusKm: number;
    specialty: string | null;
    saturdayOnly: boolean;
  };
  count: number;
  results: ClinicRow[];
}

type Status =
  | { kind: 'idle' }
  | { kind: 'locating' }
  | { kind: 'loading' }
  | { kind: 'success'; data: SearchResponse }
  | { kind: 'error'; message: string; details?: string[] };

interface Props {
  apiBaseUrl: string;
  presets: { id: string; label: string }[];
  specialties: string[];
  radiusOptions: number[];
  defaultRadiusKm: number;
  allClinics: ClinicRow[];
}

const CURRENT = 'current';

export function SearchPanel({ apiBaseUrl, presets, specialties, radiusOptions, defaultRadiusKm, allClinics }: Props) {
  const [origin, setOrigin] = useState<string>(presets[0]?.id ?? CURRENT);
  const [radiusKm, setRadiusKm] = useState<number>(defaultRadiusKm);
  const [specialty, setSpecialty] = useState<string>('');
  const [saturdayOnly, setSaturdayOnly] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  // 다시 검색하는 동안 직전 결과를 흐리게 유지하기 위해 보관한다.
  const [lastResult, setLastResult] = useState<SearchResponse | null>(null);

  const lastParams = useRef<URLSearchParams | null>(null);
  const requestSeq = useRef(0);
  const presetRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  // 사용자가 검색 버튼을 눌렀을 때만 결과 제목으로 초점을 옮긴다(공유 URL 첫 진입 때는 옮기지 않음).
  const focusResults = useRef(false);

  const runSearch = useCallback(
    async (params: URLSearchParams) => {
      const seq = ++requestSeq.current;
      lastParams.current = params;
      setStatus({ kind: 'loading' });
      try {
        const res = await fetch(`${apiBaseUrl}/v1/clinics/search?${params.toString()}`, {
          headers: { Accept: 'application/json' },
        });
        const body = await res.json().catch(() => null);
        if (seq !== requestSeq.current) return; // 더 최근 요청이 있으면 무시
        if (!res.ok) {
          const details: string[] | undefined = body?.issues?.map((i: { message: string }) => i.message);
          setStatus({
            kind: 'error',
            message:
              res.status === 400
                ? '검색 조건을 서버가 받아들이지 않았습니다. 조건을 확인해 주세요.'
                : `검색 서버가 정상 응답하지 않았습니다 (HTTP ${res.status}).`,
            details,
          });
          return;
        }
        setStatus({ kind: 'success', data: body as SearchResponse });
        setLastResult(body as SearchResponse);
      } catch {
        if (seq !== requestSeq.current) return;
        setStatus({
          kind: 'error',
          message: '검색 서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.',
        });
      }
    },
    [apiBaseUrl],
  );

  // 공유된 URL(?preset=gangnam&radiusKm=3...)로 들어오면 같은 조건으로 바로 검색한다.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const preset = sp.get('preset');
    const radius = Number(sp.get('radiusKm'));
    const sp_specialty = sp.get('specialty');
    const sat = sp.get('saturdayOnly') === 'true';
    if (radiusOptions.includes(radius)) setRadiusKm(radius);
    if (sp_specialty && specialties.includes(sp_specialty)) setSpecialty(sp_specialty);
    setSaturdayOnly(sat);
    if (sp.get('origin') === CURRENT) {
      setOrigin(CURRENT);
      return;
    }
    if (preset && presets.some((p) => p.id === preset)) {
      setOrigin(preset);
      void runSearch(
        buildParams({ preset }, radiusOptions.includes(radius) ? radius : defaultRadiusKm, sp_specialty ?? '', sat),
      );
    }
    // 첫 진입 때 한 번만 실행
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if ((status.kind === 'success' || status.kind === 'error') && focusResults.current) {
      focusResults.current = false;
      resultsHeading.current?.focus();
    }
  }, [status]);

  function syncUrl() {
    const sp = new URLSearchParams();
    // 현재 위치 좌표는 개인정보라 URL에 남기지 않는다.
    if (origin === CURRENT) sp.set('origin', CURRENT);
    else sp.set('preset', origin);
    sp.set('radiusKm', String(radiusKm));
    if (specialty) sp.set('specialty', specialty);
    if (saturdayOnly) sp.set('saturdayOnly', 'true');
    window.history.replaceState(null, '', `?${sp.toString()}`);
  }

  function fallBackToPreset(message: string, previous: Status) {
    setGeoMessage(message);
    setStatus(previous);
    const first = presets[0];
    if (first) {
      setOrigin(first.id);
      requestAnimationFrame(() => presetRefs.current[first.id]?.focus());
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    focusResults.current = true;
    setGeoMessage(null);
    syncUrl();
    if (origin !== CURRENT) {
      void runSearch(buildParams({ preset: origin }, radiusKm, specialty, saturdayOnly));
      return;
    }
    const previous = status.kind === 'loading' || status.kind === 'locating' ? { kind: 'idle' as const } : status;
    if (!('geolocation' in navigator)) {
      fallBackToPreset('이 브라우저는 위치 확인을 지원하지 않습니다. 기준 위치를 선택해 검색해 주세요.', previous);
      return;
    }
    setStatus({ kind: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void runSearch(
          buildParams(
            {
              latitude: pos.coords.latitude.toFixed(6),
              longitude: pos.coords.longitude.toFixed(6),
            },
            radiusKm,
            specialty,
            saturdayOnly,
          ),
        );
      },
      (err) => {
        fallBackToPreset(
          err.code === err.PERMISSION_DENIED
            ? '위치 권한이 거절되어 현재 위치를 쓸 수 없습니다. 아래 기준 위치 중 하나를 선택해 검색해 주세요.'
            : '현재 위치를 확인하지 못했습니다. 기준 위치를 선택해 검색해 주세요.',
          previous,
        );
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  }

  const busy = status.kind === 'loading' || status.kind === 'locating';

  // 지도에 보여 줄 내용: 목록과 같은 결과. 검색 전·오류일 때는 전체 지점
  const shown = status.kind === 'success' ? status.data : busy ? lastResult : null;
  const mapView = useMemo(
    () => ({
      points: shown ? shown.results : allClinics,
      origin: shown ? shown.query.origin : null,
      radiusKm: shown ? shown.query.radiusKm : null,
    }),
    [shown, allClinics],
  );
  const map = <ResultsMap points={mapView.points} origin={mapView.origin} radiusKm={mapView.radiusKm} />;

  return (
    <div className="search-layout">
      <form className="search-form" onSubmit={onSubmit} aria-describedby="search-help">
        <fieldset>
          <legend>기준 위치</legend>
          <div className="radio-grid">
            <label className="radio">
              <input
                type="radio"
                name="origin"
                value={CURRENT}
                checked={origin === CURRENT}
                onChange={() => setOrigin(CURRENT)}
              />
              현재 위치
            </label>
            {presets.map((p) => (
              <label className="radio" key={p.id}>
                <input
                  ref={(el) => {
                    presetRefs.current[p.id] = el;
                  }}
                  type="radio"
                  name="origin"
                  value={p.id}
                  checked={origin === p.id}
                  onChange={() => setOrigin(p.id)}
                />
                {p.label}
              </label>
            ))}
          </div>
          {geoMessage && (
            <p className="field-message" role="alert">
              {geoMessage}
            </p>
          )}
        </fieldset>

        <div className="field">
          <label htmlFor="radiusKm">반경</label>
          <select id="radiusKm" value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))}>
            {radiusOptions.map((r) => (
              <option key={r} value={r}>
                {r}km 이내
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="specialty">진료과</label>
          <select id="specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
            <option value="">전체</option>
            {specialties.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <label className="checkbox">
          <input type="checkbox" checked={saturdayOnly} onChange={(e) => setSaturdayOnly(e.target.checked)} />
          토요일에 운영하는 지점만
        </label>

        <button type="submit" className="button" disabled={busy}>
          {status.kind === 'locating' ? '위치 확인 중…' : status.kind === 'loading' ? '검색 중…' : '검색'}
        </button>
        <p id="search-help" className="help">
          거리는 기준 위치에서 지점까지의 직선거리입니다.
        </p>
      </form>

      <section className="results" aria-labelledby="results-heading" aria-busy={busy}>
        <Results
          status={status}
          lastResult={lastResult}
          allClinics={allClinics}
          headingRef={resultsHeading}
          map={map}
          onRetry={() => lastParams.current && runSearch(lastParams.current)}
        />
      </section>
    </div>
  );
}

function buildParams(
  origin: { preset: string } | { latitude: string; longitude: string },
  radiusKm: number,
  specialty: string,
  saturdayOnly: boolean,
) {
  const p = new URLSearchParams(origin);
  p.set('radiusKm', String(radiusKm));
  if (specialty) p.set('specialty', specialty);
  p.set('saturdayOnly', String(saturdayOnly));
  return p;
}

function describeQuery(q: SearchResponse['query']) {
  const parts = [`${q.origin.type === 'coordinates' ? '현재 위치' : q.origin.label}에서 ${q.radiusKm}km 이내`];
  parts.push(q.specialty ?? '전체 진료과');
  if (q.saturdayOnly) parts.push('토요일 운영');
  return parts.join(' · ');
}

function Results({
  status,
  lastResult,
  allClinics,
  headingRef,
  map,
  onRetry,
}: {
  status: Status;
  lastResult: SearchResponse | null;
  allClinics: ClinicRow[];
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  map: ReactNode;
  onRetry: () => void;
}) {
  if (status.kind === 'success') {
    const { data } = status;
    return (
      <>
        <h2 id="results-heading" ref={headingRef} tabIndex={-1}>
          검색 결과 {data.count}곳
        </h2>
        <p className="results-summary" role="status">
          {describeQuery(data.query)} · 가까운 순
        </p>
        {map}
        {data.count === 0 ? (
          <div className="empty">
            <p>조건에 맞는 지점이 없습니다.</p>
            <p className="muted">반경을 넓히거나 진료과·토요일 조건을 풀고 다시 검색해 보세요.</p>
          </div>
        ) : (
          <ClinicList rows={data.results} />
        )}
      </>
    );
  }

  if (status.kind === 'error') {
    return (
      <>
        <h2 id="results-heading" ref={headingRef} tabIndex={-1}>
          검색 결과
        </h2>
        <div className="error" role="alert">
          <p>{status.message}</p>
          {status.details && (
            <ul>
              {status.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
          <button type="button" className="button button-secondary" onClick={onRetry}>
            다시 시도
          </button>
        </div>
      </>
    );
  }

  const busy = status.kind === 'loading' || status.kind === 'locating';
  const busyText = status.kind === 'locating' ? '현재 위치를 확인하고 있습니다…' : '가까운 지점을 찾고 있습니다…';
  if (busy && lastResult) {
    return (
      <>
        <h2 id="results-heading" ref={headingRef} tabIndex={-1}>
          검색 결과 {lastResult.count}곳
        </h2>
        <p className="results-summary" role="status">
          {busyText}
        </p>
        {map}
        <div className="is-loading">
          <ClinicList rows={lastResult.results} />
        </div>
      </>
    );
  }
  return (
    <>
      <h2 id="results-heading" ref={headingRef} tabIndex={-1}>
        전체 지점 {allClinics.length}곳
      </h2>
      <p className="results-summary" role="status">
        {status.kind === 'locating'
          ? '현재 위치를 확인하고 있습니다…'
          : status.kind === 'loading'
            ? '가까운 지점을 찾고 있습니다…'
            : '조건을 고른 뒤 검색하면 가까운 순으로 보여 드립니다.'}
      </p>
      {map}
      <div className={busy ? 'is-loading' : undefined}>
        <ClinicList rows={allClinics} />
      </div>
    </>
  );
}

function ClinicList({ rows }: { rows: ClinicRow[] }) {
  return (
    <ol className="clinic-list">
      {rows.map((r, i) => (
        <li key={r.id}>
          <Link href={`/clinics/${r.slug}`} className="clinic-row">
            <span className="clinic-row-num" aria-hidden="true">
              {i + 1}
            </span>
            <span className="clinic-row-main">
              <span className="clinic-row-name">{r.name}</span>
              <span className="clinic-row-meta">
                {r.specialty} · {r.region} · {r.saturdayOpen ? '토요일 운영' : '토요일 휴무'} ·{' '}
                {r.parking ? '주차 가능' : '주차 불가'}
              </span>
            </span>
            {r.distanceKm !== undefined && <span className="clinic-row-distance">{r.distanceKm.toFixed(2)}km</span>}
          </Link>
        </li>
      ))}
    </ol>
  );
}
