'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { type FormEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ResultsMap } from './ResultsMap';

/**
 * 검색 폼과 결과 목록.
 * 거리 계산·필터·정렬·입력 검증은 모두 서버(Nest API)가 한다. 여기서는 요청을 만들고 상태를 보여 준다.
 *
 * 검색 조건은 URL(?preset=…&radiusKm=…)이 기준이고, 결과는 TanStack Query 캐시에 조건별로 저장한다.
 * 상세에 갔다가 뒤로 오면 이 컴포넌트는 새로 만들어지지만, 첫 렌더링 때 URL에서 조건을 읽어
 * 같은 키의 캐시를 바로 쓰므로 기본 목록이 잠깐 보이거나 다시 검색하지 않는다.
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

class SearchError extends Error {
  constructor(
    message: string,
    readonly details?: string[],
  ) {
    super(message);
  }
}

/* ---------- URL을 React 상태처럼 읽기 ---------- */
// 서버 HTML(ISR)은 조건 없는 화면이라 서버 값은 ''이다. 브라우저에서 페이지를 옮겨 올 때는 첫 렌더링부터 실제 URL을 읽는다.
const URL_EVENT = 'upfall:urlchange';
function subscribeUrl(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(URL_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(URL_EVENT, onChange);
  };
}
const readUrl = () => window.location.search;
const readServerUrl = () => '';
function replaceUrl(search: string) {
  window.history.replaceState(window.history.state, '', search ? `?${search}` : window.location.pathname);
  window.dispatchEvent(new Event(URL_EVENT));
}

// 현재 위치 좌표는 개인정보라 URL에 남기지 않는다. 메모리에만 두어 같은 탭 안의 뒤로가기에서만 다시 쓴다.
let lastCoords: { latitude: string; longitude: string } | null = null;

interface FormValues {
  origin: string;
  radiusKm: number;
  specialty: string;
  saturdayOnly: boolean;
}

export function SearchPanel({ apiBaseUrl, presets, specialties, radiusOptions, defaultRadiusKm, allClinics }: Props) {
  const urlSearch = useSyncExternalStore(subscribeUrl, readUrl, readServerUrl);

  // URL → 폼 값. 잘못된 값은 기본값으로 바꾼다.
  const parseForm = (search: string): FormValues => {
    const sp = new URLSearchParams(search);
    const preset = sp.get('preset');
    const radius = Number(sp.get('radiusKm'));
    const sp_specialty = sp.get('specialty') ?? '';
    return {
      origin:
        sp.get('origin') === CURRENT
          ? CURRENT
          : preset && presets.some((p) => p.id === preset)
            ? preset
            : (presets[0]?.id ?? CURRENT),
      radiusKm: radiusOptions.includes(radius) ? radius : defaultRadiusKm,
      specialty: specialties.includes(sp_specialty) ? sp_specialty : '',
      saturdayOnly: sp.get('saturdayOnly') === 'true',
    };
  };

  // 폼 값은 첫 렌더링 때 URL에서 바로 만든다(뒤로가기 때 기본값이 먼저 그려지지 않게).
  const [form, setForm] = useState<FormValues>(() => parseForm(urlSearch));
  const { origin, radiusKm, specialty, saturdayOnly } = form;
  const setField = <K extends keyof FormValues>(key: K, value: FormValues[K]) => setForm((f) => ({ ...f, [key]: value }));

  // 새로고침·공유 링크로 처음 열면 서버 HTML과 맞추느라 첫 렌더링의 URL이 ''이다. 실제 URL을 읽은 뒤 한 번만 폼에 반영한다.
  const formSyncedFrom = useRef(urlSearch);
  useLayoutEffect(() => {
    if (formSyncedFrom.current === '' && urlSearch !== '') {
      formSyncedFrom.current = urlSearch;
      setForm(parseForm(urlSearch));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSearch]);

  const [coords, setCoords] = useState(lastCoords);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  // URL(+현재 위치 좌표) → API 요청 조건. 조건이 없으면 검색하지 않고 전체 목록을 보여 준다.
  const request = useMemo(() => {
    const f = parseForm(urlSearch);
    const sp = new URLSearchParams(urlSearch);
    if (sp.get('origin') === CURRENT) {
      return coords ? buildParams(coords, f.radiusKm, f.specialty, f.saturdayOnly).toString() : null;
    }
    const preset = sp.get('preset');
    if (!preset || !presets.some((p) => p.id === preset)) return null;
    return buildParams({ preset }, f.radiusKm, f.specialty, f.saturdayOnly).toString();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSearch, coords]);

  const query = useQuery({
    queryKey: ['clinics', 'search', request],
    enabled: request !== null,
    placeholderData: keepPreviousData, // 다시 검색하는 동안 직전 결과를 흐리게 유지한다
    queryFn: async ({ signal }): Promise<SearchResponse> => {
      let res: Response;
      try {
        res = await fetch(`${apiBaseUrl}/v1/clinics/search?${request}`, {
          headers: { Accept: 'application/json' },
          signal,
        });
      } catch (e) {
        if (signal.aborted) throw e;
        throw new SearchError('검색 서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.');
      }
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new SearchError(
          res.status === 400
            ? '검색 조건을 서버가 받아들이지 않았습니다. 조건을 확인해 주세요.'
            : `검색 서버가 정상 응답하지 않았습니다 (HTTP ${res.status}).`,
          body?.issues?.map((i: { message: string }) => i.message),
        );
      }
      return body as SearchResponse;
    },
  });

  // 화면 상태. 조회 중에는 직전 결과(lastResult)를 흐리게 보여 준다.
  let status: Status;
  if (locating) status = { kind: 'locating' };
  else if (request !== null && query.isFetching) status = { kind: 'loading' };
  else if (request !== null && query.isError) {
    const err = query.error;
    status = {
      kind: 'error',
      message: err instanceof SearchError ? err.message : '검색 중 알 수 없는 오류가 났습니다. 다시 시도해 주세요.',
      details: err instanceof SearchError ? err.details : undefined,
    };
  } else if (request !== null && query.data) status = { kind: 'success', data: query.data };
  else status = { kind: 'idle' };
  const busy = status.kind === 'loading' || status.kind === 'locating';
  const lastResult = busy ? (query.data ?? null) : null;

  const presetRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  // 사용자가 검색 버튼을 눌렀을 때만 결과 제목으로 초점을 옮긴다(공유 URL 첫 진입·뒤로가기 때는 옮기지 않음).
  const focusResults = useRef(false);
  useEffect(() => {
    if ((status.kind === 'success' || status.kind === 'error') && focusResults.current) {
      focusResults.current = false;
      resultsHeading.current?.focus();
    }
  }, [status.kind, query.dataUpdatedAt, query.errorUpdatedAt]);

  function formSearch(o: string) {
    const sp = new URLSearchParams();
    if (o === CURRENT) sp.set('origin', CURRENT);
    else sp.set('preset', o);
    sp.set('radiusKm', String(radiusKm));
    if (specialty) sp.set('specialty', specialty);
    if (saturdayOnly) sp.set('saturdayOnly', 'true');
    return sp.toString();
  }

  // 조건을 URL에 반영한다. 조건이 같으면(다시 검색) 캐시를 무시하고 새로 받는다.
  function submit(search: string) {
    formSyncedFrom.current = search;
    if (`?${search}` === window.location.search && request !== null) void query.refetch();
    else replaceUrl(search);
  }

  function fallBackToPreset(message: string) {
    setLocating(false);
    setGeoMessage(message);
    const first = presets[0];
    if (first) {
      setField('origin', first.id);
      requestAnimationFrame(() => presetRefs.current[first.id]?.focus());
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    focusResults.current = true;
    setGeoMessage(null);
    if (origin !== CURRENT) {
      submit(formSearch(origin));
      return;
    }
    if (!('geolocation' in navigator)) {
      fallBackToPreset('이 브라우저는 위치 확인을 지원하지 않습니다. 기준 위치를 선택해 검색해 주세요.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) };
        const sameCoords = lastCoords?.latitude === next.latitude && lastCoords?.longitude === next.longitude;
        lastCoords = next;
        setCoords(next);
        setLocating(false);
        const search = formSearch(CURRENT);
        // 위치와 조건이 모두 같으면(다시 검색) 새로 받고, 다르면 URL·좌표가 바뀌면서 새 조건으로 검색된다.
        formSyncedFrom.current = search;
        if (`?${search}` !== window.location.search) replaceUrl(search);
        else if (sameCoords) void query.refetch();
      },
      (err) => {
        fallBackToPreset(
          err.code === err.PERMISSION_DENIED
            ? '위치 권한이 거절되어 현재 위치를 쓸 수 없습니다. 아래 기준 위치 중 하나를 선택해 검색해 주세요.'
            : '현재 위치를 확인하지 못했습니다. 기준 위치를 선택해 검색해 주세요.',
        );
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  }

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
                onChange={() => setField('origin', CURRENT)}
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
                  onChange={() => setField('origin', p.id)}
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
          <select id="radiusKm" value={radiusKm} onChange={(e) => setField('radiusKm', Number(e.target.value))}>
            {radiusOptions.map((r) => (
              <option key={r} value={r}>
                {r}km 이내
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="specialty">진료과</label>
          <select id="specialty" value={specialty} onChange={(e) => setField('specialty', e.target.value)}>
            <option value="">전체</option>
            {specialties.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <label className="checkbox">
          <input type="checkbox" checked={saturdayOnly} onChange={(e) => setField('saturdayOnly', e.target.checked)} />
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
          onRetry={() => void query.refetch()}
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
