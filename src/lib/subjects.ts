import type { Academy } from './types';

/**
 * 학부모가 실제로 찾는 과목 단위 분류.
 * 나이스 대분류(입시·보습 / 예능 / 국제화 …) 대신 학원명·교습과정·교습과목을 함께 읽어
 * 한 학원에 여러 과목 태그(예: 국어 + 논술, 수학 + 과학)를 붙인다.
 */
export type SubjectKey =
  | 'korean'
  | 'english'
  | 'math'
  | 'science'
  | 'social'
  | 'essay'
  | 'music'
  | 'art'
  | 'pe'
  | 'coding'
  | 'study'
  | 'etc';

/** 필터 값: 'all' = 전체 */
export type SubjectFilter = SubjectKey | 'all';

export interface SubjectOption {
  key: SubjectKey;
  label: string;
  /** 칩 툴팁·선택 안내에 쓰는 포함 기준 */
  description: string;
  /** 목록 카드·지도의 점 색 */
  dotClass: string;
  /** 카드·상세 배지 색 */
  badgeClass: string;
}

export const SUBJECT_OPTIONS: SubjectOption[] = [
  {
    key: 'korean',
    label: '국어',
    description: '국어 · 문학 · 비문학',
    dotClass: 'bg-rose-500',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  {
    key: 'english',
    label: '영어',
    description: '영어 · 파닉스 · 어학원',
    dotClass: 'bg-teal-500',
    badgeClass: 'border-teal-200 bg-teal-50 text-teal-700',
  },
  {
    key: 'math',
    label: '수학',
    description: '수학 · 연산 · 사고력 수학',
    dotClass: 'bg-sky-500',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  {
    key: 'science',
    label: '과학',
    description: '과학 · 물리 · 화학 · 생물',
    dotClass: 'bg-emerald-500',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  {
    key: 'social',
    label: '사회·한국사',
    description: '사회 · 역사 · 한국사',
    dotClass: 'bg-amber-500',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  {
    key: 'essay',
    label: '논술',
    description: '논술 · 독서논술 · 글쓰기 · 토론',
    dotClass: 'bg-violet-500',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-700',
  },
  {
    key: 'music',
    label: '피아노·음악',
    description: '피아노 · 바이올린 · 성악 · 실용음악',
    dotClass: 'bg-fuchsia-500',
    badgeClass: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700',
  },
  {
    key: 'art',
    label: '미술',
    description: '미술 · 만화 · 웹툰 · 드로잉',
    dotClass: 'bg-pink-500',
    badgeClass: 'border-pink-200 bg-pink-50 text-pink-700',
  },
  {
    key: 'pe',
    label: '체육·무용',
    description: '태권도 · 무용 · 발레 · 댄스',
    dotClass: 'bg-orange-500',
    badgeClass: 'border-orange-200 bg-orange-50 text-orange-700',
  },
  {
    key: 'coding',
    label: '코딩·컴퓨터',
    description: '코딩 · 컴퓨터 · 로봇',
    dotClass: 'bg-cyan-500',
    badgeClass: 'border-cyan-200 bg-cyan-50 text-cyan-700',
  },
  {
    key: 'study',
    label: '독서실·스터디',
    description: '독서실 · 스터디카페',
    dotClass: 'bg-lime-500',
    badgeClass: 'border-lime-200 bg-lime-50 text-lime-700',
  },
  {
    key: 'etc',
    label: '기타',
    description: '직업 · 자격증 · 성인 · 분류 외 학원',
    dotClass: 'bg-navy-400',
    badgeClass: 'border-navy-200 bg-navy-50 text-navy-700',
  },
];

const SUBJECT_BY_KEY = new Map<SubjectKey, SubjectOption>(
  SUBJECT_OPTIONS.map((subject) => [subject.key, subject]),
);

export function subjectMeta(key: SubjectKey): SubjectOption {
  return (
    SUBJECT_BY_KEY.get(key) ?? {
      key,
      label: key,
      description: '',
      dotClass: 'bg-navy-400',
      badgeClass: 'border-navy-200 bg-navy-50 text-navy-700',
    }
  );
}

export function isSubjectKey(value: string): value is SubjectKey {
  return SUBJECT_BY_KEY.has(value as SubjectKey);
}

/** 분류에 필요한 최소 필드 (Academy 전체 객체를 넣어도 됨) */
export type SubjectSource = Pick<Academy, 'name' | 'course' | 'courseList' | 'realm' | 'realmLabel'>;

/** 외국어 계열 학원이 영어가 아닌 언어를 가르치는지 판별 */
const OTHER_LANGUAGE = /(중국어|일본어|스페인어|프랑스어|독일어|러시아어|아랍어|한문|한자)/;

function includesAny(text: string, terms: readonly string[]): boolean {
  return terms.some((term) => text.includes(term));
}

/* 과목별 키워드 — 8,007곳 데이터의 학원명·교습과정·교습과목 분포를 보고 맞춘 목록 */
const KOREAN_TERMS = ['국어', '국문학', '현대문학', '고전문학', '비문학', '화법', '언어와매체', '한국어'];
const ENGLISH_TERMS = ['영어', 'english', '잉글', '파닉스', '토익', '토플', '텝스', '아이엘츠', '오픽'];
const MATH_TERMS = [
  '수학',
  '매쓰',
  'math',
  '연산',
  '주산',
  '암산',
  '시매쓰',
  '셜대',
  '소마',
  '기탄사고력',
  '와이즈만',
];
const SCIENCE_TERMS = ['과학', '생물', '생명과학', '지구과학', '천문', '사이언스', 'science', '와이즈만'];
const SOCIAL_TERMS = ['사회', '한국사', '역사', '지리', '세계사', '사탐', '윤리', '도덕'];
const ESSAY_TERMS = [
  '논술',
  '토론',
  '글쓰기',
  '독서',
  '문예창작',
  '리드인',
  '책나무',
  '솔루니',
  '리딩오션',
  '플라톤',
];
const MUSIC_TERMS = [
  '음악',
  '피아노',
  'piano',
  '뮤직',
  'music',
  '성악',
  '보컬',
  '바이올린',
  '첼로',
  '비올라',
  '플루트',
  '클라리넷',
  '오보에',
  '드럼',
  '색소폰',
  '우쿨렐레',
  '국악',
  '가야금',
  '해금',
  '판소리',
  '오카리나',
  '트럼펫',
  '호른',
  '하프',
  '리코더',
  '바이엘',
  '체르니',
  '아코디언',
  '작곡',
  '뮤지션',
  '보이스',
];
const ART_TERMS = [
  '미술',
  '드로잉',
  '소묘',
  '데생',
  '만화',
  '웹툰',
  '애니포스',
  '애니인트로',
  '조소',
  '수채화',
  '유화',
  '일러스트',
  '캐리커처',
];
const PE_TERMS = [
  '무용',
  '발레',
  '댄스',
  '스포츠',
  '태권',
  '합기도',
  '검도',
  '체육',
  '체조',
  '축구',
  '농구',
  '야구',
  '골프',
  '배드민턴',
  '테니스',
  '스케이트',
  '인라인',
  '요가',
  '필라테스',
  '줄넘기',
  '무술',
  '복싱',
  '주짓수',
  '클라이밍',
  '승마',
  '치어리딩',
];
const CODING_TERMS = [
  '코딩',
  '컴퓨터',
  '로봇',
  '프로그래밍',
  '소프트웨어',
  '인공지능',
  '정보처리',
  '통신기기',
  '인터넷',
  '게임학원',
  '게임그래픽',
  '게임개발',
  '게임제작',
  '3d',
  '앱개발',
  '웹개발',
];
const STUDY_TERMS = ['독서실', '스터디카페', '스터디룸', '자습실'];

/**
 * 학원 하나를 과목 태그 배열로 분류한다. (다중 매칭, 표시 순서는 SUBJECT_OPTIONS 순)
 * 어느 과목에도 해당하지 않으면 ['etc']를 돌려준다.
 */
export function classifyAcademySubjects(academy: SubjectSource): SubjectKey[] {
  const name = (academy.name ?? '').toLowerCase();
  const course = (academy.course ?? '').toLowerCase();
  const courseList = (academy.courseList ?? '').toLowerCase();
  const realm = academy.realm ?? '';
  const realmLabel = academy.realmLabel ?? '';

  const raw = `${name} ${courseList} ${course}`;
  // '책나무용산'처럼 브랜드·지명에 다른 과목 글자가 겹쳐 보이는 경우를 걷어 낸다.
  const text = raw.replace(/책나무/g, ' ');
  // '외국어' 속 '국어'를 국어 과목으로 오인하지 않는다.
  const sansForeign = text.replace(/외국어/g, ' ');
  // '독서실' 속 '독서'를 논술(독서논술)로 오인하지 않는다.
  const essayText = raw.replace(/독서실/g, ' ');

  const tags = new Set<SubjectKey>();

  // 국어: 국어 · 문학 · 비문학 등 ('전문학원', '경문학원', '인문학' 오인 방지)
  if (
    includesAny(sansForeign, KOREAN_TERMS) ||
    /문학(?!원)/.test(sansForeign.replace(/인문학/g, ' '))
  ) {
    tags.add('korean');
  }

  // 영어: 영어권 학원명 + 국제화·실용외국어 계열(중국어·일본어 등 제2외국어는 제외)
  const hasOtherLanguage = OTHER_LANGUAGE.test(raw);
  if (
    includesAny(text, ENGLISH_TERMS) ||
    (!hasOtherLanguage &&
      (includesAny(text, ['실용외국어', '어학(성인)']) ||
        text.includes('외국어') ||
        realm === 'intl' ||
        realmLabel === '국제화'))
  ) {
    tags.add('english');
  }

  if (includesAny(text, MATH_TERMS) || /셈(?!터|틀)/.test(text)) tags.add('math');
  if (includesAny(text, SCIENCE_TERMS) || /화학(?!원)/.test(text)) tags.add('science');
  if (includesAny(text, SOCIAL_TERMS)) tags.add('social');
  if (includesAny(essayText, ESSAY_TERMS)) tags.add('essay');
  if (includesAny(text, MUSIC_TERMS)) tags.add('music');
  // 예능 계열 학원명의 '기타'는 악기(통기타·베이스기타 등)로 본다. ('기타(소)' 같은 etc. 표기와 구분)
  if (name.includes('기타') && (realm === 'art' || realm === 'arts')) tags.add('music');
  if (includesAny(text, ART_TERMS)) tags.add('art');
  if (includesAny(text, PE_TERMS) || /수영(?!어)/.test(text)) tags.add('pe');
  if (includesAny(text, CODING_TERMS)) tags.add('coding');
  if (
    includesAny(text, STUDY_TERMS) ||
    course.startsWith('독서실') ||
    realmLabel === '독서실'
  ) {
    tags.add('study');
  }

  // 나이스 교습과정(LE_CRSE_NM)은 예능·기예·컴퓨터 계열에서 가장 정확한 단서다.
  if (course === '음악' || course === '실용음악' || course === '실용음악(성악)' || course === '국악') {
    tags.add('music');
  }
  if (course === '미술' || course === '만화') tags.add('art');
  if (course === '무용' || course === '댄스' || course.startsWith('무용')) tags.add('pe');
  if (course.startsWith('컴퓨터') || course === '정보' || course === '로봇') tags.add('coding');

  // 독서실은 독서(논술)가 아니라 독서실·스터디로만 분류한다. (단 독서논술·토론·글쓰기 병행 학원은 논술 유지)
  if (tags.has('study') && !includesAny(text, ['논술', '토론', '글쓰기'])) tags.delete('essay');

  if (tags.size === 0) tags.add('etc');

  // 화면 표시 순서(SUBJECT_OPTIONS 순)로 정렬해 돌려준다.
  return SUBJECT_OPTIONS.filter((subject) => tags.has(subject.key)).map((subject) => subject.key);
}

/** 같은 학원 객체는 한 번만 분류하도록 캐시 (목록 8,000여 곳 필터링용) */
const subjectCache = new WeakMap<SubjectSource, SubjectKey[]>();

export function getAcademySubjects(academy: SubjectSource): SubjectKey[] {
  const cached = subjectCache.get(academy);
  if (cached) return cached;
  const subjects = classifyAcademySubjects(academy);
  subjectCache.set(academy, subjects);
  return subjects;
}
