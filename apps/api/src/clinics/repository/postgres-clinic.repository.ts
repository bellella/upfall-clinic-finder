import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { parseDataset, type ClinicDataset } from '@upfall/core';
import { ClinicRepository } from './clinic.repository.js';

/**
 * Neon 서버리스 드라이버(HTTP). 서버리스 함수는 요청마다 새로 뜰 수 있어 TCP 연결 풀이 쉽게 고갈되므로,
 * 연결을 유지하지 않는 HTTP 쿼리를 쓴다. 세 쿼리는 읽기 전용 트랜잭션 하나로 보내 같은 시점의 데이터를 읽는다.
 */
export class PostgresClinicRepository extends ClinicRepository {
  readonly kind = 'postgres' as const;
  private readonly sql: NeonQueryFunction<false, false>;

  constructor(databaseUrl: string) {
    super();
    this.sql = neon(databaseUrl);
  }

  async load(): Promise<ClinicDataset> {
    const sql = this.sql;
    const [meta, presets, clinics] = await sql.transaction(
      [
        sql`SELECT version, notice, timezone FROM dataset_meta WHERE id = 1`,
        sql`SELECT id, label, latitude, longitude FROM presets ORDER BY sort_order, id`,
        sql`
          SELECT c.id, c.slug, c.name, c.country, c.city, c.district, c.address_display,
                 c.latitude, c.longitude, c.specialty, c.parking, c.source,
                 to_char(c.updated_at, 'YYYY-MM-DD') AS updated_at,
                 to_char(c.weekday_opens, 'HH24:MI') AS weekday_opens,
                 to_char(c.weekday_closes, 'HH24:MI') AS weekday_closes,
                 to_char(c.saturday_opens, 'HH24:MI') AS saturday_opens,
                 to_char(c.saturday_closes, 'HH24:MI') AS saturday_closes,
                 to_char(c.sunday_opens, 'HH24:MI') AS sunday_opens,
                 to_char(c.sunday_closes, 'HH24:MI') AS sunday_closes,
                 COALESCE(
                   json_agg(json_build_object('question', f.question, 'answer', f.answer) ORDER BY f.position)
                     FILTER (WHERE f.clinic_id IS NOT NULL),
                   '[]'
                 ) AS faq
          FROM clinics c
          LEFT JOIN clinic_faqs f ON f.clinic_id = c.id
          GROUP BY c.id
          ORDER BY c.id`,
      ],
      { readOnly: true, isolationLevel: 'RepeatableRead' },
    );

    const m = meta[0];
    if (!m) throw new Error('dataset_meta가 비어 있습니다. npm run db:seed -w api 로 초기 데이터를 넣으세요.');
    const range = (opens: string | null, closes: string | null) => (opens && closes ? { opens, closes } : null);

    // 행 → 공통 데이터 형식. 형식 검사는 JSON 저장소와 같은 parseDataset이 한다.
    return parseDataset({
      version: m.version,
      notice: m.notice,
      timezone: m.timezone,
      presets: presets.map((p) => ({ id: p.id, label: p.label, latitude: p.latitude, longitude: p.longitude })),
      clinics: clinics.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        address: { country: c.country, city: c.city, district: c.district, display: c.address_display },
        latitude: c.latitude,
        longitude: c.longitude,
        specialty: c.specialty,
        openingHours: {
          weekdays: range(c.weekday_opens, c.weekday_closes),
          saturday: range(c.saturday_opens, c.saturday_closes),
          sunday: range(c.sunday_opens, c.sunday_closes),
        },
        parking: c.parking,
        source: c.source,
        updatedAt: c.updated_at,
        faq: c.faq,
      })),
    });
  }
}
