-- ═══════════════════════════════════════════════════════════════════════
-- 맹모 · 학원 모아보기 — Supabase 업그레이드 v2 (영수증 인증 후기 + 비공개 통계)
-- Supabase 대시보드 → SQL Editor 에 이 파일 "전체"를 붙여넣고 한 번만 실행하세요.
-- (여러 번 실행해도 안전한 멱등 SQL 입니다.)
--
-- 이 파일이 만드는 것
--   1) public.reviews   : receipt_url (영수증 사진) + approved (운영진 승인) 컬럼
--                         → 새 후기는 approved = false 로 저장되어 승인 전에는 공개되지 않음
--   2) Storage 'receipts' 버킷 (비공개) : 누구나 업로드(insert)만 가능, 읽기(select) 불가
--                         → 영수증 사진은 대시보드(운영자)에서만 확인 가능
--   3) public.search_logs : 검색어·필터·학원 조회 로그 (anon은 insert만, select 불가)
--                         → 성경님만 Table Editor에서 열람
-- ═══════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

-- ═══════════════════════════════════════════════════════════════════════
-- 1. reviews — 영수증 인증 후기 (receipt_url · approved)
-- ═══════════════════════════════════════════════════════════════════════
-- · receipt_url : Storage 'receipts' 버킷에 업로드된 영수증 사진의 경로(URL)
-- · approved    : 운영진 승인 여부. false = 승인 대기(비공개)
--   ※ 기존에 이미 있던 후기는 그대로 공개되도록, 컬럼을 새로 만들 때는 default true로
--     추가한 뒤 곧바로 default false로 바꿉니다. (새 후기부터 승인 대기)
alter table public.reviews add column if not exists receipt_url text;
alter table public.reviews add column if not exists approved boolean not null default true;
alter table public.reviews alter column approved set default false;

create index if not exists reviews_academy_approved_created_idx
  on public.reviews (academy_id, approved, created_at desc);

-- ── reviews 권한 + RLS ───────────────────────────────────────────────
grant usage on schema public to anon, authenticated;
grant select, insert on public.reviews to anon, authenticated;

alter table public.reviews enable row level security;

-- 공개 읽기: 승인된 후기(approved = true)만 보임
drop policy if exists "reviews are publicly readable" on public.reviews;
create policy "reviews are publicly readable"
  on public.reviews for select
  using (approved = true);

-- 작성: 누구나 insert 가능하되, "승인 대기(approved = false)" + "영수증 사진 필수"로만 저장 가능
--       (anon이 approved = true 로 직접 넣어 승인을 우회할 수 없게 막습니다.)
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

-- ═══════════════════════════════════════════════════════════════════════
-- 2. Storage 'receipts' 버킷 — 영수증 사진 (비공개)
--    · anon/authenticated : insert(업로드)만 허용
--    · select(읽기/다운로드) 정책 없음 → 일반 방문자는 사진 주소를 알아도 볼 수 없음
--    · 운영자(성경님)는 Supabase 대시보드 → Storage → receipts 에서 확인
-- ═══════════════════════════════════════════════════════════════════════
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  5242880, -- 5MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'];

-- 업로드만 허용 (같은 이름 덮어쓰기·수정·삭제·읽기 정책은 만들지 않음)
drop policy if exists "receipts: anyone can upload" on storage.objects;
create policy "receipts: anyone can upload"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'receipts');

-- 혹시 예전에 만들어진 receipts 버킷 읽기 정책이 있으면 제거 (사진 유출 방지)
drop policy if exists "receipts: public read" on storage.objects;
drop policy if exists "receipts are publicly readable" on storage.objects;
drop policy if exists "receipts: anyone can read" on storage.objects;

-- ═══════════════════════════════════════════════════════════════════════
-- 3. search_logs — 방문자 검색어·필터·학원 조회 비공개 로그
--    · anon/authenticated : insert만 허용 (select 권한·정책 모두 없음 → 외부 조회 불가)
--    · 성경님은 Supabase 대시보드 → Table Editor → search_logs 에서 열람
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.search_logs (
  id uuid primary key default gen_random_uuid(),
  event_type text not null
    check (event_type in ('search', 'filter', 'view_academy')),           -- 이벤트 종류
  keyword text not null default '' check (char_length(keyword) <= 100),   -- search: 검색어
  filter_type text not null default ''
    check (filter_type in ('', 'zone', 'subject', 'age', 'shuttle')),     -- filter: 필터 종류
  filter_value text not null default '' check (char_length(filter_value) <= 200), -- filter: 선택 값
  academy_id text not null default '' check (char_length(academy_id) <= 40),      -- view_academy
  academy_name text not null default '' check (char_length(academy_name) <= 120), -- view_academy
  created_at timestamptz not null default now()
);

create index if not exists search_logs_event_created_idx
  on public.search_logs (event_type, created_at desc);
create index if not exists search_logs_created_idx
  on public.search_logs (created_at desc);

alter table public.search_logs enable row level security;

-- 일반 방문자(anon/authenticated)는 insert 외 아무 권한도 갖지 않도록 초기화
revoke all on table public.search_logs from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant insert on table public.search_logs to anon, authenticated;

-- insert 정책만 존재. select 정책이 없으므로 anon/authenticated는 어떤 행도 조회할 수 없음.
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

-- ═══════════════════════════════════════════════════════════════════════
-- 📌 성경님 운영 안내 — 영수증 인증 후기 승인하기
-- ═══════════════════════════════════════════════════════════════════════
-- 1) 승인 대기 후기 보기 (Table Editor → reviews 에서 approved 체크박스로 봐도 됩니다)
--      select id, academy_id, rating, headline, content, author_name,
--             receipt_url, created_at
--      from public.reviews
--      where approved = false
--      order by created_at desc;
--
-- 2) 영수증 사진 확인
--      Supabase 대시보드 → 왼쪽 Storage → receipts 버킷
--      (reviews.receipt_url 의 주소 끝 경로가 사진 위치입니다.
--       예: .../receipts/12345/1766...-ab12cd34.jpg → receipts 버킷의 12345 폴더 → 해당 파일)
--      ※ 버킷이 비공개라 일반 방문자에게는 사진이 절대 보이지 않습니다.
--
-- 3) 승인하기 (공개 후기로 전환)
--      update public.reviews set approved = true where id = '후기 uuid';
--    또는 Table Editor → reviews → 해당 행의 approved 체크박스 켜기 → Save
--
-- 4) 승인 취소(다시 비공개로)
--      update public.reviews set approved = false where id = '후기 uuid';
--
-- 5) 특정 학원 후기 한 번에 보기
--      select * from public.reviews where academy_id = '학원 지정번호' order by created_at desc;
--
-- ── 🔒 비공개 통계(search_logs) 보기 — Table Editor → search_logs ──
--   · 많이 검색된 검색어 TOP 20
--       select keyword, count(*) as cnt
--       from public.search_logs where event_type = 'search'
--       group by keyword order by cnt desc limit 20;
--   · 많이 열어본 학원 TOP 20
--       select academy_name, academy_id, count(*) as cnt
--       from public.search_logs where event_type = 'view_academy'
--       group by academy_name, academy_id order by cnt desc limit 20;
--   · 필터 사용 현황
--       select filter_type, filter_value, count(*) as cnt
--       from public.search_logs where event_type = 'filter'
--       group by filter_type, filter_value order by cnt desc limit 30;
--   · 최근 7일 일별 검색 수
--       select date_trunc('day', created_at) as day, count(*) as cnt
--       from public.search_logs where event_type = 'search'
--       group by day order by day desc;
-- ═══════════════════════════════════════════════════════════════════════
