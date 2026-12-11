/** 배포 환경별 값. 모두 빌드 시점에 읽힌다(.env.example 참고). */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
export const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
/** 기본 false(noindex). 실정보로 교체·검증한 뒤에만 true로 바꾼다. */
export const isIndexable = process.env.SITE_INDEXABLE === 'true';

export const SITE_NAME = '업폴 데모클리닉';
export const DEMO_NOTICE =
  '과제용 가상 의료기관입니다. 이름·주소·운영시간은 실제 정보가 아니며 진료·예약을 받지 않습니다.';

export const absoluteUrl = (path: string) => `${siteUrl}${path.startsWith('/') ? path : `/${path}`}`;
