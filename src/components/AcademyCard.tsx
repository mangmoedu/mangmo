import { getAcademyAges, ageMeta } from '@/lib/ages';
import { SHUTTLE_META } from '@/lib/constants';
import { tuitionRange } from '@/lib/format';
import { getAcademySubjects, subjectMeta } from '@/lib/subjects';
import type { Academy } from '@/lib/types';

interface AcademyCardProps {
  academy: Academy;
  onOpen: () => void;
}

/** 목록 보기의 학원 카드 — 누르면 상세 시트가 열립니다. */
export default function AcademyCard({ academy, onOpen }: AcademyCardProps) {
  const subjects = getAcademySubjects(academy).map(subjectMeta);
  const ages = getAcademyAges(academy).map(ageMeta);
  const shuttle = SHUTTLE_META[academy.shuttleBus];
  const range = tuitionRange(academy.tuition);
  const location = [academy.zone, academy.dong].filter(Boolean).join(' ');
  const courseText = academy.courseList || academy.course;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex h-full w-full flex-col items-start gap-1.5 rounded-2xl border border-cream-300/70 bg-white p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-forest-300 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2 active:scale-[0.99]"
    >
      <span className="flex w-full flex-wrap items-center gap-1.5">
        {subjects.map((subject) => (
          <span
            key={subject.key}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${subject.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${subject.dotClass}`} aria-hidden />
            {subject.label}
          </span>
        ))}
        <span className="rounded-full border border-cream-300 bg-cream-100 px-2 py-0.5 text-[11px] font-medium text-navy-600">
          {academy.insti}
        </span>
        <span className={`ml-auto inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${shuttle.badgeClass}`}>
          <span aria-hidden>{shuttle.emoji}</span>
          {shuttle.label}
        </span>
      </span>

      <span className="mt-0.5 block text-[15px] font-bold leading-snug text-navy group-hover:text-forest-700 sm:text-base">
        {academy.name}
      </span>

      <span className="block text-[13px] leading-relaxed text-navy-500">
        {[location, courseText].filter(Boolean).join(' · ') || '위치 정보 없음'}
      </span>

      {ages.length > 0 && (
        <span className="flex flex-wrap items-center gap-1">
          {ages.map((age) => (
            <span
              key={age.key}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${age.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${age.dotClass}`} aria-hidden />
              {age.label}
            </span>
          ))}
        </span>
      )}

      <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-2 pt-2">
        <span className="text-sm font-semibold text-forest-700">
          {range ?? (
            <span className="font-medium text-navy-400">
              {academy.tuitionOpen ? '수강료 정보 없음' : '수강료 미공개'}
            </span>
          )}
        </span>
        {academy.tel && <span className="text-xs tabular-nums text-navy-400">{academy.tel}</span>}
      </span>
    </button>
  );
}
