#!/usr/bin/env node
// 배포(또는 로컬) URL을 대상으로 공통 사례·GEO 항목을 HTTP로 검증하고 Markdown 보고서를 만든다.
// JavaScript를 실행하지 않은 원본 HTTP 응답만 본다(검색엔진·AI 수집기가 처음 받는 HTML 기준).
//
// 사용법:
//   npm run build:core
//   WEB_URL=https://upfall-democlinic.vercel.app API_URL=https://upfall-clinic-finder-api.vercel.app \
//     node scripts/verify.mjs [--external] [--out docs/verification/production.md]
//   --external: W3C Nu HTML Checker, Schema.org Validator(외부 서비스)까지 호출
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import {
  buildMedicalClinicJsonLd,
  clinics,
  dataVersion as seedVersion,
  formatRange,
  parkingText,
  regionText,
} from '../packages/core/dist/index.js';

const WEB = (process.env.WEB_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const API = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
const SITE = (process.env.SITE_URL ?? WEB).replace(/\/+$/, '');
const args = process.argv.slice(2);
const EXTERNAL = args.includes('--external');
const outIdx = args.indexOf('--out');
const OUT = outIdx >= 0 ? args[outIdx + 1] : null;
const cases = JSON.parse(await readFile(new URL('../packages/core/test/cases.json', import.meta.url), 'utf8'));

const results = []; // { group, id, name, ok, detail, skipped }
const check = (group, id, name, ok, detail = '') => {
  results.push({ group, id, name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${group}] ${id} ${name}${detail ? ` - ${detail}` : ''}`);
};
/** 외부 서비스가 응답하지 않은 경우(레이트 리밋 등). 실패로 세지 않고 따로 표시한다. */
const skip = (group, id, name, detail) => {
  results.push({ group, id, name, ok: true, skipped: true, detail });
  console.log(`SKIP  [${group}] ${id} ${name} - ${detail}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, init) {
  const res = await fetch(url, { redirect: 'manual', ...init });
  const text = await res.text();
  return { res, text };
}
const json = (t) => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};

/** script/style 제거 후 태그를 벗긴 본문 텍스트 */
function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/<!-- -->/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const meta = (html, re) => html.match(re)?.[1];

// ---------------------------------------------------------------- 1. API 기능 사례
for (const c of cases.searchCases) {
  const qs = new URLSearchParams({
    preset: c.input.preset,
    radiusKm: String(c.input.radiusKm),
    saturdayOnly: String(c.input.saturdayOnly),
    ...(c.input.specialty ? { specialty: c.input.specialty } : {}),
  });
  const { res, text } = await get(`${API}/v1/clinics/search?${qs}`);
  const body = json(text);
  const ids = body?.results?.map((r) => r.id) ?? [];
  const distOk = (body?.results ?? []).every((r) => Math.abs(r.distanceKm - c.expectedDistanceKm[r.id]) <= 0.05);
  check(
    'API',
    c.id,
    `${JSON.stringify(c.input)} → [${c.expectedIds.join(', ')}]`,
    res.status === 200 && JSON.stringify(ids) === JSON.stringify(c.expectedIds) && distOk,
    `HTTP ${res.status}, 결과 [${ids.join(', ')}]${body?.results?.length ? `, 거리 ${body.results.map((r) => r.distanceKm).join('/')}` : ''}`,
  );
}

for (const qs of ['latitude=91&longitude=127', 'preset=gangnam&radiusKm=-1']) {
  const { res, text } = await get(`${API}/v1/clinics/search?${qs}`);
  const leaks = /\bat\s+\S+\s+\(|node_modules|\/var\/task|stack|Error:/i.test(text);
  check(
    'API',
    'S5',
    `?${qs} → 400, 스택·비밀값 미노출`,
    res.status === 400 && !leaks,
    `HTTP ${res.status} ${text.slice(0, 160)}`,
  );
}

{
  const a = await get(`${API}/v1/clinics/C99`);
  check('API', 'S6', '상세 API 없는 ID → 404', a.res.status === 404, `HTTP ${a.res.status} ${a.text.slice(0, 120)}`);
  const w = await get(`${WEB}/clinics/c99`);
  check('WEB', 'S6', '상세 페이지 없는 slug → 404', w.res.status === 404, `HTTP ${w.res.status}`);
}

// ---------------------------------------------------------------- 2. 상세 HTML (JS 실행 전)
const titles = new Set();
const pages = {};
for (const c of clinics) {
  const url = `${WEB}/clinics/${c.slug}`;
  const canonicalExpected = `${SITE}/clinics/${c.slug}`;
  const { res, text: html } = await get(url);
  pages[c.id] = html;
  const text = visibleText(html);
  const title = meta(html, /<title>([^<]*)<\/title>/);
  const desc = meta(html, /<meta name="description" content="([^"]*)"/);
  const canonical = meta(html, /<link rel="canonical" href="([^"]*)"/);
  const robots = meta(html, /<meta name="robots" content="([^"]*)"/);
  titles.add(title);

  const facts = [
    c.address.display,
    regionText(c),
    c.specialty,
    formatRange(c.openingHours.weekdays),
    formatRange(c.openingHours.saturday),
    parkingText(c),
    ...c.faq.flatMap((f) => [f.question, f.answer]),
  ];
  const missing = facts.filter((f) => !text.includes(f));
  check(
    'HTML',
    c.id,
    '초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개',
    res.status === 200 && missing.length === 0,
    missing.length ? `누락: ${missing.join(' | ')}` : `HTTP ${res.status}`,
  );
  if (c.id === 'C01') {
    // 같은 페이지를 한 번 더 요청해 저장된 HTML(ISR)이 나가는지 확인한다
    const again = await get(`${WEB}/clinics/${c.slug}`);
    const vc = again.res.headers.get('x-vercel-cache') ?? '';
    const nc = again.res.headers.get('x-nextjs-cache') ?? '';
    check(
      'ISR',
      c.id,
      '상세는 저장된 HTML로 응답 (ISR 캐시 적중)',
      /HIT|STALE|PRERENDER/.test(vc) || /HIT|STALE/.test(nc),
      `x-vercel-cache: ${vc || '-'}, x-nextjs-cache: ${nc || '-'}`,
    );
    const rv = await fetch(`${WEB}/api/revalidate`, { method: 'POST', body: '{"all":true}' });
    check(
      'ISR',
      'REVALIDATE',
      '재생성 주소는 비밀값 없이 호출하면 거부',
      rv.status === 401 || rv.status === 503,
      `HTTP ${rv.status}`,
    );
    const alt = await get(`${WEB}/clinics/${c.id}`);
    check(
      'ISR',
      c.id,
      '대문자 ID 주소는 canonical slug로 308 이동',
      alt.res.status === 308 && (alt.res.headers.get('location') ?? '').endsWith(`/clinics/${c.slug}`),
      `HTTP ${alt.res.status} → ${alt.res.headers.get('location')}`,
    );
  }
  check(
    'META',
    c.id,
    'title·description·canonical·noindex',
    title && desc && canonical === canonicalExpected && /noindex/.test(robots ?? ''),
    `canonical=${canonical}, robots=${robots}`,
  );

  const ldRaw = meta(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  const ld = ldRaw ? json(ldRaw) : null;
  const expected = buildMedicalClinicJsonLd(c, canonicalExpected);
  const same =
    ld &&
    ld['@type'] === 'MedicalClinic' &&
    ld.name === c.name &&
    ld.url === canonicalExpected &&
    ld.address?.streetAddress === c.address.display &&
    ld.geo?.latitude === c.latitude &&
    ld.geo?.longitude === c.longitude &&
    JSON.stringify(ld.openingHoursSpecification) === JSON.stringify(expected.openingHoursSpecification);
  const shownOnPage =
    ld && text.includes(ld.name) && text.includes(String(ld.geo.latitude)) && text.includes(String(ld.geo.longitude));
  check(
    'JSON-LD',
    c.id,
    'MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면',
    same && shownOnPage,
    ld ? '' : 'JSON-LD 없음',
  );

  const links = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
  check(
    'LINK',
    c.id,
    '내부 링크(목록 + 다른 지점)',
    links.includes('/') && links.some((h) => /^\/clinics\/c\d+$/.test(h) && h !== `/clinics/${c.slug}`),
    `${links.filter((h) => h.startsWith('/')).length}개`,
  );
}
check('META', 'ALL', '상세 10개 title이 모두 다름', titles.size === clinics.length, `${titles.size}개`);

{
  const { res, text: html } = await get(`${WEB}/`);
  const text = visibleText(html);
  check(
    'HTML',
    'HOME',
    '목록 페이지 초기 HTML에 10개 지점 링크·검색 폼',
    res.status === 200 &&
      clinics.every((c) => html.includes(`href="/clinics/${c.slug}"`)) &&
      text.includes('기준 위치') &&
      text.includes('반경'),
    `HTTP ${res.status}`,
  );
  check(
    'META',
    'HOME',
    '가상기관 고지 + noindex',
    text.includes('과제용 가상 의료기관') &&
      /<meta name="robots" content="noindex/.test(html) &&
      res.headers.get('x-robots-tag')?.includes('noindex'),
    `X-Robots-Tag: ${res.headers.get('x-robots-tag')}`,
  );
  const homeCanonical = meta(html, /<link rel="canonical" href="([^"]*)"/);
  check('META', 'HOME', '메인 canonical = sitemap 메인 URL', homeCanonical === SITE, `canonical=${homeCanonical}`);
  const version = text.match(/버전 (\S+)/)?.[1];
  const healthRes = json((await get(`${API}/health`)).text);
  const expectedSource = process.env.EXPECT_DATA_SOURCE ?? (API.startsWith('https://') ? 'postgres' : null);
  check(
    'DATA',
    'SOURCE',
    `API 데이터 저장소${expectedSource ? ` = ${expectedSource}` : ''}`,
    healthRes?.dataSource && (!expectedSource || healthRes.dataSource === expectedSource),
    `dataSource=${healthRes?.dataSource}`,
  );
  const health = json((await get(`${API}/health`)).text);
  check(
    'DATA',
    'VERSION',
    '웹 = API = 시드(clinics.json) 데이터 버전',
    version && version === health?.dataVersion && version === seedVersion,
    `web=${version}, api=${health?.dataVersion}, seed=${seedVersion}`,
  );
}

// ---------------------------------------------------------------- 3. sitemap / robots
{
  const { res, text } = await get(`${WEB}/sitemap.xml`);
  const locs = [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expected = [SITE, ...clinics.map((c) => `${SITE}/clinics/${c.slug}`)];
  const missing = expected.filter((u) => !locs.includes(u));
  check(
    'DISCOVERY',
    'sitemap',
    'sitemap.xml = 메인 + 상세 10개',
    res.status === 200 && missing.length === 0 && locs.length === 11,
    `${locs.length}개 URL${missing.length ? `, 누락 ${missing.join(', ')}` : ''}`,
  );
  const r = await get(`${WEB}/robots.txt`);
  check(
    'DISCOVERY',
    'robots',
    'robots.txt 접근 가능 + Sitemap 경로',
    r.res.status === 200 && r.text.includes(`Sitemap: ${SITE}/sitemap.xml`) && /Allow: \//.test(r.text),
    r.text.replace(/\n/g, ' ⏎ '),
  );
}

// ---------------------------------------------------------------- 4. GEO 공통 질문 (페이지 본문에서 기준 답 찾기)
const geoRows = [];
const geoNeedles = {
  G1: ['09:00-18:00'],
  G2: ['토요일 운영하지 않음'],
  G3: ['주차 가능'],
  G4: ['치과'],
  G5: ['서울특별시 중구', '실제 주소 아님'],
};
for (const q of cases.geoQuestions) {
  const c = clinics.find((x) => x.id === q.clinicId);
  const url = `${SITE}/clinics/${c.slug}`;
  const text = visibleText(pages[c.id]);
  const needles = geoNeedles[q.id];
  const found = needles.every((n) => text.includes(n));
  const sentence = text.split(/(?<=[.다])\s/).find((s) => needles.every((n) => s.includes(n)));
  geoRows.push({ ...q, url, found, evidence: sentence ?? needles.join(' + ') });
  check('GEO', q.id, `${q.question} → ${q.expectedFact}`, found, url);
}

// ---------------------------------------------------------------- 5. 외부 검증기 (선택)
const external = [];
if (EXTERNAL) {
  for (const p of ['/', '/clinics/c01', '/clinics/c08']) {
    const url = `${WEB}${p}`;
    const r = await fetch(`https://validator.w3.org/nu/?doc=${encodeURIComponent(url)}&out=json`, {
      headers: { 'User-Agent': 'upfall-clinic-finder-verify/1.0' },
    });
    const body = await r.json().catch(() => null);
    await sleep(1500);
    if (!body?.messages) {
      skip('VALIDATOR', 'HTML', `W3C Nu: ${p}`, `검증기 응답 없음 (HTTP ${r.status})`);
      continue;
    }
    const errors = body?.messages?.filter((m) => m.type === 'error') ?? [];
    const warnings = body?.messages?.filter((m) => m.type === 'info' && m.subType === 'warning') ?? [];
    external.push({
      tool: 'W3C Nu HTML Checker',
      url,
      errors: errors.length,
      warnings: warnings.length,
      sample: errors.slice(0, 3).map((e) => e.message),
    });
    check(
      'VALIDATOR',
      'HTML',
      `W3C Nu: ${p}`,
      body && errors.length === 0,
      `error ${errors.length}, warning ${warnings.length}${errors.length ? ` - ${errors[0].message}` : ''}`,
    );
  }
  for (const c of clinics) {
    const url = `${WEB}/clinics/${c.slug}`;
    const r = await fetch('https://validator.schema.org/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ url }),
    });
    const raw = await r.text();
    const body = json(raw.replace(/^\)\]\}'\s*/, ''));
    await sleep(2000);
    if (!body || body.fetchError) {
      skip('VALIDATOR', 'SCHEMA', `Schema.org: ${c.id}`, `검증기 응답 없음 (HTTP ${r.status}, 레이트 리밋 가능)`);
      continue;
    }
    const triples = body?.tripleGroups ?? [];
    const types = triples.flatMap((g) => g.nodes?.map((n) => n.typeGroup) ?? []);
    const errs = body?.numObjectsWithErrors ?? body?.totalNumErrors ?? null;
    const warns = body?.numObjectsWithWarnings ?? body?.totalNumWarnings ?? null;
    external.push({ tool: 'Schema.org Validator', url, errors: errs, warnings: warns, types });
    check(
      'VALIDATOR',
      'SCHEMA',
      `Schema.org: ${c.id}`,
      body && !body.fetchError && (errs ?? 0) === 0,
      `types=${types.join(',') || '?'} errors=${errs} warnings=${warns}`,
    );
  }
}

// ---------------------------------------------------------------- 보고서
const passed = results.filter((r) => r.ok && !r.skipped).length;
const skipped = results.filter((r) => r.skipped).length;
const now = new Date().toISOString();
const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
let md = `# 자동 검증 결과\n\n- 실행 시각: ${now}\n- WEB: ${WEB}\n- API: ${API}\n- 결과: **${passed}/${results.length - skipped} 통과**${skipped ? ` (외부 검증기 응답 없음 ${skipped}건은 SKIP)` : ''}\n- 명령: \`WEB_URL=${WEB} API_URL=${API} node scripts/verify.mjs${EXTERNAL ? ' --external' : ''}\`\n\n`;
md += `| 구분 | ID | 항목 | 결과 | 비고 |\n|---|---|---|---|---|\n`;
for (const r of results)
  md += `| ${r.group} | ${r.id} | ${esc(r.name)} | ${r.skipped ? 'SKIP' : r.ok ? 'PASS' : '**FAIL**'} | ${esc(r.detail).slice(0, 220)} |\n`;
md += `\n## GEO 공통 질문: 기준 답과 근거 URL\n\n| ID | 질문 | 기준 답 | 페이지에서 찾은 근거 | 근거 URL |\n|---|---|---|---|---|\n`;
for (const g of geoRows)
  md += `| ${g.id} | ${esc(g.question)} | ${esc(g.expectedFact)} | ${g.found ? esc(g.evidence) : '**못 찾음**'} | ${g.url} |\n`;
if (external.length) {
  md += `\n## 외부 검증기\n\n| 도구 | URL | 오류 | 경고 | 비고 |\n|---|---|---|---|---|\n`;
  for (const e of external)
    md += `| ${e.tool} | ${e.url} | ${e.errors} | ${e.warnings} | ${esc((e.sample ?? e.types ?? []).join(', '))} |\n`;
}
if (OUT) {
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, md);
  console.log(`\n보고서: ${OUT}`);
}
console.log(`\n${passed}/${results.length - skipped} 통과${skipped ? `, SKIP ${skipped}` : ''}`);
process.exit(passed === results.length - skipped ? 0 : 1);
