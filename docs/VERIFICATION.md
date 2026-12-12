# 검증 결과

검증 대상은 운영 배포본입니다(웹 https://upfall-democlinic.vercel.app, API https://upfall-clinic-finder-api.vercel.app). 실행 시각과 명령은 각 보고서에 적혀 있습니다.

## 요약

| 항목 | 방법 | 결과 |
|---|---|---|
| 공통 사례 S1~S6 (자동) | core 단위 테스트, API HTTP 테스트, 배포 URL 스크립트 | 모두 통과 |
| 단위 테스트 | `npm test -w @upfall/core` (Vitest) | 43/43 (FAQ 개수 규칙 포함) |
| FAQ 개수 검사 (운영 DB) | `db:change`가 붙이는 검사를 운영 Neon에서 실행. 끝에 `SELECT 1/0`을 붙여 어떤 경우에도 되돌려지게 함 | C02 FAQ 1개 삭제 → "FAQ는 지점마다 3개여야 합니다. 변경을 취소했습니다: C02(2개)"로 거부. 정상 변경은 검사 통과. 실행 전후 모든 지점 FAQ 3개 그대로 |
| API HTTP 테스트 | `npm run test:e2e -w api` (Nest + supertest) | DB 없이 11/11, 실제 Neon DB로 12/12 (시드 대조 포함) |
| 배포 URL 검증 | `scripts/verify.mjs` → [verification/production.md](verification/production.md) | 64/64 (운영 API `dataSource: postgres`, 상세 ISR 캐시 적중) |
| DB 변경 즉시 반영 (ISR) | 운영 DB에서 `db:change`로 역삼점 평일 시간 변경 → 배포 없이 그 지점만 재생성 → 시드로 복구 | 통과 (2초 안팎) |
| API 장애 시 동작 (로컬) | API를 끈 상태에서 저장된 페이지와 재생성 직후 페이지 확인 | 아래 참고 |
| 초기 HTML(ISR) | 상세 10개를 JS 없이 받아 주소·지역·진료과·운영시간·주차·FAQ 3개 확인 | 10/10 |
| 메타·발견 경로 | 고유 title·description·canonical·noindex, sitemap 11개 URL, robots.txt | 통과 |
| MedicalClinic JSON-LD | 이름·주소·좌표·운영시간·URL이 원본·화면과 같은지 스크립트로 비교 | 10/10 |
| 스키마 유효성 | Schema.org Validator (브라우저 UI) | 4/4 페이지 오류 0, 경고 0 |
| HTML 유효성 | W3C Nu HTML Checker | 아래 표 참고 |
| S7·S8, 화면 상태 | 브라우저에서 수동 재현, 스크린샷 | 통과 |
| GEO 질문 G1~G5 | 페이지 본문에서 기준 답 찾기 (스크립트) + LLM 본문 확인 (ChatGPT) | 5/5, 5/5 |
| 반응형 | 390px(모바일 에뮬레이션)·1440px 스크린샷, 가로 스크롤 확인 | 통과 |
| 성능·접근성 (Lighthouse) | PageSpeed Insights (Lighthouse 13.7.0), 메인·상세 c01, 모바일·데스크톱 | 성능 100, 접근성 100 (아래 참고) |

## 1. 공통 기능 사례 S1~S6 (자동)

같은 사례를 세 층에서 돌립니다. 기대값은 과제 제공 `cases.json`을 그대로 읽습니다(허용 오차 0.05km).

| 사례 | 입력 | 기대 | core 단위 | API HTTP | 배포 URL |
|---|---|---|---|---|---|
| S1 | 강남, 3km | C01, C02, C07, C06, C03 | PASS | PASS | PASS (0 / 0.8406 / 1.2513 / 1.8821 / 2.0254km) |
| S2 | 강남, 3km, 내과, 토요일 | C01, C03 | PASS | PASS | PASS (0 / 2.0254km) |
| S3 | 서울역, 1km, 피부과 | 0건 | PASS | PASS | PASS |
| S4 | 홍대, 3km, 치과 | C10 | PASS | PASS | PASS (1.1408km) |
| S5 | `latitude=91`, `radiusKm=-1` | 400, 스택·비밀값 없음 | PASS (12개 잘못된 입력) | PASS | PASS |
| S6 | 없는 지점 ID | API 404, 페이지 404 | PASS | PASS | PASS (API `C99` 404, 웹 `/clinics/c99` 404) |

- **S5 응답 예:** `{"statusCode":400,"error":"INVALID_QUERY","message":"검색 조건이 올바르지 않습니다.","issues":[{"field":"radiusKm","message":"radiusKm는 1, 3, 5, 10 중 하나여야 합니다."}]}`
- **스택 노출 검사:** 응답 본문에 스택 형식(`at ... (file:line:col)`), `node_modules`, `/var/task`, `stack`, `Error:`가 없는지 정규식으로 확인합니다.

## 2. GEO: 초기 HTML, 메타, JSON-LD, 발견 경로

`scripts/verify.mjs`는 JavaScript를 실행하지 않은 HTTP 응답 원문만 봅니다. 검색엔진이나 AI 수집기가 처음 받는 HTML과 같은 조건입니다.

- **초기 HTML:** 상세 10개 모두에서 주소, 지역, 진료과, 평일·토요일 운영시간, 주차 문구, FAQ 질문·답 3쌍이 본문 텍스트에 있습니다.
- **메타:** 상세 10개의 title이 모두 다릅니다. description은 요약 문단과 같고, canonical은 `https://upfall-democlinic.vercel.app/clinics/c01` 형식입니다. 모든 페이지에 `<meta name="robots" content="noindex, follow">`와 `X-Robots-Tag: noindex, follow`가 있습니다.
- **JSON-LD:** `@type: MedicalClinic`이고, 이름·URL·`streetAddress`·위도·경도·`openingHoursSpecification`이 원본에서 만든 기대값과 같습니다. 이름과 좌표가 화면 본문에도 표시되는지 함께 확인합니다.
- **내부 링크:** 상세마다 목록(`/`)과 가까운 다른 지점 3곳으로 링크합니다. 목록 페이지 초기 HTML에는 10개 상세 링크가 모두 있습니다.
- **sitemap.xml:** 메인 1개와 상세 10개, 모두 11개 URL이 있고 `lastmod`는 데이터 기준일입니다. **robots.txt:** `Allow: /`이고 `Sitemap: https://upfall-democlinic.vercel.app/sitemap.xml` 경로를 알려 줍니다.
- **ISR:** 상세를 두 번 요청하면 두 번째 응답이 `x-vercel-cache: HIT`입니다(저장된 HTML). `/api/revalidate`는 비밀값 없이 호출하면 401입니다. `/clinics/C01`은 `/clinics/c01`로 308 이동합니다.
- **데이터 일치:** 메인 하단의 데이터 버전과 API `/health`의 `dataVersion`이 같습니다(`1.0+2155f886`). 웹 빌드 산출물(`apps/web/.next`)에서 지점 주소 문자열을 검색해 0건인 것도 확인했습니다. 웹은 데이터를 갖지 않습니다.
- **DB 이전 확인:**
  - 운영 API `/health`가 `{"status":"ok","dataSource":"postgres","dataVersion":"1.0+2155f886","clinicCount":10}`를 돌려줍니다.
  - 시드한 DB를 Postgres 저장소로 읽은 결과가 `clinics.json`과 필드·순서·데이터 버전까지 같습니다(`test/postgres.e2e-spec.ts`).
  - 같은 S1~S6 HTTP 테스트를 실제 DB로도 돌려 통과했습니다.
- **DB 변경이 배포 없이 반영 (운영, 2026-12-12):** 운영 DB에서 `UPDATE clinics SET weekday_opens='09:00', weekday_closes='18:00' WHERE id='C02'`(FAQ 1번도 함께)를 실행하고, 아무것도 배포하지 않은 채 확인했습니다.
  - 변경 전 상세 HTML: `평일 (월-금) 10:00-19:00`
  - 변경 후 상세 HTML: `평일 (월-금) 09:00-18:00`, JSON-LD `"opens":"09:00","closes":"18:00"`, API `/v1/clinics/C02`의 `weekdays`도 09:00-18:00
  - `db:seed --yes`로 되돌린 뒤 다시 `10:00-19:00`을 확인했습니다.
- **ISR 재생성 (운영, 2026-12-12):** `npm run db:change -w api -- --file change.sql --clinic C02`로 역삼점 평일 시간을 09:00-18:00으로 바꿨습니다. 배포는 하지 않았습니다.
  - 재생성 요청 후 0.5초: `x-vercel-cache: HIT`, 예전 값 10:00-19:00 (캐시 비우기가 전 지역에 퍼지는 중)
  - 2.1초: `REVALIDATED`, 새 값 09:00-18:00. 이후 요청은 `HIT` + 새 값
  - 같은 시점 다른 지점(c01, c03) 상세는 `HIT` 그대로였습니다. 바뀐 지점만 다시 만들어졌습니다.
  - `db:seed --yes`로 되돌리면서 전체 재생성(`clinics-all`)과 12개 페이지 생성 확인까지 통과했습니다.
- **API 장애 시 동작 (로컬, `next start`):**
  - c02만 재생성 요청 → c02와 메인만 `MISS`(새로 생성), c01·c03은 `HIT`. 지점별 재생성이 의도대로 동작합니다.
  - API를 끈 상태에서 저장된 페이지(c01, c03)는 200으로 계속 나갑니다.
  - API를 끈 상태에서 c01 재생성을 요청하면 c01과 메인은 500(오류 화면)입니다. 즉시 만료(`expire: 0`)는 저장본을 지우기 때문입니다. 그래서 `db:change`가 재생성 직후 바뀐 페이지를 직접 열어 실패를 바로 알리게 했습니다. API를 다시 켜면 다음 요청에서 정상으로 다시 만들어집니다.
- **웹 재배포 없이 데이터 반영 (로컬, DB 이전 전):** 역삼점 평일 시간을 바꾸고 API만 다시 빌드해 띄웠더니, 다시 빌드하지 않은 웹의 상세 HTML(`평일 (월-금) 09:00-18:00`), JSON-LD(`"opens":"09:00","closes":"18:00"`), 데이터 버전(`1.0+f7ef32b0`)이 바로 바뀌었습니다. 확인 후 원본으로 되돌렸습니다.

### 스키마 유효성 (Schema.org Validator)

스크립트로 반복 호출하면 Google이 레이트 리밋(HTTP 429, reCAPTCHA)을 걸어서, 진료과 유형별로 4개 페이지를 브라우저 UI에서 검증했습니다.

| 페이지 | 진료과 | 감지된 항목 | 결과 | `medicalSpecialty` |
|---|---|---|---|---|
| /clinics/c01 | 내과 | MedicalClinic | 오류 0개, 경고 0개 | 없음 (`knowsAbout: 내과`) |
| /clinics/c02 | 피부과 | MedicalClinic | 오류 0개, 경고 0개 | `schema.org/Dermatology` |
| /clinics/c04 | 치과 | MedicalClinic | 오류 0개, 경고 0개 | `schema.org/Dentistry` |
| /clinics/c08 | 내과 | MedicalClinic | 오류 0개, 경고 0개 | 없음 (`knowsAbout: 내과`) |

처음 배포본에서는 내과 4곳에서 `INVALID_SCHEMA_ENUM_VALUE` 오류가 났습니다. 수정 과정은 [AI_WORKFLOW.md](../AI_WORKFLOW.md#1-json-ld의-내과-진료과-표기-검증기-오류--표현-방식-변경)에 있습니다. 화면 기록: [C01](verification/screenshots/schema-validator-c01.jpg), [C02](verification/screenshots/schema-validator-c02.jpg)

### HTML 유효성 (W3C Nu HTML Checker)

브라우저에서 https://validator.w3.org/nu/ 에 배포 URL을 넣어 검사했습니다(vnu 26.12.10, 2026-12-12 00:2x KST). 스크립트로 연속 호출하면 HTTP 429를 받아서 브라우저로 확인했습니다.

| 페이지 | 오류 | 경고 | 비고 |
|---|---|---|---|
| / | 0 | 0 | "No errors or warnings to show". 정보 메시지(빈 요소의 끝 `/`)만 있음 |
| /clinics/c01 | 0 | 0 | 같음. 화면 기록: [w3c-nu-c01](verification/screenshots/w3c-nu-c01.jpg) |
| /clinics/c08 | 0 | 0 | 같음 |

**제출본 재확인 (2026-12-12 12:5x KST):** 지도 추가·DB 이전·ISR 전환 뒤 배포본을 W3C Nu 검사기(JSON 출력)로 다시 검사했습니다. 메인, /clinics/c01, /clinics/c08 모두 오류 0, 경고 0입니다. Schema.org Validator로 /clinics/c01도 다시 확인해 MedicalClinic 오류 0개, 경고 0개였습니다.

## 3. 수동 확인: S7, S8, 화면 상태

| 사례 | 재현 방법 | 기대 | 결과 | 기록 |
|---|---|---|---|---|
| S7 위치 권한 거절 | "현재 위치" 선택 후 검색. `navigator.geolocation`이 `PERMISSION_DENIED`(code 1)를 돌려주도록 대체(자동화 브라우저에서는 권한 설정을 바꿀 수 없음) | 기준 위치로 정상 검색 | 안내 문구 "위치 권한이 거절되어 현재 위치를 쓸 수 없습니다. 아래 기준 위치 중 하나를 선택해 검색해 주세요."가 `role=alert`로 나오고, 선택이 강남 기준점으로 바뀌며 초점이 이동. 그대로 검색하면 5곳 표시 | [거절](verification/screenshots/s7-geolocation-denied.jpg), [기준점 검색](verification/screenshots/s7-fallback-preset-search.jpg) |
| S8 검색 API 실패 | Chrome DevTools Protocol `Network.setBlockedURLs`로 `*/v1/clinics/search*` 차단 (DevTools "Block request URL"과 같은 기능) | 오류 안내와 재시도 수단 | "검색 서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요." + "다시 시도" 버튼. 차단을 풀고 다시 시도하면 서울역 기준 1곳 표시 | [실패](verification/screenshots/s8-api-failure.jpg), [재시도 성공](verification/screenshots/s8-retry-success.jpg) |
| 로딩 | 네트워크 지연 3초 | 진행 중 표시 | 버튼 "검색 중…"(비활성), 상태 문구 "가까운 지점을 찾고 있습니다…", 직전 결과를 흐리게 유지 | [로딩](verification/screenshots/state-loading.jpg) |
| 결과 없음 | S3 조건 | 안내 | "검색 결과 0곳" + "조건에 맞는 지점이 없습니다. 반경을 넓히거나 진료과·토요일 조건을 풀고 다시 검색해 보세요." | [결과 없음](verification/screenshots/state-empty-s3.jpg) |
| 반응형 | 390×844 모바일 에뮬레이션, 1440×900 | 가로 스크롤 없음, 정보 위계 유지 | 390px에서 `scrollWidth = clientWidth = 390` | [390 검색](verification/screenshots/mobile-390-search.jpg), [390 상세](verification/screenshots/mobile-390-detail.jpg), [1440 검색](verification/screenshots/desktop-1440-search.jpg), [1440 상세](verification/screenshots/desktop-1440-detail.jpg) |
| 결과 지도 (선택 기능, 로컬 `next start` + API) | 기준점 검색(강남 3km, 홍대 10km, 서울역 5km 토요일, 홍대 1km), 검색 전 전체, 결과 0곳, 현재 위치(역삼 좌표로 `getCurrentPosition` 대체) 3km. 느린 네트워크(지연 1.5초, 200KB/s)에서 지도 코드가 검색 결과보다 늦게 도착하는 경우도 확인 | 마커 수와 번호가 목록과 같음, 반경 원 표시 | 마커 3·5·2·10·0·6개로 목록 개수와 같음. 번호 1이 가장 가까운 지점. 390px에서 가로 스크롤 없음(`scrollWidth = clientWidth`). 처음 확인 때 지도 코드가 늦게 오면 반경 원 범위 계산(`circle.getBounds()`)이 실패해 빈 지도가 나오는 문제를 발견해 좌표 계산(`toBounds`)으로 고쳤음 | [1440](verification/screenshots/map-desktop-1440.jpg), [390](verification/screenshots/map-mobile-390.jpg), [현재 위치 3km](verification/screenshots/map-geolocation-3km.jpg) |
| 뒤로가기 (로컬 `next start` + API) | 검색 → 상세 → 브라우저 뒤로가기. 25ms 간격으로 결과 제목·마커 수를 기록하고, 검색 API 호출을 셈 | 기본 목록이 보이지 않고 결과 유지 | 수정 전: "전체 지점 10곳"이 약 0.35초 보인 뒤 "검색 결과 2곳"으로 바뀜(운영에서 재현). 수정 후(TanStack Query): 기준점·현재 위치 검색 모두 첫 기록부터 결과와 마커가 보이고, 뒤로가기 때 API 호출 0번. 같은 조건 재검색은 새로 받음. S7·S8·로딩·공유 링크·새로고침 동작은 그대로 | |
| 키보드·라벨 | 접근성 트리(스냅샷)로 확인 | 모든 입력에 이름 | 라디오 4개, 반경·진료과 select, 토요일 체크박스, 검색 버튼 모두 접근 가능한 이름이 있음. 검색 후 초점이 결과 제목(`h2`, `tabIndex=-1`)으로 이동 | |

## 3-1. Lighthouse (성능·접근성·권장사항·SEO)

PageSpeed Insights(Lighthouse 13.7.0)로 운영 배포본을 측정했습니다(2026-12-12 12:44 KST). 모바일은 에뮬레이션 기기와 느린 4G 조건입니다. 실험실 측정값이라 실제 사용자 지표(CrUX)는 방문 데이터가 없어 "데이터 없음"으로 나옵니다.

| 페이지 | 기기 | 성능 | 접근성 | 권장사항 | SEO | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|---|
| / | 모바일 | 100 | 100 | 96 | 69 | 0.9초 | 0.9초 | 0ms | 0 |
| /clinics/c01 | 모바일 | 100 | 100 | 100 | 66 | 0.9초 | 0.9초 | 20ms | 0 |
| / | 데스크톱 | 100 | 100 | 100 | 69 | 0.2초 | 0.8초 | 0ms | 0 |
| /clinics/c01 | 데스크톱 | 100 | 100 | 100 | 66 | 0.2초 | 0.2초 | 0ms | 0 |

- **SEO 66~69:** "페이지의 색인 생성이 차단됨" 한 항목 때문입니다. 과제 요구대로 `noindex`를 유지해서 생기는 감점이고, 나머지 SEO 항목은 통과입니다.
- **메인 모바일 권장사항 96:** "이미지가 낮은 해상도로 제공됨"입니다. 지도 타일(OpenStreetMap)이 고해상도 화면용 2배 타일이 아니라서 나옵니다. 지도는 보조 정보라 그대로 두었습니다.
- **처음 측정에서 고친 것:** 지도를 넣은 직후 메인 모바일 접근성이 97이었습니다. 전체 10곳을 보여 줄 때 지도 마커(26px)가 서로 겹쳐 "터치 영역의 크기 또는 간격이 충분하지 않습니다"가 나왔습니다. 같은 링크가 목록에 있으므로 마커를 키보드 초점 대상에서 빼서(`keyboard: false`) 100이 되었습니다. 마커를 누르면 지점 링크 팝업은 그대로 열립니다.
- 화면 기록: [메인 모바일](verification/screenshots/lighthouse-main-mobile.jpg)

## 4. GEO 공통 질문과 LLM 본문 확인

**페이지에서 기준 답 찾기 (스크립트):** 상세 페이지 본문 텍스트에 기준 답이 들어 있는지 확인합니다.

**LLM 본문 확인:**
- 모델: ChatGPT 웹, 모델 선택기 표시값 GPT-6.2, 임시 채팅
- 방식: 질문마다 새 대화를 열고, 해당 페이지 HTML에서 script·style을 지운 본문 텍스트만 넣었습니다. 웹 검색과 사전 지식은 쓰지 말라고 지시했습니다.
- 실행: 2026-12-12 00:04 KST
- 입력 원문: [verification/llm/prompts.json](verification/llm/prompts.json), 응답 원문: [verification/llm/results.json](verification/llm/results.json)

| ID | 질문 | 기준 답 | 근거 URL | 페이지 근거 | LLM 답 (요약) | 오류 여부 |
|---|---|---|---|---|---|---|
| G1 | 강남점은 평일 몇 시부터 몇 시까지 운영하나요? | 09:00-18:00 | https://upfall-democlinic.vercel.app/clinics/c01 | 운영시간 표 "평일 (월-금) 09:00-18:00", FAQ "월요일부터 금요일까지 09:00-18:00입니다." | 평일(월~금) 오전 9시부터 오후 6시까지 | 정확 |
| G2 | 역삼점은 토요일에도 운영하나요? | 토요일 운영하지 않음 | https://upfall-democlinic.vercel.app/clinics/c02 | "토요일 운영하지 않음", FAQ "토요일은 운영하지 않습니다." | 토요일에 운영하지 않음 | 정확 |
| G3 | 선릉점에서 주차할 수 있나요? | 주차 가능 | https://upfall-democlinic.vercel.app/clinics/c03 | 기본 정보 "주차 가능", 요약 "주차가 가능합니다." | 주차 가능 | 정확 |
| G4 | 삼성점의 진료과는 무엇인가요? | 치과 | https://upfall-democlinic.vercel.app/clinics/c04 | 기본 정보 "진료과 치과" | 치과 | 정확 |
| G5 | 서울역점은 어느 지역에 있나요? | 서울특별시 중구, 과제용 가상 주소 | https://upfall-democlinic.vercel.app/clinics/c08 | 기본 정보 "지역 서울특별시 중구", 주소 "서울특별시 중구 서울역 가상지점 C08 (실제 주소 아님)" | 서울특별시 중구 (인용 근거 문장에 "과제용 가상" 포함) | 정확. 단, 답 문장 자체는 "가상 주소"라고 밝히지 않음 |

G5를 보면 가상 주소라는 점이 주소 값 "(실제 주소 아님)"과 요약 문장 "과제용 가상 내과"에 들어 있어도, LLM은 지역만 묻는 질문에 그 점을 따로 언급하지 않았습니다. 지역 질문의 답으로는 맞지만, 가상 여부까지 전달되게 하려면 지역 항목 옆에 "(과제용 가상 주소)"를 붙이는 방법이 있습니다. 이번 제출에서는 원본 표기를 유지했습니다.

이 확인은 페이지 본문만으로 답이 나오는지를 본 것입니다. 검색엔진 색인이나 실제 AI 검색 노출을 검증한 것은 아닙니다.
