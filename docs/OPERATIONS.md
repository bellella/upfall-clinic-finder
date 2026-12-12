# 운영 문서: 배포, 로그, 롤백, 정보 변경

## 배포 구성

| 항목 | 웹 | API |
|---|---|---|
| Vercel 프로젝트 | `upfall-clinic-finder` | `upfall-clinic-finder-api` |
| 운영 주소 | https://upfall-democlinic.vercel.app (기본 도메인 `upfall-clinic-finder-eight.vercel.app`도 연결) | https://upfall-clinic-finder-api.vercel.app |
| Root Directory | `apps/web` | `apps/api` |
| Framework | Next.js (자동 감지) | Other (`apps/api/vercel.json`에서 `framework: null`) |
| Build Command | `npm run build` (prebuild: core 빌드) | `npm run build:vercel` (core → nest build → esbuild 번들 → `.vercel/output`) |
| 런타임 | Next 서버. 상세·목록·sitemap은 ISR(저장된 HTML 응답, 데이터가 바뀐 페이지만 재생성), robots.txt는 정적, `/api/revalidate`만 요청마다 실행 | Vercel Function, Node.js 24.x, 단일 함수 `index` (모든 경로 → Nest) |
| Node 버전 | 24.x (`engines`, 프로젝트 설정) | 24.x |
| 데이터 | — (API에서 받음) | Neon Postgres `upfall-clinic-db` (Free, Washington D.C. iad1, 함수와 같은 리전). Vercel Marketplace 연동 |
| HTTPS | Vercel 자동 인증서, HSTS(`max-age=63072000; includeSubDomains; preload`) | 같음 |

설정은 저장소 안에 있습니다. API는 `apps/api/vercel.json`과 `apps/api/scripts/build-vercel.mjs`, 웹은 Next.js 기본 설정과 `apps/web/next.config.ts`(noindex 헤더)입니다. Vercel 대시보드에서 직접 바꾼 값은 Root Directory, Node 버전, 환경변수뿐입니다.

## 환경변수

실제 값은 Vercel 프로젝트 Settings > Environment Variables(Production, Preview)에 있습니다. 비밀값은 `DATABASE_URL`(API)과 `REVALIDATE_SECRET`(웹) 두 개입니다. 둘 다 **Sensitive** 변수입니다. `DATABASE_URL`은 Neon 연동이 넣었고, Sensitive 변수는 대시보드·`vercel env pull`로도 값을 다시 볼 수 없습니다. 로컬에서 필요하면 Vercel Storage > upfall-clinic-db > Quickstart의 "Show secret"이나 Neon 콘솔에서 확인합니다. `.env`는 커밋하지 않습니다(`.gitignore` 처리).

| 프로젝트 | 변수 | 운영 값 | 설명 |
|---|---|---|---|
| 웹 | `NEXT_PUBLIC_SITE_URL` | `https://upfall-democlinic.vercel.app` | canonical, sitemap, JSON-LD `url`의 기준 주소. `NEXT_PUBLIC_` 변수는 빌드 시점에 고정되므로 **바꾸면 웹을 재배포해야 합니다** |
| 웹 | `NEXT_PUBLIC_API_BASE_URL` | `https://upfall-clinic-finder-api.vercel.app` | 브라우저가 호출할 검색 API |
| 웹 | `SITE_INDEXABLE` | `false` | `false`면 `<meta name="robots" content="noindex, follow">`와 `X-Robots-Tag` 적용 |
| 웹 | `REVALIDATE_SECRET` | (Sensitive) | `/api/revalidate` 호출 비밀값. 없으면 그 주소가 503을 돌려주고 페이지는 1시간 안전망으로만 갱신 |
| (로컬 스크립트) | `WEB_URL`, `REVALIDATE_SECRET` | 운영 웹 주소, 위와 같은 비밀값 | `db:change`·`db:seed`가 DB를 바꾼 뒤 웹 재생성을 요청할 때 씀 |
| API | `DATABASE_URL` | (Sensitive, Neon 연동이 주입) | Postgres 연결 문자열. 없으면 `clinics.json`으로 동작 |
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
- **데이터 변경에는 배포가 필요 없습니다.** API는 다음 요청부터 새 값을 씁니다. 웹은 저장된 HTML(ISR)을 내보내므로 `db:change`가 바뀐 페이지의 재생성을 요청합니다(아래 "정보 변경 절차"). 배포는 코드를 바꿨을 때만 합니다(API 코드 → API, 화면·문구 → 웹).
- **웹을 배포하면 저장된 HTML을 새로 만듭니다.** Vercel의 ISR 저장소는 배포마다 따로 있어서, 새 배포는 빌드할 때 상세 10개를 다시 만듭니다. 빌드 중에 API가 응답하지 않으면 상세는 첫 요청 때 만들어집니다.
- **스키마를 바꿨을 때:** `db/schema.sql`을 고치고 `DATABASE_URL=... npm run db:migrate -w api`를 **API 배포 전에** 실행합니다.

**Git 연동으로 배포하기** (저장소를 연결했을 때)

Vercel 각 프로젝트의 Settings > Git에서 이 GitHub 저장소를 연결하면 `main`에 push할 때마다 두 프로젝트가 함께 빌드됩니다. Root Directory 설정은 그대로 둡니다.

**배포한 뒤 확인**

```bash
npm run build:core
WEB_URL=https://upfall-democlinic.vercel.app API_URL=https://upfall-clinic-finder-api.vercel.app \
  node scripts/verify.mjs --out docs/verification/production.md
```

64개 항목이 모두 PASS인지 봅니다. `DATA SOURCE` 항목은 운영 API가 Postgres를 읽는지 확인합니다. 이 스크립트의 기대값은 시드(`clinics.json`) 상태 기준이라, DB를 일부러 고친 뒤에는 그 지점 항목이 FAIL로 나옵니다. `ISR` 항목은 상세가 저장된 HTML로 응답하는지(`x-vercel-cache: HIT`)와 재생성 주소가 비밀값 없는 요청을 거부하는지(401), `DATA VERSION` 항목은 메인 하단과 API `/health`의 `dataVersion`이 같은지 확인합니다.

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

**코드 롤백은 데이터를 되돌리지 않습니다.** 데이터는 DB에 있어서 배포를 되돌려도 그대로입니다.

| 데이터 상황 | 방법 |
|---|---|
| 잘못 고친 값 몇 개 | 바로잡는 SQL을 `db:change`로 실행합니다 (아래 "정보 변경 절차") |
| 과제 공통 데이터 상태로 되돌리기 | `npm run db:seed -w api -- --yes` (DB를 `clinics.json`과 똑같이 맞추고 웹 전체 재생성) |
| 특정 시점으로 되돌리기 | Neon 콘솔 > Branches > Restore (시점 복구, Free 플랜은 최근 기간만) → `npm run db:revalidate -w api -- --all` |

## 정보 변경 절차 (예: 지점 운영시간 변경)

데이터는 DB에 있으므로 **배포가 필요 없습니다.** 다만 웹은 저장된 HTML을 내보내므로, DB를 고친 뒤 바뀐 페이지를 다시 만들어야 합니다. `db:change`가 두 가지를 한 번에 합니다.

1. 바꿀 SQL을 파일로 씁니다.

```sql
-- change.sql: 역삼점(C02) 평일 10:00-19:00 → 09:00-18:00. FAQ 문장도 함께 고친다.
UPDATE clinics SET weekday_opens = '09:00', weekday_closes = '18:00', updated_at = CURRENT_DATE WHERE id = 'C02';
UPDATE clinic_faqs SET answer = '월요일부터 금요일까지 09:00-18:00입니다.' WHERE clinic_id = 'C02' AND position = 1;
```

2. 실행합니다. 환경변수 `DATABASE_URL`, `WEB_URL`, `REVALIDATE_SECRET`이 필요합니다.

```bash
npm run db:change -w api -- --file change.sql --clinic C02
# DB 변경 완료 (2개 문 + FAQ 개수 검사, 한 트랜잭션)
# 웹 재생성 요청 완료: clinic:c02, clinic-list
# 새 페이지 생성 확인: 3개 (/, /sitemap.xml, /clinics/c02)
```

명령이 하는 일은 다음과 같습니다.

1. `--clinic`의 지점 ID가 DB에 있는지 먼저 확인합니다. 없으면 SQL을 실행하지 않습니다.
2. SQL 파일의 문장을 한 트랜잭션으로 실행합니다. 하나라도 실패하면 전부 취소됩니다.
   같은 트랜잭션 마지막에 **FAQ 개수 검사**를 실행합니다. FAQ가 3개가 아닌 지점이 생기면 `FAQ는 지점마다 3개여야 합니다. 변경을 취소했습니다: C02(2개)`처럼 알리고 변경 전체를 취소합니다. API는 읽을 때 FAQ 3개를 검사하므로, 이 상태가 저장되면 모든 API 응답이 500이 되기 때문입니다.
3. 웹 `/api/revalidate`에 그 지점의 재생성을 요청합니다. 그 지점 상세, 메인 목록, sitemap만 다시 만들고 다른 지점 상세는 그대로 둡니다.
4. 1.5초 기다린 뒤 바뀐 페이지를 직접 열어 새로 만들게 하고, 실패하면 오류로 알립니다.

**언제 `--all`을 쓰나:** 지점 추가·삭제, 지점 이름·위치 변경에는 `--clinic` 대신 `--all`을 씁니다. 상세의 "가까운 지점" 목록에 다른 지점의 이름과 거리가 들어가서 모든 상세를 다시 만들어야 합니다.

**SQL 편집기에서 직접 고쳤을 때:** Vercel Storage > upfall-clinic-db > Query나 Neon SQL Editor로 고치면 재생성 요청과 FAQ 개수 검사가 빠집니다. API는 바로 바뀌지만 웹은 최대 1시간 늦게 바뀝니다. 고친 뒤 `npm run db:revalidate -w api -- --clinic C02`를 실행합니다.

| 바꿀 정보 | 테이블·열 | 재생성 범위 |
|---|---|---|
| 운영시간 | `clinics.weekday_*`, `saturday_*`, `sunday_*` (휴무면 opens·closes 둘 다 NULL) + `clinic_faqs` 1·2번 답변 | `--clinic` |
| 주차 | `clinics.parking` + `clinic_faqs` 3번 답변 (`주차가 가능합니다.` / `전용 주차 공간이 없습니다.`) | `--clinic` |
| 주소 표기 | `clinics.address_display`, `city`, `district` | `--clinic` |
| 진료과 | `clinics.specialty` (검색 선택지는 DB 값에서 자동으로 만들어짐) | `--clinic` |
| 이름, 좌표 | `clinics.name`, `latitude`, `longitude` | `--all` |
| 새 지점 | `clinics` INSERT + `clinic_faqs` 3행 INSERT | `--all` |
| 기준 위치 | `presets` | `--all` |

확인 방법은 다음과 같습니다.

1. `curl https://upfall-clinic-finder-api.vercel.app/v1/clinics/C02`로 API 값을 확인합니다.
2. https://upfall-democlinic.vercel.app/clinics/c02 의 "페이지 소스 보기"에서 HTML과 JSON-LD에 새 값이 있는지 확인합니다.
3. `curl -sI https://upfall-democlinic.vercel.app/clinics/c02`의 `x-vercel-cache` 값을 확인합니다. 재생성 직후 첫 요청은 `REVALIDATED`나 `STALE`, 이후는 `HIT`입니다.

**주의할 점**
- FAQ는 별도 문장이라 운영시간·주차를 바꿀 때 함께 고쳐야 합니다. 저장소 테스트(`data-consistency.test.ts`)는 `clinics.json`만 검사하므로, DB를 직접 고칠 때는 이 규칙을 사람이 지켜야 합니다.
- DB에 형식이 틀린 값(예: 시간 `9시`)은 CHECK 제약과 `time` 타입이 거부합니다. 통과하더라도 API가 `parseDataset` 검사에서 막아 500을 돌려주고, 잘못된 값이 화면에 나가지 않습니다.
- 운영 중 고친 값을 저장소에도 남기고 싶다면 `clinics.json`도 같이 고쳐 커밋합니다. `db:seed`를 실행하면 DB가 `clinics.json` 상태로 덮어써지므로 주의합니다.
- 재생성 요청은 저장된 페이지를 즉시 만료시킵니다. 그 직후 API·DB가 응답하지 않으면 그 페이지는 저장본 대신 오류 화면을 보여 줍니다(로컬에서 API를 끄고 확인함). `db:change`는 방금 DB에 쓴 직후라 이 경우가 드물고, 생기면 4단계에서 바로 알립니다.

**운영 실측 (2026-12-12):** 위 명령으로 역삼점 평일 시간을 바꿨습니다. 배포 없이 재생성 요청 후 0.5초에는 예전 페이지(`HIT`, 10:00-19:00)가 한 번 나갔고, 2.1초에 새 페이지(`REVALIDATED`, 09:00-18:00)로 바뀌었습니다. 이때 다른 지점(c01, c03) 상세는 `HIT` 그대로였습니다. 확인 후 `db:seed --yes`로 되돌렸고, 전체 재생성까지 확인했습니다.

## 운영 전환 (noindex 해제)

데모는 가상기관이므로 색인되면 안 됩니다. 실제 서비스로 전환할 때는 아래 순서를 따릅니다.

1. DB의 모든 정보(이름, 주소, 좌표, 운영시간, 진료과, 주차, FAQ)를 검증된 실정보로 교체하고, 출처와 기준일을 실제 값으로 바꿉니다. 운영 DB에서는 `db:seed`를 쓰지 않습니다.
2. 상단의 가상기관 고지(`DEMO_NOTICE`)와 이름의 "(가상)" 표기를 제거합니다.
3. 실제 도메인을 연결하고 `NEXT_PUBLIC_SITE_URL`을 바꿉니다. `CORS_ORIGINS`에도 새 도메인을 넣습니다.
4. 웹 프로젝트의 `SITE_INDEXABLE=true`로 바꾸고 재배포합니다. meta robots와 `X-Robots-Tag`가 함께 풀립니다.
5. robots.txt는 지금도 크롤링을 허용합니다. 크롤링을 막으면 검색엔진이 noindex 지시를 읽지 못해서 일부러 열어 두었습니다. sitemap은 그대로 씁니다.
6. Google Search Console에 sitemap을 제출하고 Schema.org Validator·리치 결과 테스트로 다시 확인합니다.
