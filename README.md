# 업폴 데모클리닉 지점 찾기 (과제용 가상 의료기관)

가상 의료기관 10개 지점을 현재 위치나 기준 위치(강남·서울역·홍대)에서 반경·진료과·토요일 운영 조건으로 찾는 사이트입니다. 지점마다 고정 URL 상세 페이지가 있습니다. 운영 데이터는 **Postgres(Neon)** 에 있고, Nest API만 DB를 읽습니다. 웹은 API 데이터로 만든 HTML을 저장해 두고, 지점 정보가 바뀌면 그 지점 페이지만 다시 만듭니다(**ISR**). 그래서 사용자 화면, 검색 결과, 검색엔진·AI가 읽는 HTML과 JSON-LD가 모두 같은 DB에서 나오고, **DB를 고치면 배포 없이 2초 안팎에 반영됩니다.**

| 구분 | 주소 |
|---|---|
| 웹 | https://upfall-democlinic.vercel.app |
| 검색 API | https://upfall-clinic-finder-api.vercel.app |
| API 상태 확인 | https://upfall-clinic-finder-api.vercel.app/health (`dataSource: postgres`, 데이터 버전) |

> 모든 기관·주소·운영시간은 가상 데이터입니다. 데모는 의도적으로 `noindex` 상태입니다. 운영으로 전환하는 방법은 [docs/OPERATIONS.md](docs/OPERATIONS.md#운영-전환-noindex-해제)에 있습니다.

## 문서

| 문서 | 내용 |
|---|---|
| [docs/VERIFICATION.md](docs/VERIFICATION.md) | 검증 결과 요약: 자동 테스트, 배포 URL 검증, HTML·스키마 검증, S7·S8 수동 확인, GEO 질문 5개와 LLM 확인 |
| [docs/verification/production.md](docs/verification/production.md) | 배포 URL 대상 자동 검증 보고서 원본 |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | 배포 구성, 환경변수, 재배포, 로그 확인, 롤백, 정보 변경 절차 (`db:change`) |
| [AI_WORKFLOW.md](AI_WORKFLOW.md) | AI 활용 기록: 도구, 핵심 프롬프트, 검토 후 수정 사례, 재사용 지침 |
| [.env.example](.env.example) | 환경변수 이름과 예시 값 (비밀값 없음) |

## 렌더링 방식: 왜 ISR인가

지점 상세는 **ISR**(만든 HTML을 저장해 두고, 데이터가 바뀐 페이지만 다시 만드는 방식)로 만들었습니다. 이 사이트를 실제로 운영한다고 가정하고 골랐습니다.

| 이 사이트의 조건 | 그래서 필요한 것 | SSR (요청마다 생성) | **ISR (저장 + 바뀐 페이지만 재생성)** |
|---|---|---|---|
| 모든 방문자에게 같은 지점 정보 | 같은 HTML을 저장해 두고 재사용 | 매 요청 새로 생성 | 저장된 HTML을 CDN에서 응답 |
| 검색엔진·AI 수집기가 계속 읽어 감 | 트래픽이 늘어도 DB 부하가 늘지 않음 | 요청 1번 = DB 조회 1번 | DB 조회는 재생성할 때만 |
| 운영시간 같은 정보는 바뀌면 바로 맞아야 함 | 배포 없이 즉시 반영 | 즉시 | 바뀐 지점만 즉시 재생성 (실측 2초 안팎) |
| 지점 수가 늘 수 있음 (1,000곳 이상) | 지점 하나 고칠 때 다른 페이지는 그대로 | 해당 없음 | 지점별 태그로 그 페이지만 재생성 |
| DB 장애에도 안내 페이지는 떠야 함 | 마지막 정상 페이지 유지 | 상세 페이지 오류 | 시간 기준 재생성이 실패하면 저장본 유지 |

검색엔진이 읽는 HTML은 두 방식이 같습니다. 둘 다 서버가 완성된 HTML을 보냅니다. 차이는 HTML을 언제 만들고 저장하느냐입니다.

**요청별로 결과가 다른 "내 위치에서 3km" 검색은 ISR로 저장할 수 없습니다.** 그래서 이 검색은 브라우저가 API를 바로 호출합니다.

**ISR의 대가와 대응**

| 대가 | 대응 |
|---|---|
| 데이터를 바꾼 뒤 재생성을 요청하지 않으면 옛 정보가 남음 | 변경 명령(`db:change`)이 DB 변경과 재생성 요청을 한 번에 함. 빠져도 1시간 뒤 첫 요청 때 다시 만듦 |
| 즉시 만료 직후 API·DB가 멈춰 있으면 그 페이지는 오류 (로컬 실측) | 변경 명령이 재생성 직후 바뀐 페이지를 직접 열어 새로 만들고, 실패하면 바로 알림 |
| 공통 영역(레이아웃)에 자주 바뀌는 데이터가 있으면 전 페이지를 다시 만들어야 함 | 레이아웃에서 API 데이터를 뺌. 데이터 버전·출처는 메인 페이지 하단으로 옮김 |
| 배포하면 저장된 HTML을 새로 만듦 (Vercel ISR 캐시는 배포 단위) | 지점 10곳은 빌드 때 모두 생성. 수천 곳 이상이면 방문이 많은 지점만 미리 만들고 나머지는 첫 요청 때 생성 |

## 아키텍처

```
   Neon Postgres (운영 원본)          packages/core (@upfall/core)
   clinics · clinic_faqs ·             ├─ "."       데이터 형식 검사(zod) · 거리(Haversine) · 필터/정렬 · 쿼리 검증
   presets · dataset_meta              │            + clinics.json (DB 초기 시드 · 테스트 기준 · DB 없는 로컬용)   ← API가 사용
          ▲ HTTP 드라이버              └─ "/shared" 타입 · 표기 규칙 · MedicalClinic JSON-LD 생성 (데이터 없음)     ← 웹이 사용
          │
   apps/api (NestJS 12, Vercel Function)            apps/web (Next.js 16, Vercel)
   ClinicRepository → Postgres | JSON              데이터를 갖지 않음. API 데이터로 만든 HTML을 저장(ISR)
   GET /v1/clinics/search   ◀── 브라우저 fetch ───  /             검색 화면 (목록은 ISR, 조건 검색은 브라우저 → API)
   GET /v1/clinics/:id      ◀── 재생성 때만 ─────  /clinics/c01  상세 (ISR, 태그 clinic:c01)
   GET /v1/clinics/:id/nearby ◀ 재생성 때만 ─────  /sitemap.xml  (ISR, 태그 clinic-list)
   GET /v1/clinics, /v1/search-options ◀────────  /robots.txt   (정적)
                                                    /api/revalidate  재생성 요청 (비밀값 필요)
   scripts/db.mjs change ── SQL 실행 ──▶ DB ── 재생성 요청 ──▶ /api/revalidate

   검색엔진·LLM 수집기 ──▶ 상세 HTML (JS 실행 전에도 주소·운영시간·진료과·주차·FAQ·JSON-LD 포함)
```

- **검색:** 브라우저가 Nest API를 호출해요. 거리 계산, 필터링, 정렬, 입력 검증은 모두 서버에서 해요. 웹은 결과를 보여 주기만 해요.
- **상세 페이지(ISR):** 빌드할 때 API 목록으로 10개 상세를 미리 만들고 저장해요. 빌드 뒤에 추가된 지점은 첫 요청 때 만들어 저장해요. 지점 정보가 바뀌면 그 지점 태그(`clinic:<slug>`)와 목록 태그(`clinic-list`)만 비워서 그 페이지들만 다시 만들어요. **웹은 다시 빌드·배포하지 않아요.**
- **재생성 방식:** 데이터를 바꾸는 쪽(`db:change`)이 `/api/revalidate`를 호출해요. 재생성 요청이 빠져도 1시간이 지난 뒤 첫 요청 때 다시 만들어요(안전망). 레이아웃과 페이지, fetch의 재생성 주기를 모두 1시간으로 맞췄어요. Next.js는 이 값들 중 가장 짧은 값을 그 페이지의 주기로 써요.
- **같은 데이터 보장:** 데이터가 API 한 곳에만 있어요. 웹 번들에는 `clinics.json`이 들어가지 않아요(웹은 데이터 없는 `@upfall/core/shared`만 import하고, 빌드 산출물에 지점 데이터가 없는 것을 확인했어요).
- **API 장애 때:** 저장된 페이지는 계속 나가요. 저장본이 없는 페이지(새 지점 첫 요청, 즉시 만료 직후)를 만들 때 API가 실패하면 오류 화면("지점 정보를 불러오지 못했습니다" + 다시 시도, HTTP 500)을 보여 줘요.
- **저장소(DB):** API는 `ClinicRepository` 인터페이스로만 데이터를 읽어요.
  - `DATABASE_URL`이 있으면 `PostgresClinicRepository`(운영), 없으면 `JsonClinicRepository`(저장소의 `clinics.json`, 로컬·테스트용)를 써요.
  - 어느 쪽에서 읽든 같은 `parseDataset`(zod) 검사를 거쳐요. DB에 형식이 깨진 값이 들어가도 API 응답이나 HTML로 나가기 전에 막혀요. DB 자체에도 CHECK 제약(좌표 범위, ID·slug 형식, 여닫는 시간이 함께 있는지)을 걸었어요.
  - API 요청마다 세 쿼리를 읽기 전용 트랜잭션 하나로 보내요(HTTP 왕복 1번). 10건이라 전부 읽고 거리 계산·필터는 core에서 해요.
  - `clinics.json`은 이제 운영 원본이 아니라 "DB 초기 시드 + 테스트 기준 데이터"예요. 시드 직후 DB를 읽으면 `clinics.json`과 필드·순서·데이터 버전까지 같은지 테스트로 확인해요.
- **큐·워커는 없어요:** 데이터를 생성하거나 비동기로 처리하는 작업이 없어서 필요하지 않아요.

### 폴더 구조

```
packages/core/            도메인 로직(검사·거리·필터·표기)과 시드 데이터 (프레임워크 무관)
  src/data/clinics.json   과제 공통 데이터 (그대로 사용). DB 초기 시드·테스트 기준
  src/{data,geo,search,query,format,jsonld}.ts
  test/                   S1-S6 사례, JSON-LD·데이터 일관성 테스트 (cases.json 포함)
apps/api/                 NestJS 검색 API
  src/clinics/            controller · service · SearchQueryPipe
  src/common/             전역 예외 필터(스택 미노출) · 요청 로그
  src/clinics/repository/ ClinicRepository · PostgresClinicRepository · JsonClinicRepository
  src/serverless.ts       Vercel 함수 진입점 (로컬은 main.ts)
  db/schema.sql           Postgres 스키마 (테이블 4개, CHECK 제약)
  scripts/db.mjs          migrate · seed --yes · change · revalidate · status (변경 후 웹 재생성까지)
  scripts/build-vercel.mjs  Vercel Build Output API 번들링
  test/clinics.e2e-spec.ts  HTTP 수준 S1-S6 (DATABASE_URL이 있으면 실제 DB로 실행)
  test/postgres.e2e-spec.ts 시드한 DB = clinics.json 대조 (DATABASE_URL 있을 때만)
apps/web/                 Next.js 웹
  app/page.tsx            검색 화면
  app/clinics/[slug]/     상세 (ISR, JSON-LD)
  app/api/revalidate/     재생성 요청 받는 곳 (지점별 또는 전체, 비밀값 필요)
  lib/api.ts              서버 전용 API 클라이언트 (재생성 태그·주기 정의)
  app/sitemap.ts, robots.ts
  components/SearchPanel.tsx  검색 폼·결과·로딩/오류/결과 없음 상태
scripts/verify.mjs        배포 URL 대상 검증 (S1-S6, HTML, 메타, JSON-LD, sitemap, GEO 질문)
docs/                     운영·검증 문서, 스크린샷
```

## 실행 방법 (로컬)

Node 24, npm 10 이상이 필요해요.

```bash
npm install

# 터미널 1: API (http://localhost:4000)
npm run dev:api                 # DATABASE_URL이 없으면 clinics.json을 읽음 (DB 없이 바로 실행 가능)
# 실제 DB로 띄우려면: export DATABASE_URL='postgresql://...' 후 실행

# 터미널 2: 웹 (http://localhost:3000)
npm run dev:web
```

테스트와 검증 명령이에요.

```bash
npm test                                    # core 단위 테스트 43개 + API e2e 11개 (DB 없이)

# DB 준비와 DB 대상 테스트 (DATABASE_URL 필요)
npm run db:migrate -w api                   # 스키마 적용 (여러 번 실행해도 안전)
npm run db:seed -w api -- --yes             # DB를 clinics.json 상태로 맞춤 (직접 고친 값은 사라짐)
npm run db:change -w api -- --file change.sql --clinic C02   # SQL 실행 + 그 지점 페이지만 재생성 (WEB_URL, REVALIDATE_SECRET 필요)
npm run db:revalidate -w api -- --all       # DB는 그대로, 웹 페이지만 전체 재생성
npm run test:e2e -w api                     # S1-S6 + 시드 대조, 실제 DB로 12개
npm run build                               # core → api → web 순서로 빌드

# 실행 중인 서버(로컬 또는 배포)를 대상으로 한 검증
WEB_URL=http://localhost:3000 API_URL=http://localhost:4000 node scripts/verify.mjs
WEB_URL=https://upfall-democlinic.vercel.app API_URL=https://upfall-clinic-finder-api.vercel.app \
  node scripts/verify.mjs --external --out docs/verification/production.md
```

웹은 빌드할 때 API에서 상세 페이지를 미리 만들어요. 그래서 웹을 빌드하기 전에 API를 먼저 띄워 두세요. 검증은 `next start`로 띄운 프로덕션 빌드 기준으로 하세요. 개발 서버(`next dev`)에서는 ISR 저장이 동작하지 않아요.

## 배포 방법

Vercel 프로젝트 2개가 한 저장소를 씁니다. 환경변수, 재배포, 로그 확인, 롤백은 [docs/OPERATIONS.md](docs/OPERATIONS.md)에 자세히 있어요.

| 프로젝트 | Root Directory | 설정 파일 | 빌드 |
|---|---|---|---|
| `upfall-clinic-finder` (웹) | `apps/web` | 없음 (Next.js 자동 감지) | `npm run build` (prebuild로 core 빌드) |
| `upfall-clinic-finder-api` (API) | `apps/api` | `apps/api/vercel.json` | `npm run build:vercel` → `.vercel/output` (Build Output API) |
| Neon Postgres `upfall-clinic-db` | Vercel Marketplace 연동 (Free, iad1) | `apps/api/db/schema.sql` | API 프로젝트에 `DATABASE_URL`(Sensitive)이 자동 주입됨 |

```bash
npm i -g vercel && vercel login
# 저장소 루트에서 실행 (Root Directory 설정 때문에 루트 전체가 업로드됨)
VERCEL_ORG_ID=<team id> VERCEL_PROJECT_ID=<api project id> vercel deploy --prod
VERCEL_ORG_ID=<team id> VERCEL_PROJECT_ID=<web project id> vercel deploy --prod
```

API를 Vercel 자동 감지(NestJS zero-config)에 맡기지 않은 이유가 있어요. 자동 감지 빌드에서는 워크스페이스 패키지(`@upfall/core`)를 함수에 제대로 묶지 못해 모든 요청이 `INTERNAL_FUNCTION_INVOCATION_FAILED`로 실패했어요(vercel/vercel #17712, #17651과 같은 유형). 그래서 `nest build` 결과를 esbuild로 한 파일에 묶고, Build Output API 형식으로 직접 출력해요. 이 번들은 저장소 밖으로 복사해서 단독 실행해도 동작하는 것을 확인했어요.

## 기능

- **검색 조건:** 기준 위치(현재 위치 또는 기준점 3곳), 반경 1·3·5·10km, 진료과(전체·내과·치과·피부과), 토요일 운영 지점만. 조건은 AND로 결합해요.
- **정렬:** 반올림 전 거리 오름차순이고, 거리가 같으면 지점 ID 오름차순이에요. 화면에는 소수 둘째 자리까지 표시해요.
- **위치 권한을 거절하면:** 안내 문구를 보여 주고, 선택을 첫 기준점으로 옮겨 초점을 맞춰요. 그대로 다시 검색할 수 있어요(S7).
- **상태:**
  - 로딩: 버튼 문구가 "검색 중…"으로 바뀌고 직전 결과를 흐리게 유지해요.
  - 오류: 원인 안내와 "다시 시도" 버튼(S8). 400이면 서버가 돌려준 검증 메시지를 보여 줘요.
  - 결과 없음: 조건을 완화하라고 안내해요.
- **결과 지도 (선택 기능):** 검색 결과를 목록 위 지도에 번호 마커로 보여 줘요. 번호는 목록 순서(가까운 순)와 같고, 기준 위치와 검색 반경(점선 원)도 함께 그려요. 검색 전에는 전체 10곳을 보여 줘요.
  - Leaflet + OpenStreetMap 타일이라 API 키가 필요 없어요. 흑백 디자인에 맞춰 타일을 회색조로 표시해요.
  - 지도는 브라우저에서만 그려요. 서버 HTML(검색엔진·AI가 읽는 내용)과 JSON-LD는 바뀌지 않고, 같은 정보는 목록에 텍스트로 있어요. 지도를 못 쓰는 사용자도 목록으로 모든 정보를 얻어요.
  - 마우스 휠 확대는 꺼 두었어요. 페이지를 스크롤하다 지도가 확대되는 것을 막기 위해서예요.
- **검색 결과 캐시 (TanStack Query):** 검색 조건은 URL이 기준이고, 결과는 TanStack Query에 조건별로 캐시해요(5분 동안 새로 받지 않음). 상세에 갔다가 뒤로 오면 첫 렌더링부터 같은 조건의 캐시를 써서, 기본 목록이 잠깐 보이거나 API를 다시 부르지 않아요. 같은 조건으로 검색 버튼을 다시 누르면 새로 받아요.
- **조건 공유:** 기준점 검색은 URL(`?preset=gangnam&radiusKm=3&specialty=내과&saturdayOnly=true`)에 남아서 링크로 공유할 수 있어요. 현재 위치 좌표는 개인정보라 URL에 남기지 않아요.
- **상세:** 요약 문단, 지역, 주소, 진료과, 주차, 좌표, 요일별 운영시간 표, FAQ 3개, 가까운 다른 지점 3곳(내부 링크), 출처와 기준일.
- **접근성:**
  - 모든 입력에 라벨이 있고, 기준 위치는 `fieldset/legend`로 묶었어요.
  - 네이티브 컨트롤만 써서 키보드로 조작할 수 있어요. 본문 건너뛰기 링크와 초점 표시가 있어요.
  - 결과 개수는 `role=status`로 읽어 줘요. 검색 후에는 초점을 결과 제목으로 옮겨요.
- **반응형:** 모바일 390px에서는 한 열, 데스크톱 1440px에서는 폼(300px, 스크롤 고정)과 결과 두 열로 보여요. 390px에서 가로 스크롤이 생기지 않는 것을 확인했어요.
- **GEO:**
  - 상세는 ISR로 저장된 HTML에 모든 정보가 들어 있고, 페이지마다 고유한 title, description, canonical이 있어요. `/clinics/C01`처럼 다른 표기로 들어오면 canonical 주소로 308 이동해요.
  - `sitemap.xml`에는 메인과 상세 10개, 모두 11개 URL이 들어 있어요.
  - `robots.txt`는 크롤링을 허용하고 Sitemap 경로를 알려 줘요.
  - MedicalClinic JSON-LD를 넣었어요.
  - noindex는 `<meta name="robots">`와 `X-Robots-Tag` 두 곳에 적용했어요.
  - 모든 페이지 상단에 가상 의료기관이라는 고지를 띄워요.

## API 명세

Base URL은 `https://upfall-clinic-finder-api.vercel.app`이고, 메서드는 GET만 있어요. CORS는 `CORS_ORIGINS`에 넣은 출처만 허용해요.

### `GET /v1/clinics/search`

| 파라미터 | 필수 | 값 | 설명 |
|---|---|---|---|
| `preset` | 위치 중 하나 | `gangnam`, `seoul-station`, `hongdae` | 기준 위치. `latitude`·`longitude`와 함께 쓸 수 없음 |
| `latitude` | 위치 중 하나 | -90 ~ 90 | 현재 위치 위도. `longitude`와 함께 보내야 함 |
| `longitude` | 위치 중 하나 | -180 ~ 180 | 현재 위치 경도 |
| `radiusKm` | 아니요 (기본 3) | `1`, `3`, `5`, `10` | 반경. 경계값(거리 = 반경)은 포함 |
| `specialty` | 아니요 | `내과`, `치과`, `피부과` | 생략하면 전체. 데이터에 없는 값은 400 |
| `saturdayOnly` | 아니요 (기본 false) | `true`, `false` (`1`, `0`) | true면 토요일 운영 지점만 |

목록에 없는 파라미터(예: 오타 `radius`)와 같은 파라미터를 두 번 보내는 경우는 400으로 거절해요. 조용히 무시하면 의도와 다른 결과가 나가기 때문이에요.

예제 요청이에요(공통 사례 S1~S4와 현재 위치 검색).

```bash
API=https://upfall-clinic-finder-api.vercel.app
curl "$API/v1/clinics/search?preset=gangnam&radiusKm=3"                                      # S1 → C01,C02,C07,C06,C03
curl "$API/v1/clinics/search?preset=gangnam&radiusKm=3&specialty=%EB%82%B4%EA%B3%BC&saturdayOnly=true"  # S2 내과+토요일 → C01,C03
curl "$API/v1/clinics/search?preset=seoul-station&radiusKm=1&specialty=%ED%94%BC%EB%B6%80%EA%B3%BC"   # S3 → 0건
curl "$API/v1/clinics/search?preset=hongdae&radiusKm=3&specialty=%EC%B9%98%EA%B3%BC"                  # S4 → C10
curl "$API/v1/clinics/search?latitude=37.4979&longitude=127.0276&radiusKm=1"                          # 현재 위치
```

응답 예시(S4)예요.

```json
{
  "query": {
    "origin": { "type": "preset", "presetId": "hongdae", "label": "홍대 기준점", "latitude": 37.5563, "longitude": 126.9237 },
    "radiusKm": 3, "specialty": "치과", "saturdayOnly": false
  },
  "count": 1,
  "results": [
    {
      "id": "C10", "slug": "c10", "name": "업폴 데모클리닉 합정점 (가상)", "specialty": "치과",
      "region": "서울특별시 마포구", "address": "서울특별시 마포구 합정 가상지점 C10 (실제 주소 아님)",
      "latitude": 37.5496, "longitude": 126.9139, "saturdayOpen": false, "parking": true,
      "hours": [{ "label": "평일 (월-금)", "value": "09:00-18:00" }, { "label": "토요일", "value": "휴무" }, { "label": "일요일", "value": "휴무" }],
      "detailPath": "/clinics/c10",
      "distanceKm": 1.1408
    }
  ],
  "dataVersion": "1.0+2155f886"
}
```

정렬은 반올림 전 값으로 끝내고, 응답의 `distanceKm`만 소수 넷째 자리로 반올림해요.

### 그 밖의 엔드포인트

| 경로 | 설명 |
|---|---|
| `GET /v1/clinics/:id` | 지점 상세(원본 필드 전체 + FAQ). `C01`(ID)과 `c01`(slug) 모두 허용. 없으면 404 |
| `GET /v1/clinics/:id/nearby?limit=3` | 가까운 다른 지점(자기 자신 제외, 거리순). `limit` 1~9, 기본 3 |
| `GET /v1/clinics` | 전체 지점 목록 (ID 순) |
| `GET /v1/search-options` | 기준 위치 3곳, 반경 선택지, 진료과 목록, 기본 반경, 데이터 출처·기준일 |
| `GET /health` | `{ status, dataSource, dataVersion, clinicCount }`. DB까지 실제로 읽어 보고, DB가 응답하지 않으면 500 |

### 오류 응답

모든 오류는 형태가 같아요. 예상하지 못한 오류는 스택을 서버 로그에만 남기고, 응답에는 일반 문구만 보내요.

```json
// 400  GET /v1/clinics/search?latitude=91&longitude=127
{ "statusCode": 400, "error": "INVALID_QUERY", "message": "검색 조건이 올바르지 않습니다.",
  "issues": [{ "field": "latitude", "message": "latitude는 -90 이상 90 이하여야 합니다." }] }
// 404  GET /v1/clinics/C99
{ "statusCode": 404, "error": "CLINIC_NOT_FOUND", "message": "지점을 찾을 수 없습니다: C99" }
// 500
{ "statusCode": 500, "error": "INTERNAL_ERROR", "message": "일시적인 서버 오류입니다. 잠시 후 다시 시도해 주세요." }
```

## 주요 설계 선택

| 선택 | 이유 | 대가 |
|---|---|---|
| API를 NestJS로 분리 (지원자 결정) | 검색 로직을 독립 서비스로 운영·확장할 수 있는 구조를 보여 주려고 | 배포 대상이 2개라 CORS와 배포 문서가 늘어남 |
| 도메인 로직을 `@upfall/core`로 분리 | 분리하더라도 데이터와 규칙은 한곳에 두기 위해. API·상세 HTML·JSON-LD·sitemap이 같은 함수와 데이터를 씀 | 빌드 순서가 생김 (core 먼저, prebuild로 자동 처리) |
| 운영 데이터는 Neon Postgres, ORM 없이 SQL | 지원자가 DB 이전을 결정. 운영팀이 수시로 정보를 고치는 상황을 가정하면 배포 없이 반영되는 DB가 맞음. Neon은 Vercel 연동·무료이고, 서버리스 함수에 맞는 HTTP 드라이버가 있음. 테이블 4개·읽기 쿼리 1묶음이라 ORM 이득이 적고, 단일 번들 배포에 추가 설정이 필요 없는 쪽을 택함 | DB 장애 시 API·상세 페이지가 함께 실패. 비밀값(`DATABASE_URL`) 관리가 생김. 마이그레이션 도구 없이 `schema.sql`(IF NOT EXISTS)로 관리하므로 컬럼 변경은 수동 SQL |
| 거리 계산은 DB가 아니라 앱(core) | 과제 기준식(구, R=6,371km)과 정확히 같아야 함. PostGIS `geography`는 타원체 기준이라 값이 미세하게 다름. 10건이면 전부 읽어 계산해도 충분 | 지점이 수천 개 이상이면 SQL에서 위경도 범위로 먼저 거르거나 PostGIS(ST_DWithin + GiST 인덱스)로 바꿔야 함 |
| 저장소 인터페이스 + JSON 대체 구현 | DB 없이도 로컬 실행·단위/HTTP 테스트가 돌고, 테스트가 외부 상태에 흔들리지 않음 | 원본이 둘로 보일 수 있어 역할을 문서로 고정(운영 원본 = DB, JSON = 시드·테스트) |
| 큐·워커 없음 | 데이터 생성·비동기 작업이 없음 | — |
| 상세·목록·sitemap은 ISR, 검색은 브라우저에서 API 호출 | SSG → SSR → ISR 순서로 바꿈. SSG는 지점을 고칠 때마다 웹을 다시 배포해야 했고, SSR은 트래픽만큼 DB를 조회함. 실제 운영(같은 정보를 모두에게, 크롤러가 많이 읽음, 바뀌면 바로 맞아야 함)을 가정하면 바뀐 페이지만 다시 만드는 ISR이 맞음 (위 "왜 ISR인가") | 재생성 요청 경로를 관리해야 함. 즉시 만료 직후 API가 멈춰 있으면 그 페이지는 오류. 검색 결과는 색인 대상이 아님 (목록 HTML에 10개 지점 링크는 포함) |
| 쿼리 검증을 core의 `parseSearchQuery` 하나로 | Nest Pipe는 이 함수를 감싸기만 함. 규칙이 한곳에 있어 단위 테스트와 HTTP 테스트가 같은 규칙을 봄 | Nest의 class-validator 관례와 다름 |
| 내과는 JSON-LD `medicalSpecialty`를 생략 | schema.org 열거값에 내과(Internal Medicine)가 없음. 텍스트를 넣으면 검증 오류가 나고, `PrimaryCare`는 같은 뜻이 아님. 진료과 이름은 `knowsAbout`에 텍스트로 넣음 | 피부과·치과만 열거값 사용 |
| 흑백 디자인, 칩 없음 | 정보 위계를 굵기와 선으로만 표현. 목록 한 줄에 이름·거리·핵심 조건만 | 장식 요소 없음 |

## 미완료 항목과 한계

- **웹 화면 E2E 자동화 없음:** S1~S6는 core 단위 테스트, API HTTP 테스트, 배포 URL 검증 스크립트로 자동화했어요. S7·S8과 화면 상태는 브라우저에서 수동 확인하고 스크린샷을 남겼어요([docs/VERIFICATION.md](docs/VERIFICATION.md)).
- **S7 재현 방식:** 자동화 브라우저에서는 위치 권한을 브라우저 단위로 바꿀 수 없었어요. 그래서 `navigator.geolocation`이 실제 거절과 같은 `PERMISSION_DENIED`(code 1)를 돌려주도록 바꿔서 재현했어요. 실제 Chrome 권한 팝업에서 "차단"을 누르는 경로는 같은 코드를 타지만, 직접 눌러 확인하지는 않았어요.
- **Schema.org Validator 자동 호출:** 스크립트의 `--external`로 호출하면 Google이 반복 요청을 차단해요(레이트 리밋, reCAPTCHA). 차단되면 실패가 아니라 SKIP으로 기록해요. 그래서 진료과 유형별 4개 페이지(C01·C02·C04·C08)를 브라우저 UI로 검증했어요. 모두 오류 0개, 경고 0개예요.
- **DB 변경 이력:** 운영 중 DB를 직접 고치면 Git에 이력이 남지 않아요. 관리자 화면이나 변경 로그 테이블은 만들지 않았어요(과제 범위 밖). Neon의 시점 복구(PITR)로 되돌릴 수는 있어요.
- **마이그레이션 도구 없음:** `schema.sql` 하나를 여러 번 실행해도 안전하게 만들었지만, 컬럼 변경·이력 관리는 수동이에요. 스키마가 자주 바뀌면 마이그레이션 도구(Drizzle Kit, Prisma Migrate 등)를 붙여야 해요.
- **재생성 요청은 스크립트로만 해요:** 관리자 화면이 없어서 `db:change`가 DB 변경과 재생성을 함께 해요. SQL 편집기에서 DB를 직접 고치면 재생성이 빠져서 최대 1시간 늦게 반영돼요. 이때는 `db:revalidate`를 따로 실행해요. 실제 운영이라면 관리자 화면의 저장 처리가 재생성을 호출하게 만들어요.
- **"가까운 지점" 목록:** 다른 지점의 이름과 거리를 보여 줘서 지점 하나 단위로 다시 만들 수 없어요. 지점 이름이나 위치가 바뀌면 `--all`로 전체를 다시 만들어요. 그 밖에는 1시간 안전망으로 갱신돼요.
- **Preview 배포:** API의 CORS가 운영 웹 주소만 허용해서, Vercel Preview URL의 웹에서는 검색 API 호출이 막혀요.
- **선택 항목:** 검색 결과 지도와 검색 조건 URL 공유는 구현했어요. 영문 페이지는 구현하지 않았어요. 과제 데이터에 영문 지점명·주소·FAQ가 없어서 번역 데이터를 따로 만들어야 하고, 언어별 canonical·`hreflang`·JSON-LD·sitemap을 다시 검증해야 해서 필수 항목 완성도를 우선했어요.
- **지도 타일:** OpenStreetMap 공개 타일 서버를 써요. 과제 시연 규모에는 문제없지만, 실제 서비스 트래픽이라면 OSM 타일 이용 정책에 따라 별도 타일 제공자를 써야 해요.
- **운영 수준 보호:** API 레이트 리밋과 캐시 헤더 조정은 하지 않았어요. 필요하면 Vercel Firewall 규칙으로 추가할 수 있어요.

## 투입 시간

약 4시간이에요. 지원자가 직접 쓴 시간(요구사항 확인과 방향 결정, AI 결과 검토와 질문, 계정 인증, 최종 확인)이고, AI 에이전트가 혼자 작업한 시간은 넣지 않았어요. 커밋 기간은 2026-12-11 23:41 ~ 2026-12-12 12:29(KST)예요. 자세한 내용은 [AI_WORKFLOW.md](AI_WORKFLOW.md#작업-시간-기록)에 있어요.

## 데이터 출처

Upfall 채용 과제 공통 데이터 v1.0 (`clinics.json`, `cases.json`, 기준일 2026-12-08). 원본을 수정하지 않고 그대로 DB에 시드했어요.
