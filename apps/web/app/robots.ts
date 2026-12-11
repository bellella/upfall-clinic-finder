import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/site';

/**
 * 크롤링은 허용한다. 막으면 검색엔진이 페이지의 noindex 지시를 읽지 못한다.
 * 색인 제외는 페이지의 <meta name="robots" content="noindex">와 X-Robots-Tag 헤더가 담당한다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
