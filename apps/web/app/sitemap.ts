import type { MetadataRoute } from 'next';
import { clinics } from '@upfall/core';
import { absoluteUrl, siteUrl } from '@/lib/site';

/** 메인(목록) 1개 + 지점 상세 10개 */
export default function sitemap(): MetadataRoute.Sitemap {
  const latest = clinics
    .map((c) => c.updatedAt)
    .sort()
    .at(-1);
  return [
    // 메인 canonical(끝 슬래시 없음)과 같은 표기를 쓴다
    { url: siteUrl, lastModified: latest },
    ...clinics.map((c) => ({
      url: absoluteUrl(`/clinics/${c.slug}`),
      lastModified: c.updatedAt,
    })),
  ];
}
