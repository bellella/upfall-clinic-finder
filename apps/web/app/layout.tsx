import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { dataset, dataVersion } from '@upfall/core';
import { DEMO_NOTICE, isIndexable, SITE_NAME, siteUrl } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${SITE_NAME} 지점 찾기 (과제용 가상)`,
    template: `%s | ${SITE_NAME} (가상)`,
  },
  description: '업폴 데모클리닉(가상) 10개 지점을 현재 위치나 기준 위치에서 반경·진료과·토요일 운영 조건으로 찾습니다.',
  robots: isIndexable ? { index: true, follow: true } : { index: false, follow: true },
  openGraph: { siteName: SITE_NAME, locale: 'ko_KR', type: 'website' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <a className="skip-link" href="#main">
          본문으로 건너뛰기
        </a>
        <p className="notice" role="note">
          {DEMO_NOTICE}
        </p>
        <header className="site-header">
          <div className="container">
            <Link href="/" className="wordmark">
              {SITE_NAME}
            </Link>
          </div>
        </header>
        <main id="main" className="container">
          {children}
        </main>
        <footer className="site-footer">
          <div className="container">
            <p>
              데이터: {dataset.clinics[0]?.source} · 기준일 {dataset.clinics[0]?.updatedAt} · 버전 {dataVersion}
            </p>
            <p>{dataset.notice}</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
