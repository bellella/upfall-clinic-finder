// DB 관리 스크립트. DATABASE_URL이 필요하다(값은 출력하지 않음).
//   node scripts/db.mjs migrate                          스키마 적용 (db/schema.sql, 여러 번 실행해도 안전)
//   node scripts/db.mjs seed --yes                       DB를 clinics.json과 똑같이 맞춤 → 웹 전체 재생성
//   node scripts/db.mjs change --file <sql> --clinic C02 SQL을 트랜잭션으로 실행 → 그 지점 페이지만 재생성
//   node scripts/db.mjs change --file <sql> --all        SQL 실행 → 웹 전체 재생성 (지점 추가·삭제, 이름·위치 변경)
//   node scripts/db.mjs revalidate --clinic C02 | --all  DB는 그대로 두고 웹 재생성만
//   node scripts/db.mjs status                           행 수 출력
//
// 웹 재생성에는 WEB_URL(예: https://upfall-democlinic.vercel.app)과 REVALIDATE_SECRET이 필요하다.
// 둘 중 하나라도 없으면 재생성을 건너뛰고, 웹은 1시간 안전망이 지난 뒤에 바뀐다고 알려 준다.
import { neon } from '@neondatabase/serverless';
import { readFile } from 'node:fs/promises';
import { computeDataVersion, dataset } from '@upfall/core';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL이 없습니다. .env 또는 `vercel env pull`로 설정하세요.');
  process.exit(1);
}
const sql = neon(url);
const [cmd, ...rest] = process.argv.slice(2);
const flag = rest[0];
const optionValues = (name) => rest.flatMap((v, i) => (rest[i - 1] === name ? [v] : []));

/** 지점 ID(C02) 또는 slug(yeoksam)를 slug로 바꾼다. 웹 페이지 주소와 캐시 태그가 slug 기준이다. */
async function toSlugs(ids) {
  if (ids.length === 0) return [];
  const rows =
    await sql`SELECT id, slug FROM clinics WHERE id = ANY(${ids.map((v) => v.toUpperCase())}) OR slug = ANY(${ids.map((v) => v.toLowerCase())})`;
  const found = new Set(rows.flatMap((r) => [r.id, r.slug]));
  const missing = ids.filter((v) => !found.has(v.toUpperCase()) && !found.has(v.toLowerCase()));
  if (missing.length) throw new Error(`DB에 없는 지점: ${missing.join(', ')}`);
  return rows.map((r) => r.slug);
}

/** 웹(Next.js ISR)에 저장된 페이지를 다시 만들게 한다. */
async function revalidateWeb(body) {
  const web = process.env.WEB_URL?.replace(/\/+$/, '');
  const secret = process.env.REVALIDATE_SECRET;
  if (!web || !secret) {
    console.warn('WEB_URL 또는 REVALIDATE_SECRET이 없어 웹 재생성을 건너뜁니다. 웹은 최대 1시간 뒤에 바뀝니다.');
    return;
  }
  const res = await fetch(`${web}/api/revalidate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`웹 재생성 실패: HTTP ${res.status} ${text}`);
  console.log(`웹 재생성 요청 완료: ${JSON.parse(text).revalidated.join(', ')}`);
  await warmUp(web, body);
}

/**
 * 재생성 요청은 저장된 페이지를 즉시 만료시킨다. 이때 API·DB가 응답하지 않으면 방문자는 오류 페이지를 받는다.
 * 그래서 방문자보다 먼저 바뀐 페이지를 열어 새로 만들게 하고, 실패하면 바로 알린다.
 */
async function warmUp(web, body) {
  // Vercel이 모든 지역의 캐시를 비우는 데 시간이 조금 걸린다(실측: 요청 후 0.5초에는 예전 페이지, 2초 안에 새 페이지).
  await new Promise((r) => setTimeout(r, 1500));
  let paths = ['/', '/sitemap.xml'];
  if (body.all) {
    const xml = await (await fetch(`${web}/sitemap.xml`)).text();
    paths.push(
      ...[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname).filter((p) => p !== '/'),
    );
  } else {
    paths.push(...body.clinics.map((slug) => `/clinics/${slug}`));
  }
  paths = [...new Set(paths)];
  const failed = [];
  for (let i = 0; i < paths.length; i += 5) {
    await Promise.all(
      paths.slice(i, i + 5).map(async (p) => {
        const res = await fetch(`${web}${p}`).catch(() => null);
        if (!res || res.status !== 200) failed.push(`${p} → ${res ? res.status : '연결 실패'}`);
      }),
    );
  }
  if (failed.length) {
    throw new Error(
      `새 페이지 생성 실패 ${failed.length}건: ${failed.join(', ')}. API(/health)와 DB 상태를 확인한 뒤 db:revalidate를 다시 실행하세요.`,
    );
  }
  console.log(`새 페이지 생성 확인: ${paths.length}개 (${paths.join(', ')})`);
}

async function revalidateTarget() {
  if (rest.includes('--all')) return { all: true };
  const clinics = await toSlugs(optionValues('--clinic'));
  if (clinics.length === 0) throw new Error('--clinic <지점 ID> 또는 --all 이 필요합니다.');
  return { clinics };
}

/**
 * 변경 SQL과 같은 트랜잭션 마지막에 실행하는 검사.
 * FAQ가 3개가 아닌 지점이 생기면 예외를 던져 변경 전체를 되돌린다.
 * (API는 읽을 때 FAQ 3개를 검사하므로, 이 상태가 저장되면 모든 API 응답이 500이 된다)
 * 본문에 ';'가 있어 splitStatements를 거치지 않고 따로 붙인다.
 */
const FAQ_COUNT_GUARD = `
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(c.id || '(' || coalesce(f.n, 0) || '개)', ', ' ORDER BY c.id) INTO bad
  FROM clinics c
  LEFT JOIN (SELECT clinic_id, count(*) AS n FROM clinic_faqs GROUP BY clinic_id) f ON f.clinic_id = c.id
  WHERE coalesce(f.n, 0) <> 3;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'FAQ는 지점마다 3개여야 합니다. 변경을 취소했습니다: %', bad;
  END IF;
END $$`;

function splitStatements(text) {
  return text
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

if (cmd === 'migrate') {
  const ddl = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  const statements = splitStatements(ddl);
  await sql.transaction(statements.map((s) => sql.query(s)));
  console.log(`스키마 적용 완료 (${statements.length}개 문)`);
} else if (cmd === 'seed') {
  if (flag !== '--yes') {
    console.error(
      'seed는 DB를 clinics.json 상태로 덮어씁니다. 운영 중 직접 고친 값도 사라집니다. 계속하려면 --yes를 붙이세요.',
    );
    process.exit(1);
  }
  const ids = dataset.clinics.map((c) => c.id);
  const presetIds = dataset.presets.map((p) => p.id);
  const q = [];
  q.push(sql`INSERT INTO dataset_meta (id, version, notice, timezone) VALUES (1, ${dataset.version}, ${dataset.notice}, ${dataset.timezone})
             ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version, notice = EXCLUDED.notice, timezone = EXCLUDED.timezone`);
  q.push(sql`DELETE FROM presets WHERE NOT (id = ANY(${presetIds}))`);
  dataset.presets.forEach((p, i) =>
    q.push(sql`INSERT INTO presets (id, label, latitude, longitude, sort_order) VALUES (${p.id}, ${p.label}, ${p.latitude}, ${p.longitude}, ${i})
               ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, sort_order = EXCLUDED.sort_order`),
  );
  q.push(sql`DELETE FROM clinics WHERE NOT (id = ANY(${ids}))`);
  for (const c of dataset.clinics) {
    const h = c.openingHours;
    q.push(sql`
      INSERT INTO clinics (id, slug, name, country, city, district, address_display, latitude, longitude, specialty,
                           weekday_opens, weekday_closes, saturday_opens, saturday_closes, sunday_opens, sunday_closes,
                           parking, source, updated_at)
      VALUES (${c.id}, ${c.slug}, ${c.name}, ${c.address.country}, ${c.address.city}, ${c.address.district}, ${c.address.display},
              ${c.latitude}, ${c.longitude}, ${c.specialty},
              ${h.weekdays?.opens ?? null}, ${h.weekdays?.closes ?? null}, ${h.saturday?.opens ?? null}, ${h.saturday?.closes ?? null},
              ${h.sunday?.opens ?? null}, ${h.sunday?.closes ?? null}, ${c.parking}, ${c.source}, ${c.updatedAt})
      ON CONFLICT (id) DO UPDATE SET slug = EXCLUDED.slug, name = EXCLUDED.name, country = EXCLUDED.country, city = EXCLUDED.city,
        district = EXCLUDED.district, address_display = EXCLUDED.address_display, latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude, specialty = EXCLUDED.specialty, weekday_opens = EXCLUDED.weekday_opens,
        weekday_closes = EXCLUDED.weekday_closes, saturday_opens = EXCLUDED.saturday_opens, saturday_closes = EXCLUDED.saturday_closes,
        sunday_opens = EXCLUDED.sunday_opens, sunday_closes = EXCLUDED.sunday_closes, parking = EXCLUDED.parking,
        source = EXCLUDED.source, updated_at = EXCLUDED.updated_at`);
    q.push(sql`DELETE FROM clinic_faqs WHERE clinic_id = ${c.id}`);
    c.faq.forEach((f, i) =>
      q.push(
        sql`INSERT INTO clinic_faqs (clinic_id, position, question, answer) VALUES (${c.id}, ${i + 1}, ${f.question}, ${f.answer})`,
      ),
    );
  }
  await sql.transaction(q);
  console.log(
    `시드 완료: 지점 ${ids.length}곳, 기준 위치 ${presetIds.length}곳 (clinics.json 버전 ${computeDataVersion(dataset)})`,
  );
  await revalidateWeb({ all: true });
} else if (cmd === 'change') {
  const file = optionValues('--file')[0];
  if (!file) throw new Error('--file <SQL 파일>이 필요합니다.');
  const target = await revalidateTarget(); // SQL 실행 전에 지점 ID부터 확인한다
  const statements = splitStatements(await readFile(file, 'utf8')).filter((s) => !/^(BEGIN|COMMIT)$/i.test(s));
  // 변경 SQL 뒤에 FAQ 개수 검사를 붙여 한 트랜잭션으로 실행한다. 검사에 실패하면 변경 전체가 취소된다.
  await sql.transaction([...statements.map((s) => sql.query(s)), sql.query(FAQ_COUNT_GUARD)]);
  console.log(`DB 변경 완료 (${statements.length}개 문 + FAQ 개수 검사, 한 트랜잭션)`);
  await revalidateWeb(target);
} else if (cmd === 'revalidate') {
  await revalidateWeb(await revalidateTarget());
} else if (cmd === 'status') {
  const [c] =
    await sql`SELECT (SELECT count(*) FROM clinics)::int AS clinics, (SELECT count(*) FROM clinic_faqs)::int AS faqs, (SELECT count(*) FROM presets)::int AS presets`;
  console.log(c);
} else {
  console.error(
    '사용법: node scripts/db.mjs <migrate | seed --yes | change --file <sql> (--clinic <ID> | --all) | revalidate (--clinic <ID> | --all) | status>',
  );
  process.exit(1);
}
