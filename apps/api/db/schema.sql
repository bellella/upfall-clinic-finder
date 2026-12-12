-- 업폴 데모클리닉 스키마 (PostgreSQL 15+, Neon)
-- 여러 번 실행해도 안전하다(IF NOT EXISTS). 적용: npm run db:migrate -w api

-- 데이터셋 정보(버전·고지문). 행은 항상 1개.
CREATE TABLE IF NOT EXISTS dataset_meta (
  id        smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  version   text NOT NULL,
  notice    text NOT NULL,
  timezone  text NOT NULL
);

-- 검색 기준 위치 (강남·서울역·홍대)
CREATE TABLE IF NOT EXISTS presets (
  id          text PRIMARY KEY,
  label       text NOT NULL,
  latitude    double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude   double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  sort_order  integer NOT NULL
);

-- 지점. 운영시간은 요일 묶음별 열로 둔다(평일·토·일). 휴무면 두 열 모두 NULL.
CREATE TABLE IF NOT EXISTS clinics (
  id               text PRIMARY KEY CHECK (id ~ '^C[0-9]{2,}$'),
  slug             text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name             text NOT NULL,
  country          text NOT NULL,
  city             text NOT NULL,
  district         text NOT NULL,
  address_display  text NOT NULL,
  latitude         double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude        double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  specialty        text NOT NULL,
  weekday_opens    time,
  weekday_closes   time,
  saturday_opens   time,
  saturday_closes  time,
  sunday_opens     time,
  sunday_closes    time,
  parking          boolean NOT NULL,
  source           text NOT NULL,
  updated_at       date NOT NULL,
  CHECK ((weekday_opens IS NULL) = (weekday_closes IS NULL)),
  CHECK ((saturday_opens IS NULL) = (saturday_closes IS NULL)),
  CHECK ((sunday_opens IS NULL) = (sunday_closes IS NULL))
);
CREATE INDEX IF NOT EXISTS clinics_specialty_idx ON clinics (specialty);

-- 지점별 안내 FAQ. 과제 요구에 따라 지점마다 정확히 3개(position 1~3)여야 한다.
-- 행 단위 CHECK로는 "개수"를 강제할 수 없어서, 개수 검사는 db:change가 같은 트랜잭션 끝에서 한다(scripts/db.mjs FAQ_COUNT_GUARD).
-- 3개가 아니면 API의 데이터 검사(parseDataset)가 실패해 모든 응답이 500이 되기 때문이다.
CREATE TABLE IF NOT EXISTS clinic_faqs (
  clinic_id  text NOT NULL REFERENCES clinics (id) ON DELETE CASCADE,
  position   smallint NOT NULL CHECK (position BETWEEN 1 AND 3),
  question   text NOT NULL,
  answer     text NOT NULL,
  PRIMARY KEY (clinic_id, position)
);
