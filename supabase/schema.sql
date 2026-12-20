-- ═══════════════════════════════════════════════════════════════════════
-- 맹모 · 학원 모아보기 — Supabase 스키마
-- Supabase 대시보드 → SQL Editor 에서 이 파일 전체를 실행하세요.
-- 대구 우선, 전국 확장(sido_code / sido_name)을 염두에 둔 구조입니다.
-- ═══════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

-- ───────────────────────────────────────────────────────────────────────
-- 1. academies — 학원·교습소 (나이스 교육정보 개방포털 acaInsTiInfo 기반)
--    scripts/fetch_neis_daegu.py → data/daegu_academies.json (또는 --csv) 로 적재
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.academies (
  id text primary key,                                 -- 나이스 학원 지정번호 (ACA_ASNUM)
  name text not null,                                  -- 학원명 (ACA_NM)

  -- 전국 확장 대비 시·도 정보
  sido_code text not null default 'D10',               -- 시·도교육청 코드 (ATPT_OFCDC_SC_CODE)
  sido_name text not null default '대구광역시',         -- 시·도 표시명 (ATPT_OFCDC_SC_NM)

  zone text not null default '',                       -- 구·군 (ADMST_ZONE_NM)
  dong text not null default '',                       -- 동·읍·면 (주소에서 추출)

  insti text not null default '',                      -- 구분: 학원 | 교습소 (ACA_INSTI_SC_NM)
  realm text not null default '',                      -- 분야 코드: exam | art | intl
  realm_label text not null default '',                -- 분야 표시명: 입시·보습 | 예능 | 국제화
  realm_official text not null default '',             -- 나이스 원문 분야 (REALM_SC_NM)
  ord text not null default '',                        -- 교습계열 (LE_ORD_NM)
  course text not null default '',                     -- 교습과정 (LE_CRSE_NM)
  course_list text not null default '',                -- 교습과목 (LE_CRSE_LIST_NM)

  status text not null default '개원',                 -- 등록상태 (REG_STTUS_NM)
  capacity integer,                                    -- 정원 (TOFOR_SMTOT)
  tuition_open boolean not null default false,         -- 수강료 공개 여부 (THCC_OTHBC_YN)
  tuition_items jsonb not null default '[]'::jsonb,    -- 과목별 공식 수강료 [{"label":"중등","price":250000}, ...]

  addr_road text not null default '',                  -- 도로명 주소 (FA_RDNMA)
  addr_detail text not null default '',                -- 상세주소 (FA_RDNDA)
  addr_full text not null default '',                  -- 전체 주소
  zip text not null default '',                        -- 우편번호 (FA_RDNZC)
  tel text,                                            -- 전화번호 (FA_TELNO)

  estbl_ymd text not null default '',                  -- 설립일 YYYYMMDD (ESTBL_YMD)
  reg_ymd text not null default '',                    -- 등록일 YYYYMMDD (REG_YMD)
  load_dtm text not null default '',                   -- 나이스 데이터 기준일 YYYYMMDD (LOAD_DTM)

  -- 맹모 자체 관리 필드
  shuttle_bus text not null default 'unknown'
    check (shuttle_bus in ('unknown', 'yes', 'no')),   -- 차량(셔틀) 운행 여부
  lat double precision,                                -- 위도 (scripts/geocode_kakao.py)
  lng double precision,                                -- 경도 (scripts/geocode_kakao.py)

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists academies_sido_zone_idx on public.academies (sido_code, zone);
create index if not exists academies_realm_idx on public.academies (realm);
create index if not exists academies_shuttle_idx on public.academies (shuttle_bus);
create index if not exists academies_name_idx on public.academies (name);

-- 선택: 이름 부분 검색이 많아지면 pg_trgm 인덱스를 추가하세요.
-- create extension if not exists pg_trgm;
-- create index if not exists academies_name_trgm_idx on public.academies using gin (name gin_trgm_ops);

-- ───────────────────────────────────────────────────────────────────────
-- 2. reviews — 맹모 자체 학부모 후기 (별점 · 한줄평 · 내용 · 작성일)
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  academy_id text not null references public.academies(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),                 -- 별점 1~5
  headline text not null check (char_length(headline) between 1 and 80),   -- 한줄평
  content text not null default '' check (char_length(content) <= 2000),   -- 내용
  author_name text not null default '학부모' check (char_length(author_name) <= 30),
  receipt_url text,                                                        -- 영수증 사진 (Storage 'receipts' 버킷 경로/URL)
  approved boolean not null default false,                                 -- 운영진 승인 여부 (false = 승인 전 비공개)
  created_at timestamptz not null default now()                            -- 작성일
);

create index if not exists reviews_academy_created_idx
  on public.reviews (academy_id, created_at desc);
create index if not exists reviews_academy_approved_created_idx
  on public.reviews (academy_id, approved, created_at desc);

-- ───────────────────────────────────────────────────────────────────────
-- 3. reports — 차량 운행 여부 / 학원 정보 제보
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  academy_id text references public.academies(id) on delete set null,      -- 해당 학원(있으면)
  academy_name text not null default '',                                   -- 제보 대상 학원명
  zone text not null default '',                                           -- 구·군
  report_type text not null default 'shuttle_bus'
    check (report_type in ('shuttle_bus', 'info_fix', 'new_academy')),     -- 차량 | 정보 수정 | 새 학원
  shuttle_bus text not null default 'unknown'
    check (shuttle_bus in ('unknown', 'yes', 'no')),                       -- 제보된 차량 운행 여부
  content text not null check (char_length(content) between 2 and 2000),   -- 제보 내용
  contact text not null default '' check (char_length(contact) <= 100),    -- (선택) 연락처
  status text not null default 'pending'
    check (status in ('pending', 'reviewed', 'accepted', 'rejected')),     -- 운영자 검토 상태
  created_at timestamptz not null default now()
);

create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
create index if not exists reports_academy_idx on public.reports (academy_id);

-- ───────────────────────────────────────────────────────────────────────
-- 3-1. search_logs — 방문자 검색·필터·학원 조회 비공개 로그
--      anon은 insert만 가능(select 권한·정책 없음) → 대시보드 Table Editor에서만 열람
-- ───────────────────────────────────────────────────────────────────────
create table if not exists public.search_logs (
  id uuid primary key default gen_random_uuid(),
  event_type text not null
    check (event_type in ('search', 'filter', 'view_academy')),           -- search | filter | view_academy
  keyword text not null default '' check (char_length(keyword) <= 100),
  filter_type text not null default ''
    check (filter_type in ('', 'zone', 'subject', 'age', 'shuttle')),
  filter_value text not null default '' check (char_length(filter_value) <= 200),
  academy_id text not null default '' check (char_length(academy_id) <= 40),
  academy_name text not null default '' check (char_length(academy_name) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists search_logs_event_created_idx
  on public.search_logs (event_type, created_at desc);
create index if not exists search_logs_created_idx
  on public.search_logs (created_at desc);

-- ───────────────────────────────────────────────────────────────────────
-- 4. updated_at 자동 갱신 트리거
-- ───────────────────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists academies_set_updated_at on public.academies;
create trigger academies_set_updated_at
  before update on public.academies
  for each row execute function public.set_updated_at();

-- ───────────────────────────────────────────────────────────────────────
-- 5. 권한 + RLS (Row Level Security)
--    서비스 라우트는 anon 키로만 동작합니다. (service_role 키는 앱에서 사용하지 않음)
-- ───────────────────────────────────────────────────────────────────────
alter table public.academies enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;
alter table public.search_logs enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.academies to anon, authenticated;
grant select, insert on public.reviews to anon, authenticated;
grant insert on public.reports to anon, authenticated;
revoke all on table public.search_logs from anon, authenticated;
grant insert on table public.search_logs to anon, authenticated;

-- academies: 누구나 읽기 (쓰기는 대시보드/서비스 롤에서만 — 별도 정책 없음)
drop policy if exists "academies are publicly readable" on public.academies;
create policy "academies are publicly readable"
  on public.academies for select
  using (true);

-- reviews: 승인된 후기만 누구나 읽기 + 영수증 첨부 후 작성(insert, 승인 대기 상태로만)
drop policy if exists "reviews are publicly readable" on public.reviews;
create policy "reviews are publicly readable"
  on public.reviews for select
  using (approved = true);

drop policy if exists "anyone can write a review" on public.reviews;
create policy "anyone can write a review"
  on public.reviews for insert
  to anon, authenticated
  with check (
    approved = false
    and receipt_url is not null
    and char_length(receipt_url) between 1 and 600
    and rating between 1 and 5
    and char_length(headline) between 1 and 80
    and char_length(content) <= 2000
    and char_length(author_name) <= 30
  );

-- reports: 누구나 제보(insert)만 가능, 읽기는 대시보드에서 (별도 select 정책 없음)
drop policy if exists "anyone can submit a report" on public.reports;
create policy "anyone can submit a report"
  on public.reports for insert
  to anon, authenticated
  with check (
    report_type in ('shuttle_bus', 'info_fix', 'new_academy')
    and shuttle_bus in ('unknown', 'yes', 'no')
    and char_length(content) between 2 and 2000
    and char_length(contact) <= 100
  );

-- search_logs: 누구나 로그(insert)만 가능, 읽기는 대시보드에서 (select 정책 없음)
drop policy if exists "anyone can log search events" on public.search_logs;
create policy "anyone can log search events"
  on public.search_logs for insert
  to anon, authenticated
  with check (
    event_type in ('search', 'filter', 'view_academy')
    and char_length(keyword) <= 100
    and filter_type in ('', 'zone', 'subject', 'age', 'shuttle')
    and char_length(filter_value) <= 200
    and char_length(academy_id) <= 40
    and char_length(academy_name) <= 120
  );

-- ───────────────────────────────────────────────────────────────────────
-- 5-1. Storage 'receipts' 버킷 — 영수증 사진 (비공개)
--      anon/authenticated는 업로드(insert)만 가능, 읽기(select) 정책 없음
--      → 운영자는 대시보드 Storage → receipts 에서만 확인
-- ───────────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'];

drop policy if exists "receipts: anyone can upload" on storage.objects;
create policy "receipts: anyone can upload"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'receipts');

-- ───────────────────────────────────────────────────────────────────────
-- 6. (참고) 운영자 수동 작업 예시
--    · 차량 제보 반영: update public.academies set shuttle_bus = 'yes' where id = '9798';
--    · 후기 승인    : update public.reviews set approved = true where id = '후기 uuid';
--    · 승인 대기 목록: select id, academy_id, headline, receipt_url, created_at
--                       from public.reviews where approved = false order by created_at desc;
--    · 비공개 통계   : Table Editor → search_logs
-- ───────────────────────────────────────────────────────────────────────
