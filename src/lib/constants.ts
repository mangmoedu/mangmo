import type { ReportType, ShuttleStatus } from './types';

export const INSTAGRAM_URL = 'https://www.instagram.com/mangmo_edu';

export const BRAND = {
  title: '📚 맹모 · 학원 모아보기',
  pageTitle: '맹모 · 학원 모아보기',
  subtitle: '대구 교육 정보 큐레이션 · 수성구 맹모가 모은 전국 학원·수강료·후기 (대구 우선 오픈)',
  description:
    '수성구 맹모가 큐레이션하는 학원·수강료·후기 모아보기. 대구 전 지역 학원·교습소의 공식 수강료, 위치, 차량 운행 정보와 학부모 후기를 한곳에서 확인하세요.',
} as const;

/** 대구 구·군 표시 순서 (그 외 지역은 데이터에 나타난 순서대로 뒤에 붙음) */
export const DAEGU_ZONES = [
  '수성구',
  '달서구',
  '중구',
  '북구',
  '동구',
  '서구',
  '남구',
  '달성군',
  '군위군',
] as const;

export interface RealmOption {
  key: string;
  label: string;
  /** 목록 카드의 분야 점 색 */
  dotClass: string;
  /** 상세 배지 색 */
  badgeClass: string;
}

export const REALM_OPTIONS: RealmOption[] = [
  {
    key: 'exam',
    label: '입시·보습',
    dotClass: 'bg-sky-500',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  {
    key: 'art',
    label: '예능',
    dotClass: 'bg-rose-400',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  {
    key: 'intl',
    label: '국제화',
    dotClass: 'bg-teal-500',
    badgeClass: 'border-teal-200 bg-teal-50 text-teal-700',
  },
  // 나이스에 함께 내려오는 그 밖의 분야(전체 데이터 수집 시 사용)
  {
    key: 'comprehensive',
    label: '종합',
    dotClass: 'bg-violet-500',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-700',
  },
  {
    key: 'vocational',
    label: '직업기술',
    dotClass: 'bg-amber-500',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  {
    key: 'arts',
    label: '기예',
    dotClass: 'bg-fuchsia-500',
    badgeClass: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700',
  },
  {
    key: 'humanities',
    label: '인문사회',
    dotClass: 'bg-indigo-500',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  },
  {
    key: 'reading',
    label: '독서실',
    dotClass: 'bg-lime-500',
    badgeClass: 'border-lime-200 bg-lime-50 text-lime-700',
  },
  {
    key: 'info',
    label: '정보',
    dotClass: 'bg-cyan-500',
    badgeClass: 'border-cyan-200 bg-cyan-50 text-cyan-700',
  },
  {
    key: 'etc',
    label: '기타',
    dotClass: 'bg-navy-400',
    badgeClass: 'border-navy-200 bg-navy-50 text-navy-700',
  },
];

export function realmMeta(realm: string) {
  return (
    REALM_OPTIONS.find((r) => r.key === realm) ?? {
      key: realm,
      label: realm,
      dotClass: 'bg-navy-400',
      badgeClass: 'border-navy-200 bg-navy-50 text-navy-700',
    }
  );
}

export interface ShuttleMeta {
  label: string;
  chipLabel: string;
  description: string;
  badgeClass: string;
  emoji: string;
}

export const SHUTTLE_META: Record<ShuttleStatus, ShuttleMeta> = {
  yes: {
    label: '차량 운행',
    chipLabel: '운행해요',
    description: '학원 차량(셔틀)을 운행하는 것으로 확인됐어요.',
    badgeClass: 'border-forest-200 bg-forest-50 text-forest-700',
    emoji: '🚌',
  },
  no: {
    label: '차량 미운행',
    chipLabel: '운행 안 해요',
    description: '학원 차량을 운행하지 않는 것으로 확인됐어요.',
    badgeClass: 'border-navy-200 bg-navy-100 text-navy-700',
    emoji: '🚫',
  },
  unknown: {
    label: '차량 미확인',
    chipLabel: '아직 미확인',
    description: '아직 차량 운행 여부가 확인되지 않았어요. 알고 계신다면 제보를 기다려요.',
    badgeClass: 'border-cream-300 bg-cream-200 text-navy-500',
    emoji: '❔',
  },
};

export const SHUTTLE_FILTER_OPTIONS: { value: 'all' | ShuttleStatus; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'yes', label: '🚌 운행' },
  { value: 'no', label: '운행 안 함' },
  { value: 'unknown', label: '미확인' },
];

export const REPORT_TYPE_OPTIONS: { value: ReportType; label: string; help: string }[] = [
  {
    value: 'shuttle_bus',
    label: '차량 운행 여부',
    help: '학원 차량(셔틀)을 운행하는지 알려 주세요.',
  },
  {
    value: 'info_fix',
    label: '학원 정보 수정',
    help: '주소·전화·수강료 등 바뀐 정보를 알려 주세요.',
  },
  {
    value: 'new_academy',
    label: '새 학원 제보',
    help: '아직 목록에 없는 학원을 알려 주세요.',
  },
];

/** 나이스 시·도교육청 코드 → 시·도 표시명 (전국 확장용) */
export const SIDO_NAME_BY_CODE: Record<string, string> = {
  B10: '서울특별시',
  C10: '부산광역시',
  D10: '대구광역시',
  E10: '인천광역시',
  F10: '광주광역시',
  G10: '대전광역시',
  H10: '울산광역시',
  I10: '세종특별자치시',
  J10: '경기도',
  K10: '강원특별자치도',
  L10: '충청북도',
  M10: '충청남도',
  N10: '전북특별자치도',
  O10: '전라남도',
  P10: '경상북도',
  Q10: '경상남도',
  R10: '제주특별자치도',
};
