import type { NextConfig } from 'next';
import { isIndexable } from './lib/site';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    // 가상기관 데모는 noindex 유지. 운영 전환 시 SITE_INDEXABLE=true로 바꾸면 헤더·메타가 함께 풀린다.
    if (isIndexable) return [];
    return [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, follow' }] }];
  },
};

export default nextConfig;
