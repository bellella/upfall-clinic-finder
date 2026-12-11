# 운영 문서: 배포, 로그, 롤백, 정보 변경

## 배포 구성

| 항목 | 웹 | API |
|---|---|---|
| Vercel 프로젝트 | `upfall-clinic-finder` | `upfall-clinic-finder-api` |
| 운영 주소 | https://upfall-democlinic.vercel.app (기본 도메인 `upfall-clinic-finder-eight.vercel.app`도 연결) | https://upfall-clinic-finder-api.vercel.app |
| Root Directory | `apps/web` | `apps/api` |
| Framework | Next.js (자동 감지) | Other (`apps/api/vercel.json`에서 `framework: null`) |
| Build Command | `npm run build` (prebuild: core 빌드) | `npm run build:vercel` (core → nest build → esbuild 번들 → `.vercel/output`) |
| 런타임 | Next 서버(SSR, 요청마다 API 조회). robots.txt만 정적 | Vercel Function, Node.js 24.x, 단일 함수 `index` (모든 경로 → Nest) |
| Node 버전 | 24.x (`engines`, 프로젝트 설정) | 24.x |
| HTTPS | Vercel 자동 인증서, HSTS(`max-age=63072000; includeSubDomains; preload`) | 같음 |

설정은 저장소 안에 있습니다. API는 `apps/api/vercel.json`과 `apps/api/scripts/build-vercel.mjs`, 웹은 Next.js 기본 설정과 `apps/web/next.config.ts`(noindex 헤더)입니다. Vercel 대시보드에서 직접 바꾼 값은 Root Directory, Node 버전, 환경변수뿐입니다.

## 환경변수

실제 값은 Vercel 프로젝트 Settings > Environment Variables(Production, Preview)에 있습니다. 이 서비스에는 API 키·토큰 같은 비밀값이 없습니다. 비밀값이 생기면 Vercel의 Sensitive 변수로 넣고, `.env`는 커밋하지 않습니다(`.gitignore` 처리).

| 프로젝트 | 변수 | 운영 값 | 설명 |
|---|---|---|---|
| 웹 | `NEXT_PUBLIC_SITE_URL` | `https://upfall-democlinic.vercel.app` | canonical, sitemap, JSON-LD `url`의 기준 주소. `NEXT_PUBLIC_` 변수는 빌드 시점에 고정되므로 **바꾸면 웹을 재배포해야 합니다** |
| 웹 | `NEXT_PUBLIC_API_BASE_URL` | `https://upfall-clinic-finder-api.vercel.app` | 브라우저가 호출할 검색 API |
| 웹 | `SITE_INDEXABLE` | `false` | `false`면 `<meta name="robots" content="noindex, follow">`와 `X-Robots-Tag` 적용 |
| API | `CORS_ORIGINS` | `https://upfall-democlinic.vercel.app,https://upfall-clinic-finder-eight.vercel.app` | 검색 API를 호출할 수 있는 웹 출처(쉼표 구분) |

## 재배포

**CLI로 배포하기** (현재 쓰는 방식, 저장소 루트에서 실행)

```bash
vercel login
# API
VERCEL_ORG_ID=<team id> VERCEL_PROJECT_ID=<api project id> vercel deploy --prod
# 웹
VERCEL_ORG_ID=<team id> VERCEL_PROJECT_ID=<web project id> vercel deploy --prod
```

- ID는 Vercel 대시보드 Settings > General에서 확인합니다. 루트에서 `vercel link`로 연결하면 생략할 수 있습니다.
- 두 프로젝트 모두 Root Directory가 설정되어 있어서, 루트에서 실행하면 저장소 전체가 올라가고 각 프로젝트의 하위 폴더 기준으로 빌드됩니다.
- **데이터만 바꿨을 때는 API만 배포합니다.** 웹은 요청마다 API에서 데이터를 받으므로(SSR) 다시 배포할 필요가 없습니다. 웹 코드(화면·문구)를 바꿨을 때만 웹을 배포합니다.

**Git 연동으로 배포하기** (저장소를 연결했을 때)

Vercel 각 프로젝트의 Settings > Git에서 이 GitHub 저장소를 연결하면 `main`에 push할 때마다 두 프로젝트가 함께 빌드됩니다. Root Directory 설정은 그대로 둡니다.

**배포한 뒤 확인**

```bash
npm run build:core
WEB_URL=https://upfall-democlinic.vercel.app API_URL=https://upfall-clinic-finder-api.vercel.app \
  node scripts/verify.mjs --out docs/verification/production.md
```

62개 항목이 모두 PASS인지 봅니다. `SSR` 항목은 상세가 요청 시점에 렌더링되는지(`Cache-Control: no-store`), `DATA VERSION` 항목은 웹 푸터와 API `/health`의 `dataVersion`이 같은지 확인합니다.

## 로그 확인

**API 요청 로그:** 요청마다 한 줄 JSON을 남깁니다.

```
[HTTP] {"method":"GET","path":"/v1/clinics/search?preset=gangnam&radiusKm=-1","status":400,"ms":2}
```

예상하지 못한 오류는 `[Exception]` 로그에 스택과 함께 남고, 응답에는 일반 문구만 나갑니다.

| 방법 | 명령 / 위치 |
|---|---|
| 대시보드 | Vercel > 프로젝트 > Logs (status, path로 필터) |
| CLI 런타임 로그 | `vercel logs -p upfall-clinic-finder-api --since 1h` |
| CLI 요청 기록 (CDN) | `vercel logs requests -p upfall-clinic-finder-api --since 1h` |
| 특정 배포의 빌드 로그 | `vercel inspect <deployment-url> --logs` |

**오류를 추적하는 순서**

1. 사용자 화면에 "검색 서버가 정상 응답하지 않았습니다 (HTTP 500)"이 보입니다.
2. `vercel logs requests`에서 500 요청과 request id를 찾습니다.
3. 같은 시간대의 `vercel logs`에서 `[Exception]` 스택을 확인합니다.

## 롤백

| 상황 | 방법 |
|---|---|
| 방금 배포한 버전에 문제가 있음 | Vercel 대시보드 > Deployments > 직전 정상 배포 > **Instant Rollback** (다시 빌드하지 않고 도메인만 되돌림, 수 초) |
| CLI | `vercel rollback <이전 deployment-url>` 또는 `vercel promote <deployment-url>` |
| 코드를 되돌려야 함 | `git revert <커밋>` → 재배포. 롤백은 임시 조치이고, 원인 커밋을 되돌린 뒤 다시 배포해 기록을 맞춥니다 |

데이터 변경을 롤백할 때는 **API 배포만** 되돌리면 됩니다. 웹은 다음 요청부터 되돌린 데이터를 보여 줍니다. API 응답 형태를 바꾼 배포라면 웹도 같은 시점의 배포로 함께 되돌립니다.

## 정보 변경 절차 (예: 지점 운영시간 변경)

1. `packages/core/src/data/clinics.json`에서 해당 지점의 값을 고칩니다.
   - 운영시간을 바꾸면 같은 지점의 FAQ 답변 문장도 함께 고칩니다. FAQ는 별도 문장이라 자동으로 바뀌지 않습니다.
   - `updatedAt`을 변경일로 바꿉니다.
2. `npm test`를 실행합니다.
   - 형식 오류(시간 `HH:MM`, 좌표 범위, FAQ 3개)는 데이터 스키마 검사에서 실패합니다.
   - 운영시간·주차와 FAQ 문장이 어긋나면 `data-consistency.test.ts`가 실패합니다.
   - 좌표나 진료과를 바꿔 공통 검색 사례 S1~S4의 기대값이 달라지면 해당 사례가 실패합니다. 과제 공통 사례이므로 기대값을 임의로 고치지 않습니다.
3. 로컬에서 확인합니다: API를 다시 빌드해 띄우면(`npm run build -w api && node apps/api/dist/main.js`) 이미 떠 있는 웹을 다시 빌드하지 않아도 상세 페이지, JSON-LD, sitemap `lastmod`에 새 값이 나옵니다.
4. **API만** 재배포하고 검증 스크립트를 실행합니다.

한 파일을 고치고 API만 배포하면 화면, 검색 결과, JSON-LD, sitemap이 함께 바뀌는 구조입니다. 실제로 로컬에서 역삼점 평일 시간을 10:00-19:00 → 09:00-18:00으로 바꾸고 API만 다시 띄웠을 때, 웹을 다시 빌드하지 않고도 상세 HTML·JSON-LD·데이터 버전이 바뀌는 것을 확인했습니다(확인 후 원래 값으로 되돌림). 운영시간 표기(`09:00-18:00`)와 주차 문구는 `packages/core/src/format.ts` 한곳에서 정합니다.

## 운영 전환 (noindex 해제)

데모는 가상기관이므로 색인되면 안 됩니다. 실제 서비스로 전환할 때는 아래 순서를 따릅니다.

1. `clinics.json`의 모든 정보(이름, 주소, 좌표, 운영시간, 진료과, 주차, FAQ)를 검증된 실정보로 교체하고, 출처와 기준일을 실제 값으로 바꿉니다.
2. 상단의 가상기관 고지(`DEMO_NOTICE`)와 이름의 "(가상)" 표기를 제거합니다.
3. 실제 도메인을 연결하고 `NEXT_PUBLIC_SITE_URL`을 바꿉니다. `CORS_ORIGINS`에도 새 도메인을 넣습니다.
4. 웹 프로젝트의 `SITE_INDEXABLE=true`로 바꾸고 재배포합니다. meta robots와 `X-Robots-Tag`가 함께 풀립니다.
5. robots.txt는 지금도 크롤링을 허용합니다. 크롤링을 막으면 검색엔진이 noindex 지시를 읽지 못해서 일부러 열어 두었습니다. sitemap은 그대로 씁니다.
6. Google Search Console에 sitemap을 제출하고 Schema.org Validator·리치 결과 테스트로 다시 확인합니다.
