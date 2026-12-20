'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AGE_OPTIONS,
  ageMeta,
  getAcademyAges,
  type AgeKey,
  type AgeOption,
} from '@/lib/ages';
import { DAEGU_ZONES, INSTAGRAM_URL, SHUTTLE_FILTER_OPTIONS } from '@/lib/constants';
import { DEFAULT_FILTER, filterAcademies, type FilterState } from '@/lib/filter';
import {
  SUBJECT_OPTIONS,
  getAcademySubjects,
  subjectMeta,
  type SubjectKey,
  type SubjectOption,
} from '@/lib/subjects';
import { formatCount } from '@/lib/format';
import { trackEvent, type TrackFilterType } from '@/lib/track';
import type { Academy, ShuttleFilter } from '@/lib/types';
import AcademyCard from './AcademyCard';
import AcademyDetailSheet from './AcademyDetailSheet';
import Header from './Header';
import KakaoMapView from './KakaoMapView';
import ReportModal from './ReportModal';
import { ListIcon, MapPinIcon, SearchIcon, XIcon } from './Icons';

const PAGE_SIZE = 60;

type ViewMode = 'list' | 'map';

/** 다중 선택 토글: 이미 선택돼 있으면 빼고, 없으면 더한다. (결과가 비면 자동으로 '전체') */
function toggleSelection<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

interface AcademyExplorerProps {
  academies: Academy[];
  source: 'supabase' | 'sample';
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <span className="w-10 shrink-0 pt-3 text-xs font-semibold text-navy-500">{label}</span>
      <div className="no-scrollbar -mx-1 flex flex-1 items-center gap-1.5 overflow-x-auto px-1 py-0.5">
        {children}
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition active:scale-[0.97] ${
        active
          ? 'border-forest-700 bg-forest-700 text-white shadow-sm'
          : 'border-cream-300 bg-white text-navy-700 hover:border-forest-300 hover:bg-forest-50'
      }`}
    >
      {children}
    </button>
  );
}

function EmptyState({ shuttle, onReset }: { shuttle: ShuttleFilter; onReset: () => void }) {
  const isShuttleFilter = shuttle === 'yes' || shuttle === 'no';
  return (
    <div className="mt-3 flex flex-col items-center rounded-3xl border border-dashed border-cream-400 bg-white/60 px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-cream-200 text-xl" aria-hidden="true">
        🔎
      </span>
      <p className="mt-3 text-base font-bold text-navy">조건에 맞는 학원이 없어요</p>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-navy-500">
        {isShuttleFilter
          ? '아직 차량 운행 정보가 충분히 모이지 않았어요. 학원 상세에서 차량 정보를 제보해 주세요.'
          : '검색어나 필터를 바꿔 다시 찾아보세요.'}
      </p>
      <button
        type="button"
        onClick={onReset}
        className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-forest-700 px-5 text-sm font-semibold text-white transition hover:bg-forest-800 active:scale-[0.98]"
      >
        필터 모두 지우기
      </button>
    </div>
  );
}

/** 메인 탐색 화면 — 검색·필터 · 목록/지도 전환 · 상세 시트 · 제보 모달 */
export default function AcademyExplorer({ academies, source }: AcademyExplorerProps) {
  const [filter, setFilter] = useState<FilterState>(DEFAULT_FILTER);
  const [view, setView] = useState<ViewMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportAcademy, setReportAcademy] = useState<Academy | null>(null);

  const zones = useMemo(() => {
    const present = new Set(academies.map((a) => a.zone).filter(Boolean));
    const ordered = DAEGU_ZONES.filter((z) => present.has(z));
    const known = new Set<string>(DAEGU_ZONES);
    const rest = [...present]
      .filter((z) => !known.has(z))
      .sort((a, b) => a.localeCompare(b, 'ko'));
    return [...ordered, ...rest];
  }, [academies]);

  const subjects = useMemo<SubjectOption[]>(() => {
    const present = new Set<SubjectKey>();
    for (const academy of academies) {
      for (const key of getAcademySubjects(academy)) present.add(key);
    }
    return SUBJECT_OPTIONS.filter((subject) => present.has(subject.key));
  }, [academies]);

  const ages = useMemo<AgeOption[]>(() => {
    const present = new Set<AgeKey>();
    for (const academy of academies) {
      for (const key of getAcademyAges(academy)) present.add(key);
    }
    return AGE_OPTIONS.filter((age) => present.has(age.key));
  }, [academies]);

  const selectedSubjects = useMemo(
    () => filter.subjects.map((key) => subjects.find((s) => s.key === key) ?? subjectMeta(key)),
    [filter.subjects, subjects],
  );
  const selectedAges = useMemo(() => filter.ages.map(ageMeta), [filter.ages]);

  const filtered = useMemo(() => filterAcademies(academies, filter), [academies, filter]);
  const visible = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter.query, filter.zones, filter.subjects, filter.ages, filter.shuttle]);

  const updateFilter = useCallback((patch: Partial<FilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch }));
  }, []);

  // ── 비공개 검색·필터 로그 (fire-and-forget: 실패해도 화면에 영향 없음) ──
  const lastTrackedKeyword = useRef('');
  useEffect(() => {
    const keyword = filter.query.trim().slice(0, 100);
    if (keyword.length === 0) {
      lastTrackedKeyword.current = '';
      return;
    }
    // 디바운스: 입력을 잠시 멈추고 1글자 이상 실제 검색이 됐을 때만 기록
    const timer = window.setTimeout(() => {
      if (lastTrackedKeyword.current === keyword) return;
      lastTrackedKeyword.current = keyword;
      trackEvent({ event: 'search', keyword });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [filter.query]);

  const trackFilter = useCallback((filterType: TrackFilterType, value: string) => {
    trackEvent({ event: 'filter', filterType, value: value || '전체' });
  }, []);

  // 구·군 / 과목 / 연령: 다중 선택 토글 (선택이 0개가 되면 빈 배열 = 전체)
  const toggleZone = useCallback(
    (zone: string) => {
      const next = toggleSelection(filter.zones, zone);
      setFilter((prev) => ({ ...prev, zones: next }));
      trackFilter('zone', next.join(', '));
    },
    [filter.zones, trackFilter],
  );
  const clearZones = useCallback(() => {
    setFilter((prev) => ({ ...prev, zones: [] }));
    trackFilter('zone', '전체');
  }, [trackFilter]);

  const toggleSubject = useCallback(
    (subject: SubjectKey) => {
      const next = toggleSelection(filter.subjects, subject);
      setFilter((prev) => ({ ...prev, subjects: next }));
      trackFilter('subject', next.map((key) => subjectMeta(key).label).join(', '));
    },
    [filter.subjects, trackFilter],
  );
  const clearSubjects = useCallback(() => {
    setFilter((prev) => ({ ...prev, subjects: [] }));
    trackFilter('subject', '전체');
  }, [trackFilter]);

  const toggleAge = useCallback(
    (age: AgeKey) => {
      const next = toggleSelection(filter.ages, age);
      setFilter((prev) => ({ ...prev, ages: next }));
      trackFilter('age', next.map((key) => ageMeta(key).label).join(', '));
    },
    [filter.ages, trackFilter],
  );
  const clearAges = useCallback(() => {
    setFilter((prev) => ({ ...prev, ages: [] }));
    trackFilter('age', '전체');
  }, [trackFilter]);

  const changeShuttle = useCallback(
    (shuttle: ShuttleFilter) => {
      setFilter((prev) => ({ ...prev, shuttle }));
      const label = SHUTTLE_FILTER_OPTIONS.find((option) => option.value === shuttle)?.label ?? shuttle;
      trackFilter('shuttle', label);
    },
    [trackFilter],
  );

  const resetFilter = useCallback(() => {
    setFilter(DEFAULT_FILTER);
  }, []);

  const selected = selectedId ? academies.find((a) => a.id === selectedId) ?? null : null;
  const closeDetail = useCallback(() => setSelectedId(null), []);

  const openReport = useCallback((academy: Academy | null) => {
    // 상세 시트가 열려 있으면 닫고 제보 모달을 연다 (모달 포커스·Esc가 겹치지 않도록)
    setSelectedId(null);
    setReportAcademy(academy);
    setReportOpen(true);
  }, []);
  const closeReport = useCallback(() => {
    setReportOpen(false);
    setReportAcademy(null);
  }, []);
  const openAcademy = useCallback((academy: Academy) => {
    setSelectedId(academy.id);
    trackEvent({ event: 'view_academy', academyId: academy.id, academyName: academy.name });
  }, []);
  const handleSelect = useCallback(
    (id: string) => {
      setSelectedId(id);
      const academy = academies.find((item) => item.id === id);
      if (academy) {
        trackEvent({ event: 'view_academy', academyId: academy.id, academyName: academy.name });
      }
    },
    [academies],
  );

  const hasActiveFilter =
    filter.query.trim() !== '' ||
    filter.zones.length > 0 ||
    filter.subjects.length > 0 ||
    filter.ages.length > 0 ||
    filter.shuttle !== 'all';

  return (
    <div className="min-h-dvh bg-cream">
      <Header />

      <main className="mx-auto w-full max-w-5xl px-4 pb-[calc(env(safe-area-inset-bottom,0px)+3rem)] pt-4 sm:px-6 sm:pt-6">
        {/* 히어로 요약 */}
        <section className="relative overflow-hidden rounded-3xl bg-navy-800 px-5 py-5 text-white shadow-card sm:px-7 sm:py-6">
          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-forest-500/30 blur-2xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-16 left-10 h-36 w-36 rounded-full bg-forest-400/20 blur-2xl" aria-hidden="true" />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  source === 'sample'
                    ? 'bg-amber-400/20 text-amber-100'
                    : 'bg-forest-400/25 text-forest-100'
                }`}
              >
                {source === 'sample' ? '샘플 데이터 미리보기' : '실데이터 연결됨'}
              </span>
              <span className="text-[11px] text-white/60">출처 · 나이스 교육정보 개방포털</span>
            </div>

            <p className="mt-3 text-lg font-bold leading-snug sm:text-xl">
              우리 동네 학원, 공식 수강료부터 후기까지 한곳에서
            </p>
            {source === 'sample' && (
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/70 sm:text-sm">
                지금은 실제 나이스 데이터 샘플 {academies.length}곳으로 보여드려요. Supabase를 연결하면
                수집한 전체 학원 데이터로 자동 전환돼요.
              </p>
            )}

            <dl className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-2">
              <div className="flex items-baseline gap-1.5">
                <dt className="text-xs text-white/60">학원·교습소</dt>
                <dd className="text-xl font-extrabold text-white">
                  {formatCount(filtered.length)}
                  <span className="ml-0.5 text-xs font-medium text-white/60">곳</span>
                </dd>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="text-xs text-white/60">구·군</dt>
                <dd className="text-xl font-extrabold text-white">
                  {formatCount(zones.length)}
                  <span className="ml-0.5 text-xs font-medium text-white/60">개</span>
                </dd>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="text-xs text-white/60">과목</dt>
                <dd className="text-xl font-extrabold text-white">
                  {formatCount(subjects.length)}
                  <span className="ml-0.5 text-xs font-medium text-white/60">개</span>
                </dd>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="text-xs text-white/60">연령</dt>
                <dd className="text-xl font-extrabold text-white">
                  {formatCount(ages.length)}
                  <span className="ml-0.5 text-xs font-medium text-white/60">구간</span>
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* 검색 + 필터 */}
        <section
          className="mt-4 rounded-3xl border border-cream-300/70 bg-white p-4 shadow-card sm:p-5"
          aria-label="학원 검색 및 필터"
        >
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-navy-400" />
            <input
              type="search"
              value={filter.query}
              onChange={(event) => updateFilter({ query: event.target.value })}
              placeholder="학원명·과목·주소 검색 (예: 수성구 피아노)"
              aria-label="학원 검색"
              enterKeyHint="search"
              autoComplete="off"
              className="h-12 w-full rounded-2xl border border-cream-300 bg-cream-50 pl-11 pr-12 text-[15px] text-navy placeholder:text-navy-400 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
            />
            {filter.query !== '' && (
              <button
                type="button"
                onClick={() => updateFilter({ query: '' })}
                aria-label="검색어 지우기"
                className="absolute right-1.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-navy-500 transition hover:bg-cream-200 hover:text-navy"
              >
                <XIcon className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="mt-2 space-y-1">
            <FilterRow label="구·군">
              <Chip
                active={filter.zones.length === 0}
                onClick={clearZones}
                title="전체 구·군 보기 (선택 해제)"
              >
                전체
              </Chip>
              {zones.map((zone) => (
                <Chip
                  key={zone}
                  active={filter.zones.includes(zone)}
                  onClick={() => toggleZone(zone)}
                >
                  {zone}
                </Chip>
              ))}
            </FilterRow>

            <FilterRow label="과목">
              <Chip
                active={filter.subjects.length === 0}
                onClick={clearSubjects}
                title="전체 과목 보기 (선택 해제)"
              >
                전체
              </Chip>
              {subjects.map((subject) => (
                <Chip
                  key={subject.key}
                  active={filter.subjects.includes(subject.key)}
                  title={subject.description}
                  onClick={() => toggleSubject(subject.key)}
                >
                  <span className={`h-2 w-2 rounded-full ${subject.dotClass}`} aria-hidden="true" />
                  {subject.label}
                </Chip>
              ))}
            </FilterRow>

            {selectedSubjects.length > 0 && (
              <p className="flex flex-wrap gap-x-3 gap-y-0.5 px-1 pt-0.5 text-[11px] leading-relaxed text-navy-400">
                {selectedSubjects.map((subject) => (
                  <span key={subject.key}>
                    <span className="font-semibold text-navy-500">{subject.label}</span> ·{' '}
                    {subject.description}
                  </span>
                ))}
              </p>
            )}

            <FilterRow label="연령">
              <Chip
                active={filter.ages.length === 0}
                onClick={clearAges}
                title="전체 연령 보기 (선택 해제)"
              >
                전체
              </Chip>
              {ages.map((age) => (
                <Chip
                  key={age.key}
                  active={filter.ages.includes(age.key)}
                  title={age.description}
                  onClick={() => toggleAge(age.key)}
                >
                  <span className={`h-2 w-2 rounded-full ${age.dotClass}`} aria-hidden="true" />
                  {age.label}
                </Chip>
              ))}
            </FilterRow>

            {selectedAges.length > 0 && (
              <p className="flex flex-wrap gap-x-3 gap-y-0.5 px-1 pt-0.5 text-[11px] leading-relaxed text-navy-400">
                {selectedAges.map((age) => (
                  <span key={age.key}>
                    <span className="font-semibold text-navy-500">{age.label}</span> ·{' '}
                    {age.description}
                  </span>
                ))}
              </p>
            )}

            <FilterRow label="차량">
              {SHUTTLE_FILTER_OPTIONS.map((option) => (
                <Chip
                  key={option.value}
                  active={filter.shuttle === option.value}
                  onClick={() => changeShuttle(option.value)}
                >
                  {option.label}
                </Chip>
              ))}
            </FilterRow>
          </div>
        </section>

        {/* 결과 수 + 목록/지도 전환 */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-navy-600" aria-live="polite">
            <strong className="font-bold text-navy">{formatCount(filtered.length)}</strong>곳
            {filtered.length !== academies.length && (
              <span className="text-navy-400"> · 전체 {formatCount(academies.length)}곳 중</span>
            )}
          </p>
          <div
            className="inline-flex rounded-full border border-cream-300 bg-white p-1 shadow-sm"
            role="group"
            aria-label="보기 방식"
          >
            <button
              type="button"
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${
                view === 'list'
                  ? 'bg-navy-800 text-white shadow-sm'
                  : 'text-navy-600 hover:bg-cream-100'
              }`}
            >
              <ListIcon className="h-4 w-4" />
              목록
            </button>
            <button
              type="button"
              aria-pressed={view === 'map'}
              onClick={() => setView('map')}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${
                view === 'map'
                  ? 'bg-navy-800 text-white shadow-sm'
                  : 'text-navy-600 hover:bg-cream-100'
              }`}
            >
              <MapPinIcon className="h-4 w-4" />
              지도
            </button>
          </div>
        </div>

        {/* 본문: 목록 보기 / 지도 보기 */}
        {view === 'list' ? (
          filtered.length === 0 ? (
            <EmptyState shuttle={filter.shuttle} onReset={resetFilter} />
          ) : (
            <>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {visible.map((academy) => (
                  <li key={academy.id}>
                    <AcademyCard academy={academy} onOpen={() => openAcademy(academy)} />
                  </li>
                ))}
              </ul>
              {filtered.length > visible.length && (
                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                    className="inline-flex min-h-[48px] items-center rounded-full border border-cream-300 bg-white px-6 text-sm font-semibold text-navy-700 shadow-sm transition hover:border-forest-300 hover:text-forest-700 active:scale-[0.98]"
                  >
                    더 보기 ({formatCount(filtered.length - visible.length)}곳 남음)
                  </button>
                </div>
              )}
            </>
          )
        ) : (
          <KakaoMapView academies={filtered} selectedId={selectedId} onSelect={handleSelect} />
        )}

        {/* 안내 문구 */}
        <footer className="mt-10 border-t border-cream-300 pt-5 text-xs leading-relaxed text-navy-500">
          <p>
            학원 정보 출처: 나이스 교육정보 개방포털(대구광역시교육청). 수강료·주소·전화번호는 공개된
            공식 정보이며 실제와 다를 수 있어요.
          </p>
          <p className="mt-1">
            차량 운행 정보와 후기는 학부모 제보를 바탕으로 하며, 운영진 확인 후 반영됩니다.{' '}
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-forest-700 hover:underline"
            >
              @mangmo_edu
            </a>
          </p>
        </footer>
      </main>

      {/* 학원 상세 시트 */}
      {selected && (
        <AcademyDetailSheet
          academy={selected}
          onClose={closeDetail}
          onReport={(academy) => openReport(academy)}
        />
      )}

      {/* 학원·차량 제보 모달 */}
      {reportOpen && <ReportModal initialAcademy={reportAcademy} onClose={closeReport} />}
    </div>
  );
}
