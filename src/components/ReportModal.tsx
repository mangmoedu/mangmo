'use client';

import { useState, type FormEvent } from 'react';
import { DAEGU_ZONES, REPORT_TYPE_OPTIONS, SHUTTLE_META } from '@/lib/constants';
import type { Academy, ReportType, ShuttleStatus } from '@/lib/types';
import ModalShell from './ModalShell';
import { CheckIcon, XIcon } from './Icons';

/** Supabase 미설정 시 이 브라우저(localStorage)에만 저장하는 체험용 키 */
const DEMO_STORAGE_KEY = 'mangmo.demo.reports.v1';

interface ReportModalProps {
  /** 학원 상세에서 열면 해당 학원 정보로 미리 채워집니다. (헤더에서 열면 null) */
  initialAcademy: Academy | null;
  onClose: () => void;
}

interface DoneState {
  demo: boolean;
}

const SHUTTLE_CHOICES: { value: ShuttleStatus; label: string }[] = [
  { value: 'yes', label: '🚌 운행해요' },
  { value: 'no', label: '🚫 운행 안 해요' },
  { value: 'unknown', label: '❔ 잘 모르겠어요' },
];

function saveDemoReport(payload: Record<string, unknown>) {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as unknown[]) : [];
    const next = Array.isArray(list) ? [payload, ...list].slice(0, 100) : [payload];
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장 실패는 조용히 무시
  }
}

/** 학원·차량 제보 모달 — 차량 운행 여부 / 학원 정보 수정 / 새 학원 제보 */
export default function ReportModal({ initialAcademy, onClose }: ReportModalProps) {
  const [reportType, setReportType] = useState<ReportType>(
    initialAcademy ? 'shuttle_bus' : 'new_academy',
  );
  const [academyName, setAcademyName] = useState(initialAcademy?.name ?? '');
  const [zone, setZone] = useState(initialAcademy?.zone ?? '');
  const [shuttleBus, setShuttleBus] = useState<ShuttleStatus>('yes');
  const [content, setContent] = useState('');
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<DoneState | null>(null);

  const selectedType = REPORT_TYPE_OPTIONS.find((option) => option.value === reportType);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = academyName.trim();
    const trimmedContent = content.trim();

    if (trimmedName.length < 1) {
      setError('학원명을 입력해 주세요.');
      return;
    }
    if (trimmedName.length > 100) {
      setError('학원명은 100자 이내로 입력해 주세요.');
      return;
    }
    if (trimmedContent.length < 2) {
      setError('제보 내용을 2자 이상 입력해 주세요.');
      return;
    }
    if (trimmedContent.length > 2000) {
      setError('제보 내용은 2000자 이내로 입력해 주세요.');
      return;
    }

    const payload = {
      academyId: reportType === 'new_academy' ? null : initialAcademy?.id ?? null,
      academyName: trimmedName,
      zone,
      reportType,
      shuttleBus: reportType === 'shuttle_bus' ? shuttleBus : 'unknown',
      content: trimmedContent,
      contact: contact.trim(),
    };

    setSubmitting(true);
    try {
      const response = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        setDone({ demo: false });
        return;
      }

      let message = '제보를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
      try {
        const data = (await response.json()) as { message?: string };
        if (data?.message) message = data.message;
      } catch {
        // 응답 본문이 JSON이 아닌 경우 기본 메시지 유지
      }

      if (response.status === 503) {
        // Supabase 미연결 → 체험 모드: 이 브라우저에만 임시 저장
        saveDemoReport({ ...payload, createdAt: new Date().toISOString() });
        setDone({ demo: true });
        return;
      }
      setError(message);
    } catch {
      setError('네트워크 오류로 제보를 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      labelledBy="report-title"
      onClose={onClose}
      panelClassName="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-sheet md:max-w-lg md:rounded-3xl"
    >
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
        <h2 id="report-title" className="pr-12 text-lg font-extrabold text-navy">
          {done ? '제보 고마워요!' : '학원·차량 제보'}
        </h2>
        {!done && (
          <p className="mt-1 text-xs text-navy-500">맹모가 확인한 뒤 학원 정보에 반영할게요.</p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] sm:px-6">
        {done ? (
          <div className="flex flex-col items-center py-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-forest-50 text-forest-700">
              <CheckIcon className="h-7 w-7" />
            </span>
            <p className="mt-3 text-base font-bold text-navy">
              {done.demo ? '이 브라우저에 임시로 저장했어요' : '제보가 접수됐어요'}
            </p>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-navy-500">
              {done.demo
                ? '아직 Supabase가 연결되지 않아 서버로는 전송되지 않았어요. 연결 후 다시 제보해 주시면 접수돼요.'
                : '소중한 제보 감사합니다. 운영진 확인 후 반영돼요.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-forest-700 text-sm font-semibold text-white hover:bg-forest-800"
            >
              닫기
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <fieldset>
              <legend className="text-xs font-semibold text-navy-600">제보 유형</legend>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {REPORT_TYPE_OPTIONS.map((option) => {
                  const active = reportType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setReportType(option.value)}
                      className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-2 text-center text-xs font-semibold leading-tight transition active:scale-[0.98] ${
                        active
                          ? 'border-forest-700 bg-forest-700 text-white'
                          : 'border-cream-300 bg-white text-navy-700 hover:border-forest-300'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {selectedType && (
                <p className="mt-1.5 text-[11px] text-navy-400">{selectedType.help}</p>
              )}
            </fieldset>

            <label className="block">
              <span className="text-xs font-semibold text-navy-600">
                학원명 <span className="font-normal text-navy-400">(필수)</span>
              </span>
              <input
                value={academyName}
                onChange={(event) => setAcademyName(event.target.value)}
                maxLength={100}
                placeholder="예: 맹모수학학원 (수성구 범어동)"
                className="mt-1 h-12 w-full rounded-xl border border-cream-300 bg-white px-3.5 text-sm text-navy placeholder:text-navy-400 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-navy-600">
                구·군 <span className="font-normal text-navy-400">(선택)</span>
              </span>
              <select
                value={zone}
                onChange={(event) => setZone(event.target.value)}
                className="mt-1 h-12 w-full rounded-xl border border-cream-300 bg-white px-3.5 text-sm text-navy focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
              >
                <option value="">선택 안 함</option>
                {DAEGU_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </label>

            {reportType === 'shuttle_bus' && (
              <fieldset>
                <legend className="text-xs font-semibold text-navy-600">차량 운행 여부</legend>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {SHUTTLE_CHOICES.map((choice) => {
                    const active = shuttleBus === choice.value;
                    return (
                      <button
                        key={choice.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setShuttleBus(choice.value)}
                        className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-2 text-xs font-semibold transition active:scale-[0.98] ${
                          active
                            ? 'border-navy-800 bg-navy-800 text-white'
                            : 'border-cream-300 bg-white text-navy-700 hover:border-forest-300'
                        }`}
                      >
                        {choice.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-navy-400">
                  현재 표시: {SHUTTLE_META[shuttleBus].label}
                </p>
              </fieldset>
            )}

            <label className="block">
              <span className="text-xs font-semibold text-navy-600">
                제보 내용 <span className="font-normal text-navy-400">(필수 · 2~2000자)</span>
              </span>
              <textarea
                value={content}
                onChange={(event) => setContent(event.target.value)}
                maxLength={2000}
                rows={4}
                placeholder={
                  reportType === 'shuttle_bus'
                    ? '어떤 노선을 운행하는지, 하원 시간대 등 아는 만큼 적어 주세요.'
                    : reportType === 'info_fix'
                      ? '바뀐 주소·전화번호·수강료 등 정확한 정보를 적어 주세요.'
                      : '학원명, 위치, 과목 등 아는 정보를 적어 주세요.'
                }
                className="mt-1 w-full resize-y rounded-xl border border-cream-300 bg-white px-3.5 py-2.5 text-sm text-navy placeholder:text-navy-400 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-navy-600">
                연락처 <span className="font-normal text-navy-400">(선택 · 확인이 필요할 때만)</span>
              </span>
              <input
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                maxLength={100}
                placeholder="예: 010-0000-0000 또는 이메일"
                className="mt-1 h-12 w-full rounded-xl border border-cream-300 bg-white px-3.5 text-sm text-navy placeholder:text-navy-400 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
              />
            </label>

            {error && (
              <p className="text-xs font-medium text-rose-600" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-forest-700 text-sm font-semibold text-white transition hover:bg-forest-800 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? '제보 보내는 중…' : '제보 보내기'}
            </button>
          </form>
        )}
      </div>
    </ModalShell>
  );
}
