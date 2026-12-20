'use client';

import { ageMeta, getAcademyAges } from '@/lib/ages';
import { realmMeta, SHUTTLE_META } from '@/lib/constants';
import {
  formatCount,
  formatPrice,
  formatYmd,
  naverMapSearchUrl,
  telHref,
  tuitionRange,
} from '@/lib/format';
import { getAcademySubjects, subjectMeta } from '@/lib/subjects';
import type { Academy } from '@/lib/types';
import ModalShell from './ModalShell';
import NaverReviews from './NaverReviews';
import ReviewSection from './ReviewSection';
import { ExternalLinkIcon, PhoneIcon, PlusIcon, XIcon } from './Icons';

interface AcademyDetailSheetProps {
  academy: Academy;
  onClose: () => void;
  onReport: (academy: Academy) => void;
}

function InfoRow({ term, value }: { term: string; value: string }) {
  return (
    <>
      <dt className="text-navy-400">{term}</dt>
      <dd className="min-w-0 break-words text-navy-700">{value}</dd>
    </>
  );
}

/** 학원 상세 시트/패널 — 공식 수강료 · 전화 · 차량 · 자체 후기 · 네이버 후기 */
export default function AcademyDetailSheet({ academy, onClose, onReport }: AcademyDetailSheetProps) {
  const realm = realmMeta(academy.realm);
  const subjects = getAcademySubjects(academy).map(subjectMeta);
  const ages = getAcademyAges(academy).map(ageMeta);
  const shuttle = SHUTTLE_META[academy.shuttleBus];
  const phone = telHref(academy.tel);
  const naverMapUrl = naverMapSearchUrl(academy.name, academy.zone);
  const range = tuitionRange(academy.tuition);
  const loadDate = formatYmd(academy.load);
  const estblDate = formatYmd(academy.estbl);
  const location = [academy.sidoName, academy.zone, academy.dong].filter(Boolean).join(' ');

  return (
    <ModalShell
      labelledBy="academy-detail-title"
      onClose={onClose}
      panelClassName="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-sheet md:max-w-2xl md:rounded-3xl"
    >
      {/* 헤더 */}
      <div className="relative shrink-0 border-b border-cream-200 px-5 pb-4 pt-3 sm:px-6">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-cream-300 md:hidden" aria-hidden="true" />
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-navy-500 transition hover:bg-cream-200 hover:text-navy"
        >
          <XIcon className="h-5 w-5" />
        </button>

        <div className="flex flex-wrap items-center gap-1.5 pr-12">
          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${realm.badgeClass}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${realm.dotClass}`} aria-hidden="true" />
            {academy.realmLabel}
          </span>
          {academy.insti && (
            <span className="rounded-full border border-cream-300 bg-cream-100 px-2.5 py-1 text-xs font-medium text-navy-600">
              {academy.insti}
            </span>
          )}
          {academy.status && (
            <span className="rounded-full border border-cream-300 bg-cream-100 px-2.5 py-1 text-xs font-medium text-navy-600">
              {academy.status}
            </span>
          )}
          <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${shuttle.badgeClass}`}>
            <span aria-hidden="true">{shuttle.emoji}</span> {shuttle.label}
          </span>
        </div>

        <h2 id="academy-detail-title" className="mt-2 pr-12 text-xl font-extrabold leading-snug text-navy">
          {academy.name}
        </h2>
        <p className="mt-1 text-sm text-navy-500">{location || '위치 정보 없음'}</p>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-navy-400">과목</span>
          {subjects.map((subject) => (
            <span
              key={subject.key}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${subject.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${subject.dotClass}`} aria-hidden="true" />
              {subject.label}
            </span>
          ))}
        </div>

        {ages.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-navy-400">연령</span>
            {ages.map((age) => (
              <span
                key={age.key}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${age.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${age.dotClass}`} aria-hidden="true" />
                {age.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 본문 */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] sm:px-6">
        {/* 빠른 액션: 전화 · 네이버 후기 보기 */}
        <div className="grid grid-cols-2 gap-2">
          {phone ? (
            <a
              href={phone}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-forest-700 px-4 text-sm font-semibold text-white transition hover:bg-forest-800 active:scale-[0.98]"
            >
              <PhoneIcon className="h-4 w-4" />
              전화 걸기
            </a>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-cream-300 bg-cream-100 px-4 text-sm font-medium text-navy-400"
            >
              <PhoneIcon className="h-4 w-4" />
              전화번호 없음
            </span>
          )}
          <a
            href={naverMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-forest-200 bg-forest-50 px-3 text-sm font-semibold text-forest-700 transition hover:border-forest-300 hover:bg-forest-100 active:scale-[0.98]"
          >
            <ExternalLinkIcon className="h-4 w-4" />
            네이버 후기 보기
          </a>
        </div>

        {/* 주소 */}
        <section className="mt-4 rounded-2xl bg-cream-100 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-navy-400">주소</p>
              <p className="mt-1 text-sm leading-relaxed text-navy-700">
                {academy.addrFull || academy.addrRoad || '등록된 주소가 없어요'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onReport(academy)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full border border-cream-300 bg-white px-3.5 text-xs font-semibold text-navy-700 transition hover:border-forest-300 hover:text-forest-700 active:scale-[0.97]"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              정보 수정
            </button>
          </div>
        </section>

        {/* 차량 운행 */}
        <section className="mt-4 rounded-2xl border border-cream-200 bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-navy">🚌 차량 운행</h3>
              <p className="mt-1 text-sm leading-relaxed text-navy-600">{shuttle.description}</p>
            </div>
            <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${shuttle.badgeClass}`}>
              {shuttle.label}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onReport(academy)}
            className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-navy-800 px-4 text-sm font-semibold text-white transition hover:bg-navy-900 active:scale-[0.98]"
          >
            <PlusIcon className="h-4 w-4" />
            차량 운행 정보 제보하기
          </button>
        </section>

        {/* 학원 정보 */}
        <section className="mt-5">
          <h3 className="text-sm font-extrabold text-navy">학원 정보</h3>
          <dl className="mt-2 grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
            <InfoRow term="구분" value={academy.insti || '-'} />
            <InfoRow term="등록상태" value={academy.status || '-'} />
            <InfoRow
              term="분야"
              value={[academy.realmLabel, academy.realmOfficial].filter(Boolean).join(' · ') || '-'}
            />
            <InfoRow
              term="교습과정"
              value={[academy.ord, academy.course].filter(Boolean).join(' · ') || '-'}
            />
            <InfoRow term="교습과목" value={academy.courseList || '-'} />
            <InfoRow
              term="정원"
              value={typeof academy.capacity === 'number' ? `${formatCount(academy.capacity)}명` : '정보 없음'}
            />
            <InfoRow term="설립일" value={estblDate || '-'} />
            <InfoRow term="지정번호" value={academy.id} />
            <InfoRow term="데이터 기준일" value={loadDate || '-'} />
          </dl>
        </section>

        {/* 공식 수강료 */}
        <section className="mt-5">
          <div className="flex items-end justify-between gap-2">
            <h3 className="text-sm font-extrabold text-navy">공식 수강료</h3>
            {range && <span className="text-xs font-semibold text-forest-700">{range}</span>}
          </div>
          <p className="mt-0.5 text-[11px] text-navy-400">
            나이스 교육정보 개방포털에 등록된 과목별 월 수강료예요.
          </p>
          {academy.tuition.length > 0 ? (
            <div className="mt-2 overflow-hidden rounded-2xl border border-cream-300">
              <table className="w-full text-sm">
                <caption className="sr-only">{academy.name} 과목별 공식 월 수강료</caption>
                <thead className="bg-cream-100 text-left text-xs text-navy-500">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-semibold">
                      과목
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-semibold">
                      월 수강료
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200 bg-white">
                  {academy.tuition.map((item, index) => (
                    <tr key={`${item.label}-${item.price}-${index}`}>
                      <td className="px-4 py-2.5 text-navy-700">{item.label}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-navy">
                        {formatPrice(item.price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-2 rounded-2xl border border-dashed border-cream-400 bg-cream-50 px-4 py-4 text-center text-sm text-navy-500">
              {academy.tuitionOpen ? '등록된 수강료 정보가 없어요.' : '수강료를 공개하지 않은 학원이에요.'}
            </p>
          )}
        </section>

        {/* 자체 학부모 후기 */}
        <ReviewSection academy={academy} />

        {/* 네이버 블로그 후기 */}
        <NaverReviews academy={academy} />
      </div>
    </ModalShell>
  );
}
