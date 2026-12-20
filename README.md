# 📚 맹모 · 학원 모아보기 (`daegu-hakwon-web`)

성경님의 대구 교육 정보 인스타그램 **[@mangmo_edu(맹모)](https://www.instagram.com/mangmo_edu)** 와 연계되는 정식 웹서비스 프로젝트입니다.
대구를 우선 오픈하되, **전국 확장**(`sido_code` / `sido_name`)을 염두에 둔 구조로 만들었습니다.
향후 **Vercel 무료 호스팅 + Supabase DB + 모바일 웹뷰 앱(iOS/Android)** 래핑으로 이어지는 뼈대입니다.

- **기술 스택**: Next.js 14 (App Router) · TypeScript · Tailwind CSS · Supabase(PostgreSQL) · 카카오맵 JS SDK · 네이버 검색 API · 나이스(NEIS) Open API
- **디자인 톤**: 따뜻한 아이보리/크림 바탕(`#FAF8F5`) + 화이트 카드 + 딥 네이비(`#1E293B`) & 딥 포레스트 그린(포인트)
- **모바일 대응**: 하단 안전 영역(`env(safe-area-inset-bottom)`), 44px 이상 터치 타겟, 반응형 레이아웃

---

## 1. 빠른 시작 (환경변수 없이도 바로 확인)

```bash
cd daegu-hakwon-web
npm install
npm run dev
# http://localhost:3000
```

`.env.local`이 없어도 화면이 바로 뜹니다.
이때는 `src/data/sample-academies.json`(나이스에서 실제로 수집한 대구 학원·교습소 샘플 48곳)이 시드/폴백 데이터로 쓰이고,
상단에 "샘플 데이터 미리보기" 배지가 표시됩니다.

- 후기·제보 작성: Supabase 미연결 상태에서는 **체험 모드**로 이 브라우저(localStorage)에만 임시 저장됩니다.
- 지도 보기: 카카오맵 키가 없으면 안내 패널이 뜨고, 옆의 목록은 그대로 사용할 수 있습니다.

```bash
cp .env.example .env.local   # 값을 채워 넣으세요
npm run typecheck            # TypeScript 검사
npm run lint                 # ESLint
npm run build                # 프로덕션 빌드
```

---

## 2. 환경변수 (`.env.example` 참고)

| 변수 | 필수 | 사용처 | 설명 |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | 선택 | 앱 전체 / API 라우트 | Supabase 프로젝트 URL. 미설정 시 샘플 데이터로 폴백 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 선택 | 앱 전체 / API 라우트 | Supabase anon 키 (RLS 적용, service_role 키는 사용하지 않음) |
| `NEXT_PUBLIC_KAKAO_MAP_KEY` | 선택 | `KakaoMapView.tsx` | 카카오 디벨로퍼스 **JavaScript 키**. 웹 도메인 등록 필요 |
| `KAKAO_REST_API_KEY` | 선택 | `scripts/geocode_kakao.py` | 카카오 **REST API 키** (주소→좌표 변환, 서버 스크립트 전용) |
| `NAVER_CLIENT_ID` | 선택 | `GET /api/naver-reviews` | 네이버 개발자센터 검색 API Client ID |
| `NAVER_CLIENT_SECRET` | 선택 | `GET /api/naver-reviews` | 네이버 개발자센터 검색 API Client Secret |
| `NEIS_API_KEY` | 선택 | `scripts/fetch_neis_daegu.py` | 나이스 교육정보 개방포털 Open API 인증키 |

> Python 스크립트는 실행 시 프로젝트 루트의 `.env.local` / `.env`를 자동으로 읽습니다. (셸 환경변수가 우선)

---

## 3. 폴더 구조

```text
daegu-hakwon-web/
├─ .env.example
├─ README.md
├─ package.json / tsconfig.json / next.config.mjs / tailwind.config.ts / postcss.config.mjs
├─ scripts/
│  ├─ fetch_neis_daegu.py     # 나이스 Open API → data/daegu_academies.json (+ --csv)
│  └─ geocode_kakao.py        # 카카오 Local API 주소→좌표 (체크포인트 재개)
├─ supabase/
│  ├─ schema.sql              # academies · reviews · reports · search_logs + RLS
│  └─ upgrade_v2.sql          # 기존 프로젝트용 업그레이드(영수증 후기 · receipts 버킷 · search_logs)
├─ data/                      # 수집 산출물 저장 위치 (gitignore)
└─ src/
   ├─ app/
   │  ├─ layout.tsx           # <title>맹모 · 학원 모아보기</title>, viewport(viewport-fit=cover)
   │  ├─ page.tsx             # 서버 컴포넌트: getAcademies() → AcademyExplorer
   │  ├─ globals.css
   │  └─ api/
   │     ├─ academies/route.ts       # GET 학원 목록(필터·페이지네이션) — 추후 앱 재사용
   │     ├─ reviews/route.ts         # GET/POST 영수증 인증 자체 학부모 후기
   │     ├─ reports/route.ts         # POST 차량·학원 정보 제보
   │     ├─ track/route.ts           # POST 검색·필터·학원 조회 비공개 로그(search_logs)
   │     └─ naver-reviews/route.ts   # GET 네이버 블로그 후기 검색
   ├─ components/
   │  ├─ Header.tsx                  # 📚 맹모 · 학원 모아보기 / @mangmo_edu 인스타 / 학원·차량 제보
   │  ├─ AcademyExplorer.tsx         # 검색·필터·목록/지도 전환·상세/제보 상태 관리
   │  ├─ AcademyCard.tsx
   │  ├─ KakaoMapView.tsx            # 카카오맵 컴포넌트 (마커·선택 강조·미설정 안내)
   │  ├─ AcademyDetailSheet.tsx      # 상세 시트(수강료 표·전화·차량·후기·네이버 지도/블로그)
   │  ├─ ReviewSection.tsx           # 자체 후기 목록 + 작성 UI (체험 모드 폴백)
   │  ├─ NaverReviews.tsx            # 네이버 블로그 후기 (API 연동)
   │  ├─ ReportModal.tsx             # 학원·차량 제보 모달
   │  ├─ ModalShell.tsx              # 모달 공통(접근성·포커스 트랩·스크롤 잠금)
   │  └─ Icons.tsx
   ├─ data/
   │  └─ sample-academies.json       # 폴백 샘플 48곳 (실제 나이스 데이터)
   └─ lib/
      ├─ types.ts / constants.ts / format.ts / filter.ts
      ├─ academies.ts                # Supabase 조회 + 샘플 폴백 + 행 변환
      ├─ track.ts                    # 방문자 검색·필터·조회 로그 전송(fire-and-forget)
      └─ supabase-server.ts          # API 라우트용 Supabase 클라이언트
```

---

## 4. 데이터 파이프라인

```text
나이스 Open API ──(fetch_neis_daegu.py)──▶ data/daegu_academies.json (+ CSV)
                                                │
카카오 Local API ──(geocode_kakao.py)──────────▶ lat/lng 채움 (체크포인트 재개)
                                                │
                                    Supabase academies 테이블 적재
                                                │
                                    Next.js (Vercel) · 카카오맵 · 네이버 후기
```

### 4-1. 나이스 데이터 수집 — `scripts/fetch_neis_daegu.py`

나이스 교육정보 개방포털에서 인증키를 발급받아 `NEIS_API_KEY`로 넣습니다. (표준 라이브러리만 사용, 추가 설치 불필요)

```bash
export NEIS_API_KEY=발급받은_인증키
python3 scripts/fetch_neis_daegu.py                 # → data/daegu_academies.json
python3 scripts/fetch_neis_daegu.py --csv data/daegu_academies.csv   # Supabase Import용 CSV도 함께
```

- API: `https://open.neis.go.kr/hub/acaInsTiInfo` · `ATPT_OFCDC_SC_CODE=D10`(대구) · `pSize=1000` 페이지 반복 수집
- 정제: 과목별 수강료(`PSNBY_THCC_CNTNT`) 파싱 → `tuition: [{label, price}]`, 주소에서 동·읍·면 추출, 전화번호 정리
- 기본은 **개원** 학원만 저장(`--include-closed`로 폐원 포함), 중복 지정번호는 최신 `LOAD_DTM` 우선
- 전국 확장: `--sido B10 --sido-name 서울특별시` 처럼 시·도교육청 코드만 바꾸면 같은 형식으로 뽑습니다.
- 주요 옵션: `--output`, `--page-size`, `--sleep`(요청 간격), `--max-pages`, `--retries`, `--include-closed`
- 참고: 나이스 API는 요청에 `Accept: application/json` 헤더가 붙으면 HTTP 500을 반환합니다. 스크립트는 `Accept: */*`로 요청합니다.
- `ADMST_ZONE_NM`이 비어 있는 극소수 학원은 도로명 주소에서 구·군을 보완하고, 나이스의 모든 분야(입시·보습, 예능, 국제화 외 종합·직업기술·기예·인문사회·독서실·정보·기타)를 코드로 매핑합니다.
- 출력 필드: `id, name, sidoCode, sidoName, zone, dong, insti, realm, realmLabel, realmOfficial, ord, course, courseList, status, capacity, tuitionOpen, tuition, addrRoad, addrDetail, addrFull, zip, tel, estbl, reg, load, shuttleBus("unknown"), lat(null), lng(null)`

### 4-2. 좌표 변환 — `scripts/geocode_kakao.py`

카카오 디벨로퍼스에서 **REST API 키**를 받아 `KAKAO_REST_API_KEY`로 넣습니다.

```bash
export KAKAO_REST_API_KEY=카카오_REST_API_KEY
python3 scripts/geocode_kakao.py                 # 전체 처리 (기본 data/daegu_academies.json 갱신)
python3 scripts/geocode_kakao.py --limit 50      # 앞 50곳만 테스트
python3 scripts/geocode_kakao.py --retry-failed  # 이전에 못 찾은 학원 재시도
python3 scripts/geocode_kakao.py --force         # 좌표가 있어도 전체 재변환
```

- 1차: 도로명 주소 검색(`/v2/local/search/address.json`) → 2차: 키워드 검색(`/v2/local/search/keyword.json`) 폴백
- **재개 가능한 체크포인트**: 처리 결과를 `data/geocode_checkpoint.json`에 저장 — 중간에 끊겨도 다시 실행하면 건너뛰고 이어서 진행
- 401/403이면 키 오류로 즉시 중단, 429(한도 초과)는 대기 후 재시도
- 좌표는 입력 JSON의 `lat` / `lng`에 채워집니다. (JSON을 건드리지 않고 확인만 하려면 `--output 다른경로.json`)
- 주요 옵션: `--input`, `--output`, `--checkpoint`, `--limit`, `--sleep`, `--save-every`, `--retries`

### 4-3. Supabase 적재

1. [supabase.com](https://supabase.com)에서 무료 프로젝트를 만듭니다.
2. 대시보드 → **SQL Editor** → `supabase/schema.sql` 전체를 붙여넣고 실행합니다.
   - `academies` (학원, `sido_code`/`sido_name`/`shuttle_bus`/`lat`/`lng`/`tuition_items` JSONB 등)
   - `reviews` (자체 학부모 후기: 별점·한줄평·내용·작성일)
   - `reports` (차량 운행 여부/학원 정보 제보)
   - RLS 정책: 누구나 읽기(academies, 승인된 reviews), 후기·제보·조회로그는 누구나 insert (그 외 읽기/수정은 대시보드에서)
   - **이미 예전 `schema.sql`을 실행한 프로젝트**라면 `supabase/upgrade_v2.sql`을 한 번 더 실행하세요.
     (`reviews.receipt_url`·`approved` 추가, 비공개 Storage `receipts` 버킷, `search_logs` 테이블)
   - 후기 승인: Table Editor → `reviews` → `approved` 체크 또는 `update public.reviews set approved = true where id = '후기 uuid';`
3. 데이터 넣기 — `fetch_neis_daegu.py --csv data/daegu_academies.csv`로 만든 CSV(헤더가 `academies` 컬럼명과 동일)를
   **Table Editor → academies → Import data from CSV**로 올립니다. (좌표까지 포함하려면 geocode 후 CSV 생성)
4. 대시보드 → **Project Settings → API**에서 URL과 `anon public` 키를 복사해 `.env.local`(및 Vercel 환경변수)에 넣습니다.

> 차량 제보를 학원 정보에 반영할 때(운영자 수동): `update public.academies set shuttle_bus = 'yes' where id = '9798';`

---

## 5. Vercel 배포 절차

1. 이 프로젝트를 GitHub 저장소에 푸시합니다.
   - 이 폴더가 저장소의 하위 폴더라면 Vercel 프로젝트의 **Root Directory**를 `daegu-hakwon-web`으로 지정합니다.
2. [vercel.com](https://vercel.com) → **Add New → Project** → 저장소 Import.
3. Framework Preset: **Next.js** (Build: `npm run build`, Install: `npm install`) 그대로 두고 진행합니다.
4. **Environment Variables**에 `.env.local`에 채운 값을 그대로 등록합니다.
   - `NEXT_PUBLIC_*` 변수는 빌드 시점에 포함되므로 **값을 바꾸면 재배포**해야 합니다.
5. Deploy 후 발급된 도메인(예: `https://daegu-hakwon.vercel.app`)을
   - **카카오 디벨로퍼스** → 내 애플리케이션 → 플랫폼 → Web → 사이트 도메인에 추가
   - **네이버 개발자센터** → 애플리케이션 → 사용 API(검색) → 서비스 URL
   에 등록합니다.
6. SQL/데이터 갱신은 Supabase 대시보드에서 하면 되고, 코드만 바꿀 때는 GitHub 푸시로 자동 재배포됩니다.

### 모바일 웹뷰 앱 래핑 메모

- 이 웹은 iOS/Android **WebView 래퍼(Capacitor 등)** 안에서 동작한다고 가정해 만들었습니다.
  - `viewport-fit=cover` + `env(safe-area-inset-bottom)`로 홈 인디케이터 영역을 피합니다.
  - 모든 버튼·칩·입력의 터치 타겟은 44px 이상입니다.
  - 앱 WebView에서 카카오맵을 쓰려면 카카오 플랫폼 도메인에 앱에 설정한 도메인(`https://<도메인>`)을 등록하세요.
- `tel:` 링크(전화 걸기)는 WebView 앱에서 외부 앱 호출 권한을 주면 그대로 동작합니다.

---

## 6. 화면 기능 & API

### 화면

- **상단 헤더**: `📚 맹모 · 학원 모아보기` · 서브 카피 · `@mangmo_edu 인스타` 링크 · `학원·차량 제보` 버튼
- **검색**: 학원명·과목·주소·구·군·분야 등을 공백 단위 실시간 검색 (예: `수성구 피아노`)
- **필터**: 구·군 / 분야(입시·보습·예능·국제화) / 차량(전체·운행·운행 안 함·미확인)
- **목록 보기 ↔ 지도 보기**: 카카오맵 마커 클릭(또는 옆 목록 클릭) → 상세 시트
- **상세 시트**: 분야·구분·상태·차량 배지, 주소, 전화 걸기(`tel:`), 공식 수강료 표, 학원 정보(정원·설립일·데이터 기준일 등), 차량 운행 상태 + 제보 버튼, 자체 후기 목록·작성(영수증 사진 필수 → 운영진 승인 후 게시, 공개 후기엔 `영수증 인증` 배지), 네이버 지도 후기 링크, 네이버 블로그 후기 검색
- **방문 통계**: Vercel Analytics(`@vercel/analytics`)로 방문자 수 집계 + 검색어·필터·학원 조회는 `search_logs`에 비공개 기록(일반 방문자는 조회 불가, Supabase Table Editor에서만 열람)
- **제보 모달**: 제보 유형(차량 운행 여부 / 학원 정보 수정 / 새 학원 제보), 학원명, 구·군, 차량 여부, 내용, 연락처(선택)

### API 라우트

| 라우트 | 메서드 | 설명 |
| --- | --- | --- |
| `/api/reviews?academyId=` | GET | 자체 후기 목록. Supabase 미설정 시 `{configured:false, items:[]}` |
| `/api/reviews` | POST | 영수증 인증 후기 접수 (multipart/form-data: `academyId, rating(1~5), headline, content, authorName, receipt` 이미지 5MB 이하) → `receipts` 버킷 업로드 후 `approved=false`로 저장 |
| `/api/reports` | POST | 제보 (`reportType: shuttle_bus\|info_fix\|new_academy, academyName, zone, shuttleBus, content, contact`) |
| `/api/track` | POST | 비공개 통계 로그 (`event: search\|filter\|view_academy` → `search_logs` insert 전용) |
| `/api/naver-reviews?name=&zone=` | GET | 네이버 블로그 검색 API 상위 5건. 미설정 시 `{configured:false, items:[], blogSearchUrl}` |
| `/api/academies?q=&zone=&realm=&shuttle=&limit=&offset=` | GET | 학원 목록(필터·페이지네이션) — 추후 앱에서 재사용 |

---

## 7. 검증 & 알려진 한계

- `npm run typecheck`, `npm run lint`, `npm run build`로 검증합니다.
- 이 뼈대에는 Supabase 환경변수·외부 API 키가 비어 있어도 화면이 샘플 데이터(48곳)로 동작하도록 폴백이 들어 있습니다.
  - 샘플 데이터에는 좌표·차량 정보가 없어 지도에는 마커가 표시되지 않고, 차량 상태는 모두 "미확인"으로 표시됩니다.
  - 실제 전체 데이터 연결 후에는 `getAcademies()`가 Supabase에서 전체를 읽어오고, 검색·필터는 클라이언트에서 처리합니다.
    (전체 8,000곳 규모에서 목록은 60곳씩 "더 보기"로 나눠 렌더링하지만, 추후 서버 사이드 검색·페이지네이션으로의 전환이 좋습니다 — `/api/academies`가 그 기반입니다.)
- 후기·제보 수정/삭제·모더레이션(운영자 화면)과 스팸 방지(rate limit)는 다음 단계입니다.
- 데이터 출처: [나이스 교육정보 개방포털](https://open.neis.go.kr) · 대구광역시교육청
