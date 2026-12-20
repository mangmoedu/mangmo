import type { Academy } from './types';

/**
 * 학부모가 실제로 찾는 연령대 분류.
 *
 * 나이스 학원 데이터에는 '대상 연령' 필드가 따로 없어서, 아래 필드를 함께 읽어
 * 학원명·교습계열·교습과정·교습과목·과목별 공식 수강료 라벨에 드러난 연령 표기를 모은다.
 *  - name(학원명), ord(교습계열), course(교습과정), courseList(교습과목), tuition(과목별 수강료 라벨)
 *  - 한 학원이 초등·중등 등 여러 연령을 동시에 가질 수 있다. (다중 매칭)
 *  - 데이터에 연령 단서가 전혀 없는 학원은 비워 둔다. (전체 보기에서만 노출)
 *
 * 8,007곳(대구) 데이터 분포를 기준으로 규칙을 맞췄다.
 *  - 초등/중등/고등 라벨이 실제 데이터에서 가장 흔한 연령 단서 (예: '초등수학A', '중등영어', '고등(수능대비)')
 *  - '유아'는 대부분 교습과정명 '실용외국어(유아/초·중·고)'·'독서실(유아/초·중·고)'에서 나오므로
 *    이 두 공식 교습과정은 유아~고등 전체 범위로 해석한다.
 *  - '파닉스'는 영어 파닉스 단계(유치~초등 저학년)로 보아 미취학·초등에 함께 잡는다.
 *  - '논술'은 독서논술(초·중)이 대부분이라 단독으로는 고등으로 보지 않고,
 *    입시·수리·고등 논술 문맥(입시/대입/고등/수리논술)에서만 고등으로 잡는다.
 *  - '일반' 반은 성인·일반반 문맥일 때만 성인으로 본다. ('고등 일반', '초등영어(일반)' 등은 제외)
 *  - 직업기술(바리스타·미용·간호조무사 등)·인문사회(공무원·편입·고시 등) 계열은
 *    성인 대상 직업·자격 교육이 대부분이라 다른 단서가 없으면 성인으로 기본 분류한다.
 */
export type AgeKey = 'preschool' | 'elementary' | 'middle' | 'high' | 'adult';

/** 필터 값: 'all' = 전체 (아무것도 선택하지 않은 상태) */
export type AgeFilter = AgeKey | 'all';

export interface AgeOption {
  key: AgeKey;
  label: string;
  /** 칩 툴팁·선택 안내에 쓰는 포함 기준 */
  description: string;
  /** 목록 카드·지도의 점 색 */
  dotClass: string;
  /** 카드·상세 배지 색 */
  badgeClass: string;
}

export const AGE_OPTIONS: AgeOption[] = [
  {
    key: 'preschool',
    label: '미취학',
    description: '유아 · 유치 · 5~7세 · 키즈 · 한글 · 파닉스',
    dotClass: 'bg-pink-400',
    badgeClass: 'border-pink-200 bg-pink-50 text-pink-700',
  },
  {
    key: 'elementary',
    label: '초등',
    description: '초등 · 초1~초6 · 예비초 · 아동',
    dotClass: 'bg-amber-500',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  {
    key: 'middle',
    label: '중등',
    description: '중등 · 중학 · 중1~중3 · 예비중 · 내신',
    dotClass: 'bg-sky-500',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  {
    key: 'high',
    label: '고등',
    description: '고등 · 고1~고3 · 수능 · 입시 · 재수 · 진학',
    dotClass: 'bg-violet-500',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-700',
  },
  {
    key: 'adult',
    label: '성인',
    description: '성인 · 일반 · 직장인 · 취미 · 자격증 · 직업기술 · 공무원',
    dotClass: 'bg-emerald-500',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
];

const AGE_BY_KEY = new Map<AgeKey, AgeOption>(AGE_OPTIONS.map((age) => [age.key, age]));

export function ageMeta(key: AgeKey): AgeOption {
  return (
    AGE_BY_KEY.get(key) ?? {
      key,
      label: key,
      description: '',
      dotClass: 'bg-navy-400',
      badgeClass: 'border-navy-200 bg-navy-50 text-navy-700',
    }
  );
}

export function isAgeKey(value: string): value is AgeKey {
  return AGE_BY_KEY.has(value as AgeKey);
}

/** 분류에 필요한 최소 필드 (Academy 전체 객체를 넣어도 됨) */
export type AgeSource = Pick<Academy, 'name' | 'ord' | 'course' | 'courseList' | 'realm' | 'tuition'>;

/** 나이스 공식 교습과정명에 '유아/초·중·고' 범위가 들어 있는 값 */
const ALL_SCHOOL_AGE_COURSES = ['실용외국어(유아/초·중·고)', '독서실(유아/초·중·고)'];

/**
 * 학년·연령 표기가 아닌 나이스 계열/수준 표기.
 *  - 교습계열: 예능(중), 기예(중), 기타(중), 기타(소), 컴퓨터(소) …
 *  - 수준 약어: 초/중급, 중/고급 …
 */
const NON_AGE_PATTERNS: RegExp[] = [
  /(?:기타|예능|기예|인문사회)\(중\)/g,
  /(?:기타|예능|기예|인문사회|컴퓨터)\(소\)/g,
  /[초중고]\s*\/\s*[초중고]?급/g,
];

/* 미취학: 유아·유치·미취학·한글·오감·5~7세 (한 글자 '유'(유,초등)는 hasStandaloneChar로 별도 확인) */
const PRESCHOOL_RE = /유아|유치|미취학|한글|오감|[5-7]세/;
/* 초등: 초등·예비초·유초·초중·8~13세 */
const ELEMENTARY_BASE_RE = /초등|예비초|유초|초중|(?:8|9|1[0-3])세/;
/* 초1~초6 (예능 계열에서는 '초1'이 초급1을 뜻할 수 있어 제외) */
const ELEMENTARY_GRADE_RE = /초\s*[1-6](?![0-9])/;
/* 중등: 중등·중학·예비중·중고 (내신은 별도 문맥 처리) */
const MIDDLE_BASE_RE = /중등|중학|예비중|중고/;
const MIDDLE_GRADE_RE = /중\s*[1-3](?![0-9])/;
/* 고등: 고등·예비고·수능·입시·대입·재수·진학상담지도 등 */
const HIGH_BASE_RE =
  /고등|예비고|수능|입시|대입|진학상담지도|진학지도|수리논술|독학재수|재수생|재수반|재수전문|재수종합|재수기숙|재수관/;
const HIGH_GRADE_RE = /고\s*[1-3](?![0-9])/;
const ADULT_RE =
  /성인|일반인|직장인|주부|취미|자격증|토익|오픽|토플|아이엘츠|편입|공무원|공인중개사/;
/* '일반' 반을 성인으로 보면 안 되는 문맥 (예: '고등 일반', '초등영어(일반)', '일반물리', '일반서비스') */
const GENERAL_EXCLUDE = [
  '초등',
  '중등',
  '고등',
  '영어',
  '수학',
  '과학',
  '국어',
  '사회',
  '물리',
  '화학',
  '생물',
  '역사',
  '한국사',
  '학생',
  '보습',
  '선택',
  '진로',
  '전공',
  '교과',
  '서비스',
  '매일',
];

const HANGUL_RE = /[가-힣]/;

/** 한글에 붙지 않은 한 글자 토큰인지 (예: '수학(초)', '초,중', '초' / '초급'·'초등'은 제외) */
function hasStandaloneChar(text: string, chars: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    if (!chars.includes(text[i])) continue;
    const prev = i > 0 ? text[i - 1] : '';
    const next = i < text.length - 1 ? text[i + 1] : '';
    if (!HANGUL_RE.test(prev) && !HANGUL_RE.test(next)) return true;
  }
  return false;
}

function stripNonAgeText(raw: string): string {
  let text = raw;
  for (const course of ALL_SCHOOL_AGE_COURSES) text = text.split(course).join(' ');
  for (const pattern of NON_AGE_PATTERNS) text = text.replace(pattern, ' ');
  return text;
}

/**
 * 학원 하나를 연령 태그 배열로 분류한다. (다중 매칭, 표시 순서는 AGE_OPTIONS 순)
 * 연령 단서가 없으면 빈 배열을 돌려준다.
 */
export function classifyAcademyAges(academy: AgeSource): AgeKey[] {
  const name = academy.name ?? '';
  const ord = academy.ord ?? '';
  const course = academy.course ?? '';
  const courseList = academy.courseList ?? '';
  const realm = academy.realm ?? '';
  const labels = (academy.tuition ?? []).map((item) => item.label);

  const raw = [name, ord, course, courseList, ...labels].filter(Boolean).join(' ');
  const hasAllSchoolScope = ALL_SCHOOL_AGE_COURSES.some((value) => raw.includes(value));
  const text = stripNonAgeText(raw);
  const isArts = realm === 'art' || realm === 'arts';

  const tags = new Set<AgeKey>();

  // 1) 공식 교습과정이 '유아/초·중·고' 전체 범위인 경우
  if (hasAllSchoolScope) {
    tags.add('preschool');
    tags.add('elementary');
    tags.add('middle');
    tags.add('high');
  }

  // 2) 미취학
  if (PRESCHOOL_RE.test(text) || hasStandaloneChar(text, '유')) tags.add('preschool');
  // '키즈'·'파닉스'는 유치~초등 저학년 문맥이 대부분이라 미취학·초등에 함께 잡는다.
  if (text.includes('키즈') || text.includes('파닉스')) {
    tags.add('preschool');
    tags.add('elementary');
  }

  // 3) 초등 (예능 계열의 '피아노(초)'·'초1' 등은 초급 약어라서 제외한다)
  if (
    ELEMENTARY_BASE_RE.test(text) ||
    (!isArts && (ELEMENTARY_GRADE_RE.test(text) || hasStandaloneChar(text, '초')))
  ) {
    tags.add('elementary');
  }
  if (text.includes('아동')) tags.add('elementary');

  // 4) 중등
  if (
    MIDDLE_BASE_RE.test(text) ||
    (!isArts && (MIDDLE_GRADE_RE.test(text) || hasStandaloneChar(text, '중')))
  ) {
    tags.add('middle');
  }
  // '내신'은 앞에 초등/중등/중학/고등이 붙지 않은 경우 중등·고등 문맥으로 본다.
  for (const match of text.matchAll(/내신/g)) {
    const start = match.index ?? 0;
    const prev = text.slice(Math.max(0, start - 2), start);
    if (!['초등', '중등', '중학', '고등'].some((qualifier) => prev.includes(qualifier))) {
      tags.add('middle');
      tags.add('high');
    }
  }

  // 5) 고등
  if (
    HIGH_BASE_RE.test(text) ||
    (!isArts && (HIGH_GRADE_RE.test(text) || hasStandaloneChar(text, '고')))
  ) {
    tags.add('high');
  }

  // 6) 성인
  if (ADULT_RE.test(text)) tags.add('adult');
  // '일반' 반은 고등/초등 등 다른 대상 표기가 없는 일반반·성인 문맥일 때만 성인으로 본다.
  for (const label of [courseList, ...labels]) {
    if (!label) continue;
    for (const segment of label.split(',')) {
      if (
        /일반(?!인)/.test(segment) &&
        !GENERAL_EXCLUDE.some((keyword) => segment.includes(keyword))
      ) {
        tags.add('adult');
      }
    }
  }

  // 7) 단서가 전혀 없을 때의 계열 기본값
  if (tags.size === 0) {
    // 직업기술(바리스타·미용·간호조무사 등)·인문사회(공무원·편입·고시 등)는 성인 직업·자격 교육이 대부분
    if (realm === 'vocational' || realm === 'humanities') tags.add('adult');
    // 데이터상 독서논술 학원은 초·중 대상이 대부분 (고등 문맥은 위 입시·고등·수리논술 표기로 잡힘)
    else if (text.includes('논술')) {
      tags.add('elementary');
      tags.add('middle');
    }
  }

  return AGE_OPTIONS.filter((age) => tags.has(age.key)).map((age) => age.key);
}

/** 같은 학원 객체는 한 번만 분류하도록 캐시 (목록 8,000여 곳 필터링용) */
const ageCache = new WeakMap<AgeSource, AgeKey[]>();

export function getAcademyAges(academy: AgeSource): AgeKey[] {
  const cached = ageCache.get(academy);
  if (cached) return cached;
  const ages = classifyAcademyAges(academy);
  ageCache.set(academy, ages);
  return ages;
}
