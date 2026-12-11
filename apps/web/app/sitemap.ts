import type { MetadataRoute } from 'next';
import { getClinics } from '@/lib/api';
import { absoluteUrl, siteUrl } from '@/lib/site';

/** 요청 시점에 API의 지점 목록으로 만든다. 지점이 추가되면 웹 재배포 없이 반영된다. */
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { results } = await getClinics();
  const latest = results
    .map((c) => c.updatedAt)
    .sort()
    .at(-1);
  return [
    // 메인 canonical(끝 슬래시 없음)과 같은 표기를 쓴다
    { url: siteUrl, lastModified: latest },
    ...results.map((c) => ({ url: absoluteUrl(c.detailPath), lastModified: c.updatedAt })),
  ];
}
