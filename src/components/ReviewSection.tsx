'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { formatIsoDate } from '@/lib/format';
import type { Academy, Review } from '@/lib/types';
import { PlusIcon, StarIcon } from './Icons';

/** Supabase 미설정 시 이 브라우저(localStorage)에만 저장하는 체험용 키 */
const DEMO_STORAGE_KEY = 'mangmo.demo.reviews.v1';

function loadDemoReviews(): Record<string, Review[]> {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Review[]>) : {};
  } catch {
    return {};
  }
}

function saveDemoReviews(map: Record<string, Review[]>) {
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // 저장 공간 부족·시크릿 모드 등에서는 조용히 무시
  }
}

type Mode = 'loading' | 'server' | 'demo';

interface ReviewsResponse {
  configured?: boolean;
  items?: Review[];
  message?: string;
}

interface PostReviewResponse {
  item?: Review;
  message?: string;
}

/** 학원 상세의 자체 학부모 후기 — 목록 + 별점·한줄평·내용 작성 UI */
export default function ReviewSection({ academy }: { academy: Academy }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [mode, setMode] = useState<Mode>('loading');
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [headline, setHeadline] = useState('');
  const [content, setContent] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setMode('loading');
    setReviews([]);
    setNotice(null);
    setFormOpen(false);
    setFormError(null);
    setSuccess(null);

    const applyDemoReviews = (note?: string) => {
      if (cancelled) return;
      const list = loadDemoReviews()[academy.id] ?? [];
      setReviews([...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setMode('demo');
      if (note) setNotice(note);
    };

    fetch(`/api/reviews?academyId=${encodeURIComponent(academy.id)}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as ReviewsResponse;
        if (cancelled) return;
        if (data.configured) {
          setReviews(data.items ?? []);
          setMode('server');
        } else {
          applyDemoReviews();
        }
      })
      .catch(() => {
        applyDemoReviews('서버에 연결하지 못해 이 브라우저에 저장된 후기만 보여드려요.');
      });

    return () => {
      cancelled = true;
    };
  }, [academy.id]);

  const average = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return Math.round((sum / reviews.length) * 10) / 10;
  }, [reviews]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSuccess(null);

    const trimmedHeadline = headline.trim();
    const trimmedContent = content.trim();
    const trimmedAuthor = authorName.trim();

    if (trimmedHeadline.length < 1) {
      setFormError('한줄평을 입력해 주세요.');
      return;
    }
    if (trimmedHeadline.length > 80) {
      setFormError('한줄평은 80자 이내로 입력해 주세요.');
      return;
    }
    if (trimmedContent.length > 1000) {
      setFormError('내용은 1000자 이내로 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'server') {
        const response = await fetch('/api/reviews', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            academyId: academy.id,
            rating,
            headline: trimmedHeadline,
            content: trimmedContent,
            authorName: trimmedAuthor,
          }),
        });
        const data = (await response.json().catch(() => ({}))) as PostReviewResponse;
        if (!response.ok || !data.item) {
          throw new Error(data.message ?? '후기를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
        }
        setReviews((prev) => [data.item as Review, ...prev]);
        setSuccess('후기가 등록됐어요. 감사합니다!');
      } else {
        const item: Review = {
          id: `demo-${Date.now()}`,
          academyId: academy.id,
          rating,
          headline: trimmedHeadline,
          content: trimmedContent,
          authorName: trimmedAuthor || '학부모',
          createdAt: new Date().toISOString(),
        };
        const map = loadDemoReviews();
        map[academy.id] = [item, ...(map[academy.id] ?? [])];
        saveDemoReviews(map);
        setReviews((prev) => [item, ...prev]);
        setSuccess('체험 모드로 이 브라우저에만 저장했어요.');
      }
      setHeadline('');
      setContent('');
      setAuthorName('');
      setRating(5);
      setFormOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '후기를 저장하지 못했어요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-5" aria-label="학부모 후기">
      <div className="flex items-end justify-between gap-2">
        <h3 className="text-sm font-extrabold text-navy">
          맹모 학부모 후기
          {reviews.length > 0 && (
            <span className="ml-1 text-xs font-semibold text-forest-700">{reviews.length}개</span>
          )}
        </h3>
        {average !== null && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
            <StarIcon className="h-3.5 w-3.5" />
            평균 {average.toFixed(1)}
          </span>
        )}
      </div>

      {mode === 'demo' && (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          체험 모드 — Supabase를 연결하기 전까지는 후기가 이 브라우저에만 임시로 저장돼요.
        </p>
      )}
      {notice && (
        <p className="mt-2 rounded-xl bg-cream-100 px-3 py-2 text-[11px] leading-relaxed text-navy-500">
          {notice}
        </p>
      )}

      {mode === 'loading' ? (
        <div className="mt-2 space-y-2" aria-hidden="true">
          <div className="h-16 animate-pulse rounded-2xl bg-cream-100" />
          <div className="h-16 animate-pulse rounded-2xl bg-cream-100" />
        </div>
      ) : reviews.length === 0 ? (
        <p className="mt-2 rounded-2xl border border-dashed border-cream-400 bg-cream-50 px-4 py-4 text-center text-sm text-navy-500">
          아직 후기가 없어요. 첫 후기를 남겨 주세요.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-2xl border border-cream-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-0.5" aria-label={`별점 ${review.rating}점`}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <StarIcon
                      key={n}
                      className={`h-3.5 w-3.5 ${n <= review.rating ? 'text-amber-500' : 'text-cream-300'}`}
                    />
                  ))}
                </span>
                <span className="text-[11px] text-navy-400">
                  {review.authorName} · {formatIsoDate(review.createdAt)}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-navy">{review.headline}</p>
              {review.content && (
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-navy-600">
                  {review.content}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {success && (
        <p className="mt-2 text-xs font-medium text-forest-700" role="status">
          {success}
        </p>
      )}

      {!formOpen ? (
        <button
          type="button"
          onClick={() => {
            setFormOpen(true);
            setSuccess(null);
          }}
          className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-forest-200 bg-forest-50 px-4 text-sm font-semibold text-forest-700 transition hover:bg-forest-100 active:scale-[0.98]"
        >
          <PlusIcon className="h-4 w-4" />
          후기 작성하기
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="mt-3 space-y-3 rounded-2xl border border-cream-300 bg-cream-50 p-4">
          <div>
            <span className="block text-xs font-semibold text-navy-600">별점</span>
            <div className="mt-1 flex items-center gap-1" role="radiogroup" aria-label="별점 선택">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`별점 ${n}점`}
                  onClick={() => setRating(n)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-cream-200 active:scale-95"
                >
                  <StarIcon
                    className={`h-6 w-6 ${n <= rating ? 'text-amber-500' : 'text-cream-400'}`}
                  />
                </button>
              ))}
              <span className="ml-1 text-sm font-semibold text-navy-600">{rating}점</span>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-navy-600">
              한줄평 <span className="font-normal text-navy-400">(필수 · 80자 이내)</span>
            </span>
            <input
              value={headline}
              onChange={(event) => setHeadline(event.target.value)}
              maxLength={80}
              placeholder="예: 차량이 꼼꼼하고 숙제 관리가 잘 돼요"
              className="mt-1 h-12 w-full rounded-xl border border-cream-300 bg-white px-3.5 text-sm text-navy placeholder:text-navy-400 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-navy-600">
              내용 <span className="font-normal text-navy-400">(선택 · 1000자 이내)</span>
            </span>
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="수업 분위기, 수강료, 차량 등 경험한 점을 적어 주세요."
              className="mt-1 w-full resize-y rounded-xl border border-cream-300 bg-white px-3.5 py-2.5 text-sm text-navy placeholder:text-navy-400 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-navy-600">
              닉네임 <span className="font-normal text-navy-400">(선택 · 비우면 &apos;학부모&apos;)</span>
            </span>
            <input
              value={authorName}
              onChange={(event) => setAuthorName(event.target.value)}
              maxLength={30}
              placeholder="예: 수성구 초등맘"
              className="mt-1 h-12 w-full rounded-xl border border-cream-300 bg-white px-3.5 text-sm text-navy placeholder:text-navy-400 focus:border-forest-500 focus:outline-none focus:ring-2 focus:ring-forest-500/20"
            />
          </label>

          {formError && (
            <p className="text-xs font-medium text-rose-600" role="alert">
              {formError}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={submitting}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-cream-300 bg-white text-sm font-semibold text-navy-600 hover:bg-cream-100 disabled:opacity-60"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] flex-[1.4] items-center justify-center rounded-xl bg-forest-700 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
            >
              {submitting ? '등록 중…' : '후기 등록'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
