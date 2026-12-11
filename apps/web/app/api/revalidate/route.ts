import { timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { TAGS } from '@/lib/api';

/**
 * 데이터를 바꾼 뒤 저장된 페이지를 다시 만들게 한다. 비밀값(REVALIDATE_SECRET)이 있어야 호출할 수 있다.
 *
 *   지점 몇 곳의 정보만 바뀜 (운영시간, 주차, FAQ 등)
 *     POST /api/revalidate  {"clinics": ["yeoksam"]}
 *     → 그 지점 상세 + 목록·sitemap만 다시 만든다. 다른 지점 상세는 그대로다.
 *
 *   지점 추가·삭제, 이름·위치 변경, 시드로 전체 덮어쓰기
 *     POST /api/revalidate  {"all": true}
 *     → 모든 페이지를 다시 만든다("가까운 지점"에 다른 지점 이름·거리가 들어가기 때문).
 *
 * 보통 직접 부르지 않고 `npm run db:change -w api`가 DB 변경 직후 자동으로 부른다.
 */
export const dynamic = 'force-dynamic';

function authorized(header: string | null, secret: string) {
  const given = Buffer.from(header ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const SLUG = /^[a-z0-9-]{1,40}$/;

export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    return Response.json(
      { error: 'REVALIDATE_DISABLED', message: 'REVALIDATE_SECRET이 설정되지 않았습니다.' },
      { status: 503 },
    );
  }
  if (!authorized(req.headers.get('authorization'), secret)) {
    return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { clinics?: unknown; all?: unknown } | null;
  const all = body?.all === true;
  const clinics = Array.isArray(body?.clinics) ? body.clinics.map(String).map((s) => s.toLowerCase()) : [];
  if (!all && (clinics.length === 0 || !clinics.every((s) => SLUG.test(s)))) {
    return Response.json(
      { error: 'INVALID_BODY', message: '{"clinics": ["<slug>", ...]} 또는 {"all": true}를 보내세요.' },
      { status: 400 },
    );
  }

  // expire: 0 → 즉시 만료. 다음 요청은 옛 페이지가 아니라 새로 만든 페이지를 받는다.
  const tags = all ? [TAGS.all] : [...clinics.map(TAGS.clinic), TAGS.list];
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: tags, at: new Date().toISOString() });
}
