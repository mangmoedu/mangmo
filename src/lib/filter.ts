import { getAcademyAges, type AgeKey } from './ages';
import { DAEGU_ZONES } from './constants';
import { getAcademySubjects, type SubjectKey } from './subjects';
import type { Academy, ShuttleFilter } from './types';

export interface FilterState {
  query: string;
  /** 구·군 다중 선택 (빈 배열 = 전체). 선택한 구·군 중 하나라도 해당되면 표시(OR) */
  zones: string[];
  /** 과목 다중 선택 (빈 배열 = 전체). 선택한 과목 중 하나라도 해당되면 표시(OR) */
  subjects: SubjectKey[];
  /** 연령 다중 선택 (빈 배열 = 전체). 선택한 연령 중 하나라도 해당되면 표시(OR) */
  ages: AgeKey[];
  /** 차량 운행 필터 */
  shuttle: ShuttleFilter;
}

export const DEFAULT_FILTER: FilterState = {
  query: '',
  zones: [],
  subjects: [],
  ages: [],
  shuttle: 'all',
};

function searchHaystack(a: Academy): string {
  return [
    a.name,
    a.sidoName,
    a.zone,
    a.dong,
    a.addrRoad,
    a.addrFull,
    a.realmLabel,
    a.realmOfficial,
    a.ord,
    a.course,
    a.courseList,
    a.insti,
    a.status,
    a.tuition.map((t) => t.label).join(' '),
  ]
    .join(' ')
    .toLowerCase();
}

/**
 * 검색(학원명·과목·주소 등, 공백 단위 AND)
 * + 구·군(다중, OR) + 과목(다중, OR) + 연령(다중, OR) + 차량 운행 필터
 * 목록 보기와 지도 보기는 같은 filtered 결과를 함께 사용한다.
 */
export function filterAcademies(list: Academy[], filter: FilterState): Academy[] {
  const tokens = filter.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return list.filter((a) => {
    if (filter.zones.length > 0 && !filter.zones.includes(a.zone)) return false;
    if (filter.subjects.length > 0) {
      const academySubjects = getAcademySubjects(a);
      if (!filter.subjects.some((subject) => academySubjects.includes(subject))) return false;
    }
    if (filter.ages.length > 0) {
      const academyAges = getAcademyAges(a);
      if (!filter.ages.some((age) => academyAges.includes(age))) return false;
    }
    if (filter.shuttle !== 'all' && a.shuttleBus !== filter.shuttle) return false;
    if (tokens.length > 0) {
      const hay = searchHaystack(a);
      if (!tokens.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

const zoneOrder = new Map<string, number>(DAEGU_ZONES.map((z, i) => [z, i]));
const realmOrder = new Map<string, number>([
  ['exam', 0],
  ['art', 1],
  ['intl', 2],
  ['comprehensive', 3],
  ['vocational', 4],
  ['arts', 5],
  ['humanities', 6],
  ['reading', 7],
  ['info', 8],
  ['etc', 9],
]);

/** 구·군(대구 우선) → 분야 → 이름 순 정렬 */
export function sortAcademies(list: Academy[]): Academy[] {
  return [...list].sort((a, b) => {
    const za = zoneOrder.get(a.zone) ?? 100;
    const zb = zoneOrder.get(b.zone) ?? 100;
    if (za !== zb) return za - zb;
    if (a.zone !== b.zone) return a.zone.localeCompare(b.zone, 'ko');
    const ra = realmOrder.get(a.realm) ?? 9;
    const rb = realmOrder.get(b.realm) ?? 9;
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name, 'ko');
  });
}
