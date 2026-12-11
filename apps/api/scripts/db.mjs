// DB 관리 스크립트. DATABASE_URL이 필요하다(값은 출력하지 않음).
//   node scripts/db.mjs migrate            스키마 적용 (db/schema.sql, 여러 번 실행해도 안전)
//   node scripts/db.mjs seed --yes         DB 내용을 clinics.json과 똑같이 맞춤 (JSON에 없는 지점·기준 위치는 삭제)
//   node scripts/db.mjs status             행 수와 데이터 버전 출력
import { neon } from '@neondatabase/serverless';
import { readFile } from 'node:fs/promises';
import { computeDataVersion, dataset } from '@upfall/core';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL이 없습니다. .env 또는 `vercel env pull`로 설정하세요.');
  process.exit(1);
}
const sql = neon(url);
const [cmd, flag] = process.argv.slice(2);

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
} else if (cmd === 'status') {
  const [c] =
    await sql`SELECT (SELECT count(*) FROM clinics)::int AS clinics, (SELECT count(*) FROM clinic_faqs)::int AS faqs, (SELECT count(*) FROM presets)::int AS presets`;
  console.log(c);
} else {
  console.error('사용법: node scripts/db.mjs <migrate|seed --yes|status>');
  process.exit(1);
}
