# 자동 검증 결과

- 실행 시각: 2026-12-11T15:11:04.476Z
- WEB: https://upfall-democlinic.vercel.app
- API: https://upfall-clinic-finder-api.vercel.app
- 결과: **59/59 통과** (외부 검증기 응답 없음 13건은 SKIP)
- 명령: `WEB_URL=https://upfall-democlinic.vercel.app API_URL=https://upfall-clinic-finder-api.vercel.app node scripts/verify.mjs --external`

| 구분 | ID | 항목 | 결과 | 비고 |
|---|---|---|---|---|
| API | S1 | {"preset":"gangnam","radiusKm":3,"specialty":null,"saturdayOnly":false} → [C01, C02, C07, C06, C03] | PASS | HTTP 200, 결과 [C01, C02, C07, C06, C03], 거리 0/0.8406/1.2513/1.8821/2.0254 |
| API | S2 | {"preset":"gangnam","radiusKm":3,"specialty":"내과","saturdayOnly":true} → [C01, C03] | PASS | HTTP 200, 결과 [C01, C03], 거리 0/2.0254 |
| API | S3 | {"preset":"seoul-station","radiusKm":1,"specialty":"피부과","saturdayOnly":false} → [] | PASS | HTTP 200, 결과 [] |
| API | S4 | {"preset":"hongdae","radiusKm":3,"specialty":"치과","saturdayOnly":false} → [C10] | PASS | HTTP 200, 결과 [C10], 거리 1.1408 |
| API | S5 | ?latitude=91&longitude=127 → 400, 스택·비밀값 미노출 | PASS | HTTP 400 {"statusCode":400,"error":"INVALID_QUERY","message":"검색 조건이 올바르지 않습니다.","issues":[{"field":"latitude","message":"latitude는 -90 이상 90 이하여야 합니다."}]} |
| API | S5 | ?preset=gangnam&radiusKm=-1 → 400, 스택·비밀값 미노출 | PASS | HTTP 400 {"statusCode":400,"error":"INVALID_QUERY","message":"검색 조건이 올바르지 않습니다.","issues":[{"field":"radiusKm","message":"radiusKm는 1, 3, 5, 10 중 하나여야 합니다."}]} |
| API | S6 | 상세 API 없는 ID → 404 | PASS | HTTP 404 {"statusCode":404,"error":"CLINIC_NOT_FOUND","message":"지점을 찾을 수 없습니다: C99"} |
| WEB | S6 | 상세 페이지 없는 slug → 404 | PASS | HTTP 404 |
| HTML | C01 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C01 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c01, robots=noindex, follow |
| JSON-LD | C01 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C01 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| HTML | C02 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C02 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c02, robots=noindex, follow |
| JSON-LD | C02 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C02 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| HTML | C03 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C03 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c03, robots=noindex, follow |
| JSON-LD | C03 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C03 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| HTML | C04 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C04 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c04, robots=noindex, follow |
| JSON-LD | C04 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C04 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| HTML | C05 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C05 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c05, robots=noindex, follow |
| JSON-LD | C05 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C05 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| HTML | C06 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C06 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c06, robots=noindex, follow |
| JSON-LD | C06 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C06 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| HTML | C07 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C07 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c07, robots=noindex, follow |
| JSON-LD | C07 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C07 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| HTML | C08 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C08 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c08, robots=noindex, follow |
| JSON-LD | C08 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C08 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| HTML | C09 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C09 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c09, robots=noindex, follow |
| JSON-LD | C09 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C09 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| HTML | C10 | 초기 HTML에 주소·진료과·운영시간·주차·FAQ 3개 | PASS | HTTP 200 |
| META | C10 | title·description·canonical·noindex | PASS | canonical=https://upfall-democlinic.vercel.app/clinics/c10, robots=noindex, follow |
| JSON-LD | C10 | MedicalClinic 이름·주소·좌표·시간·URL = 원본 = 화면 | PASS |  |
| LINK | C10 | 내부 링크(목록 + 다른 지점) | PASS | 6개 |
| META | ALL | 상세 10개 title이 모두 다름 | PASS | 10개 |
| HTML | HOME | 목록 페이지 초기 HTML에 10개 지점 링크·검색 폼 | PASS | HTTP 200 |
| META | HOME | 가상기관 고지 + noindex | PASS | X-Robots-Tag: noindex, follow |
| DATA | VERSION | 웹과 API가 같은 원본 데이터 버전 | PASS | web=1.0+2155f886, api=1.0+2155f886 |
| DISCOVERY | sitemap | sitemap.xml = 메인 + 상세 10개 | PASS | 11개 URL |
| DISCOVERY | robots | robots.txt 접근 가능 + Sitemap 경로 | PASS | User-Agent: * ⏎ Allow: / ⏎  ⏎ Sitemap: https://upfall-democlinic.vercel.app/sitemap.xml ⏎  |
| GEO | G1 | 강남점은 평일 몇 시부터 몇 시까지 운영하나요? → 09:00-18:00 | PASS | https://upfall-democlinic.vercel.app/clinics/c01 |
| GEO | G2 | 역삼점은 토요일에도 운영하나요? → 토요일 운영하지 않음 | PASS | https://upfall-democlinic.vercel.app/clinics/c02 |
| GEO | G3 | 선릉점에서 주차할 수 있나요? → 주차 가능 | PASS | https://upfall-democlinic.vercel.app/clinics/c03 |
| GEO | G4 | 삼성점의 진료과는 무엇인가요? → 치과 | PASS | https://upfall-democlinic.vercel.app/clinics/c04 |
| GEO | G5 | 서울역점은 어느 지역에 있나요? → 서울특별시 중구, 과제용 가상 주소 | PASS | https://upfall-democlinic.vercel.app/clinics/c08 |
| VALIDATOR | HTML | W3C Nu: / | SKIP | 검증기 응답 없음 (HTTP 429) |
| VALIDATOR | HTML | W3C Nu: /clinics/c01 | SKIP | 검증기 응답 없음 (HTTP 429) |
| VALIDATOR | HTML | W3C Nu: /clinics/c08 | SKIP | 검증기 응답 없음 (HTTP 429) |
| VALIDATOR | SCHEMA | Schema.org: C01 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |
| VALIDATOR | SCHEMA | Schema.org: C02 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |
| VALIDATOR | SCHEMA | Schema.org: C03 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |
| VALIDATOR | SCHEMA | Schema.org: C04 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |
| VALIDATOR | SCHEMA | Schema.org: C05 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |
| VALIDATOR | SCHEMA | Schema.org: C06 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |
| VALIDATOR | SCHEMA | Schema.org: C07 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |
| VALIDATOR | SCHEMA | Schema.org: C08 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |
| VALIDATOR | SCHEMA | Schema.org: C09 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |
| VALIDATOR | SCHEMA | Schema.org: C10 | SKIP | 검증기 응답 없음 (HTTP 429, 레이트 리밋 가능) |

## GEO 공통 질문: 기준 답과 근거 URL

| ID | 질문 | 기준 답 | 페이지에서 찾은 근거 | 근거 URL |
|---|---|---|---|---|
| G1 | 강남점은 평일 몇 시부터 몇 시까지 운영하나요? | 09:00-18:00 | 평일(월-금) 09:00-18:00, 토요일 09:00-13:00, 일요일 휴무이며 주차가 가능합니다. | https://upfall-democlinic.vercel.app/clinics/c01 |
| G2 | 역삼점은 토요일에도 운영하나요? | 토요일 운영하지 않음 | 기본 정보 지역 서울특별시 강남구 주소 서울특별시 강남구 역삼 가상지점 C02 (실제 주소 아님) 진료과 피부과 주차 주차 불가 (전용 주차 공간 없음) 좌표 위도 37.5006 , 경도 127.0365 (거리 계산용) 운영시간 업폴 데모클리닉 역삼점 (가상) 요일별 운영시간 (한국 시간) 평일 (월-금) 10:00-19:00 토요일 휴무 일요일 휴무 토요일 운영하지 않음 · 한국 시간 기준 자주 묻는 질문 평일 운영시간은 어떻게 되나요? 월요일부터 금요일까지 10:00-19:00입니다. | https://upfall-democlinic.vercel.app/clinics/c02 |
| G3 | 선릉점에서 주차할 수 있나요? | 주차 가능 | 기본 정보 지역 서울특별시 강남구 주소 서울특별시 강남구 선릉 가상지점 C03 (실제 주소 아님) 진료과 내과 주차 주차 가능 좌표 위도 37.5045 , 경도 127.049 (거리 계산용) 운영시간 업폴 데모클리닉 선릉점 (가상) 요일별 운영시간 (한국 시간) 평일 (월-금) 09:00-18:00 토요일 09:00-14:00 일요일 휴무 토요일 운영 (09:00-14:00) · 한국 시간 기준 자주 묻는 질문 평일 운영시간은 어떻게 되나요? 월요일부터 금요일까지 09:00-18:00입니다. | https://upfall-democlinic.vercel.app/clinics/c03 |
| G4 | 삼성점의 진료과는 무엇인가요? | 치과 | 업폴 데모클리닉 삼성점 (가상) - 치과 · 서울특별시 강남구 \| 업폴 데모클리닉 (가상) 본문으로 건너뛰기 과제용 가상 의료기관입니다. | https://upfall-democlinic.vercel.app/clinics/c04 |
| G5 | 서울역점은 어느 지역에 있나요? | 서울특별시 중구, 과제용 가상 주소 | 기본 정보 지역 서울특별시 중구 주소 서울특별시 중구 서울역 가상지점 C08 (실제 주소 아님) 진료과 내과 주차 주차 불가 (전용 주차 공간 없음) 좌표 위도 37.5547 , 경도 126.9707 (거리 계산용) 운영시간 업폴 데모클리닉 서울역점 (가상) 요일별 운영시간 (한국 시간) 평일 (월-금) 08:30-17:30 토요일 09:00-12:00 일요일 휴무 토요일 운영 (09:00-12:00) · 한국 시간 기준 자주 묻는 질문 평일 운영시간은 어떻게 되나요? 월요일부터 금요일까지 08:30-17:30입니다. | https://upfall-democlinic.vercel.app/clinics/c08 |
