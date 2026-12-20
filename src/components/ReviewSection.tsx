'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { formatIsoDate } from '@/lib/format';
import type { Academy, Review } from '@/lib/types';
import { PlusIcon, StarIcon } from './Icons';

/** Supabase 미설정 시 이 브라우저(localStorage)에만 저장하는 체험용 키 */
const DEMO_STORAGE_KEY = 'mangmo.demo.reviews.v1';

/** 영수증 사진 최대 크기 (5MB) */
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const IMAGE_EXTENSION_RE = /\.(jpe?g|png|webp|gif|heic|heif)$/i;

/** 영수증 첨부 안내 문구 (요청 문구 그대로) */
const RECEIPT_GUIDE = '카드번호·이름 등 개인정보는 가리고 올려 주세요. 운영진 확인 후 게시됩니다.';
/** 접수 완료 안내 문구 (요청 문구 그대로) */
const PENDING_SUCCESS = '영수증 인증 후기가 접수됐어요! 운영진 확인 후 게시됩니다.';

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
  ok?: boolean;
  item?: Review;
  message?: string;
}

/** 학원 상세의 자체 학부모 후기 — 목록 + 영수증 인증 후기 작성 UI */
export default function ReviewSection({ academy }: { academy: Academy }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [mode, setMode] = useState<Mode>('loading');
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [headline, setHeadline] = useState('');
  const [content, setContent] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const receiptInputId = `review-receipt-${academy.id}`;

  // 미리보기 objectURL은 바뀌거나 화면을 떠날 때 해제
  useEffect(() => {
    return () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    };
  }, [receiptPreview]);

  const clearReceipt = () => {
    setReceiptFile(null);
    setReceiptPreview(null);
    setReceiptError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  useEffect(() => {
    let cancelled = false;
    setMode('loading');
    setReviews([]);
    setNotice(null);
    setFormOpen(false);
    setFormError(null);
    setSuccess(null);
    setReceiptFile(null);
    setReceiptPreview(null);
    setReceiptError(null);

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

  const handleReceiptChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setReceiptError(null);
    if (!file) {
      clearReceipt();
      return;
    }
    const isImage = file.type
      ? file.type.toLowerCase().startsWith('image/')
      : IMAGE_EXTENSION_RE.test(file.name);
    if (!isImage) {
      setReceiptError('영수증은 이미지 파일(JPG·PNG 등)만 올릴 수 있어요.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setReceiptError('영수증 사진은 5MB 이하만 올릴 수 있어요.');
      event.target.value = '';
      return;
    }
    setReceiptFile(file);
    setReceiptPreview(URL.createObjectURL(file));
  };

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
    if (!receiptFile) {
      setFormError('영수증 또는 수강료 이체내역 사진을 첨부해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'server') {
        const formData = new FormData();
        formData.append('academyId', academy.id);
        formData.append('rating', String(rating));
        formData.append('headline', trimmedHeadline);
        formData.append('content', trimmedContent);
        formData.append('authorName', trimmedAuthor);
        formData.append('receipt', receiptFile);

        const response = await fetch('/api/reviews', { method: 'POST', body: formData });
        const data = (await response.json().catch(() => ({}))) as PostReviewResponse;
        if (!response.ok || !data.ok) {
          throw new Error(data.message ?? '후기를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
        }
        // 운영진 승인 전에는 목록에 바로 추가하지 않고 접수 안내만 보여줍니다.
        setSuccess(data.message ?? PENDING_SUCCESS);
      } else {
        // 체험 모드: 사진은 서버에 올리지 않고 이 브라우저에만 저장
        const item: Review = {
          id: `demo-${Date.now()}`,
          academyId: academy.id,
          rating,
          headline: trimmedHeadline,
          content: trimmedContent,
          authorName: trimmedAuthor || '학부모',
          createdAt: new Date().toISOString(),
          receiptUrl: 'local-demo',
          approved: true,
        };
        const map = loadDemoReviews();
        map[academy.id] = [item, ...(map[academy.id] ?? [])];
        saveDemoReviews(map);
        setReviews((prev) => [item, ...prev]);
        setSuccess('영수증 인증 후기가 접수됐어요! (체험 모드 — 사진은 이 브라우저에만 저장돼요.)');
      }
      setHeadline('');
      setContent('');
      setAuthorName('');
      setRating(5);
      clearReceipt();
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
          아직 후기가 없어요. 영수증 인증 후기로 첫 후기를 남겨 주세요.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-2xl border border-cream-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-0.5" aria-label={`별점 ${review.rating}점`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <StarIcon
                        key={n}
                        className={`h-3.5 w-3.5 ${n <= review.rating ? 'text-amber-500' : 'text-cream-300'}`}
                      />
                    ))}
                  </span>
                  {review.receiptUrl && (
                    <span className="inline-flex items-center gap-0.5 rounded-full border border-forest-200 bg-forest-50 px-2 py-0.5 text-[10px] font-semibold text-forest-700">
                      🧾 영수증 인증
                    </span>
                  )}
                </div>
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
        <p
          className="mt-2 rounded-xl bg-forest-50 px-3 py-2 text-xs font-medium text-forest-700"
          role="status"
        >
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
          영수증 인증 후기 작성하기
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

          {/* 영수증 인증 — 학원 영수증 또는 수강료 이체내역 사진 첨부 (필수) */}
          <div>
            <span className="block text-xs font-semibold text-navy-600">
              영수증 사진 <span className="font-normal text-navy-400">(필수 · 5MB 이하)</span>
            </span>
            <p className="mt-1 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
              {RECEIPT_GUIDE}
            </p>
            <input
              id={receiptInputId}
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleReceiptChange}
              className="sr-only"
            />

            {receiptPreview ? (
              <div className="mt-2 rounded-xl border border-cream-300 bg-white p-2.5">
                <div className="overflow-hidden rounded-lg bg-cream-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={receiptPreview}
                    alt="영수증 사진 미리보기"
                    className="max-h-48 w-full object-contain"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[11px] text-navy-500">
                    {receiptFile?.name ?? '영수증 사진'}
                  </span>
                  <div className="flex shrink-0 gap-1.5">
                    <label
                      htmlFor={receiptInputId}
                      className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full border border-cream-300 bg-white px-3 text-xs font-semibold text-navy-600 hover:bg-cream-100"
                    >
                      사진 변경
                    </label>
                    <button
                      type="button"
                      onClick={clearReceipt}
                      className="inline-flex min-h-[36px] items-center rounded-full border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                    >
                      삭제
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <label
                htmlFor={receiptInputId}
                className="mt-2 flex min-h-[92px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-cream-400 bg-white px-3 py-4 text-center transition hover:border-forest-300 hover:bg-forest-50/60"
              >
                <span className="text-sm font-semibold text-navy-700">📷 영수증·이체내역 사진 첨부</span>
                <span className="mt-0.5 text-[11px] text-navy-400">
                  학원 영수증 또는 수강료 이체내역 캡처 (이미지 · 5MB 이하)
                </span>
              </label>
            )}
            {receiptError && (
              <p className="mt-1 text-xs font-medium text-rose-600" role="alert">
                {receiptError}
              </p>
            )}
          </div>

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
              disabled={submitting || !receiptFile}
              title={!receiptFile ? '영수증 사진을 첨부해야 등록할 수 있어요' : undefined}
              className="inline-flex min-h-[44px] flex-[1.4] items-center justify-center rounded-xl bg-forest-700 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
            >
              {submitting ? '접수 중…' : '후기 등록'}
            </button>
          </div>
          {!receiptFile && (
            <p className="text-center text-[11px] text-navy-400">
              영수증 사진을 첨부하면 등록 버튼이 활성화돼요.
            </p>
          )}
        </form>
      )}
    </section>
  );
}
