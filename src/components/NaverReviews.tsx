'use client';

import { useState } from 'react';
import { formatCount, naverBlogSearchUrl, naverMapSearchUrl } from '@/lib/format';
import type { Academy, NaverReviewItem } from '@/lib/types';
import { ExternalLinkIcon } from './Icons';

interface NaverResponse {
  configured?: boolean;
  query?: string;
  total?: number;
  items?: NaverReviewItem[];
  blogSearchUrl?: string;
  message?: string;
}

type LoadState = 'idle' | 'loading' | 'done' | 'unconfigured' | 'error';

/** 학원 상세의 네이버 블로그 후기 — /api/naver-reviews(네이버 검색 API) 연동 */
export default function NaverReviews({ academy }: { academy: Academy }) {
  const [state, setState] = useState<LoadState>('idle');
  const [items, setItems] = useState<NaverReviewItem[]>([]);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [blogSearchUrl, setBlogSearchUrl] = useState(() =>
    naverBlogSearchUrl([academy.name, academy.zone].filter(Boolean).join(' ')),
  );
  const naverMapUrl = naverMapSearchUrl(academy.name, academy.zone);

  const load = async () => {
    if (state === 'loading') return;
    setState('loading');
    setMessage(null);
    try {
      const params = new URLSearchParams({ name: academy.name, zone: academy.zone || '' });
      const response = await fetch(`/api/naver-reviews?${params.toString()}`);
      const data = (await response.json().catch(() => ({}))) as NaverResponse;
      if (data.blogSearchUrl) setBlogSearchUrl(data.blogSearchUrl);

      if (data.configured === false) {
        setItems([]);
        setState('unconfigured');
        setMessage(data.message ?? '네이버 검색 API 키가 설정되면 블로그 후기를 보여드려요.');
        return;
      }
      if (!response.ok) {
        setItems([]);
        setState('error');
        setMessage(data.message ?? '네이버 블로그 후기를 불러오지 못했어요.');
        return;
      }
      const nextItems = data.items ?? [];
      setItems(nextItems);
      setTotal(data.total ?? 0);
      setState('done');
      if (nextItems.length === 0) {
        setMessage('네이버 블로그에서 검색된 후기가 없어요. 아래 버튼으로 직접 검색해 보세요.');
      }
    } catch {
      setItems([]);
      setState('error');
      setMessage('네트워크 오류로 네이버 블로그 후기를 불러오지 못했어요.');
    }
  };

  return (
    <section className="mb-2 mt-5" aria-label="네이버 후기">
      <div className="flex flex-wrap items-end justify-between gap-x-2">
        <h3 className="text-sm font-extrabold text-navy">네이버 블로그 후기</h3>
        <a
          href={naverMapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-forest-700 hover:underline"
        >
          네이버 후기 보기
          <ExternalLinkIcon className="h-3.5 w-3.5" />
        </a>
      </div>
      <p className="text-[11px] leading-relaxed text-navy-400">
        네이버 블로그 검색 API로 찾은 ‘{academy.name}’ 관련 글 상위 5건이에요.
      </p>

      {state === 'idle' && (
        <button
          type="button"
          onClick={load}
          className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-cream-300 bg-white px-4 text-sm font-semibold text-navy-700 transition hover:border-forest-300 hover:text-forest-700 active:scale-[0.98]"
        >
          네이버 블로그 후기 불러오기
        </button>
      )}

      {state === 'loading' && (
        <div className="mt-2 space-y-2" aria-hidden="true">
          <div className="h-16 animate-pulse rounded-2xl bg-cream-100" />
          <div className="h-16 animate-pulse rounded-2xl bg-cream-100" />
        </div>
      )}

      {state === 'done' && items.length > 0 && (
        <>
          <ul className="mt-2 space-y-2">
            {items.map((item, index) => (
              <li key={`${item.link}-${index}`}>
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-2xl border border-cream-200 bg-white p-4 transition hover:border-forest-300 hover:bg-forest-50/40 active:scale-[0.99]"
                >
                  <span className="block text-sm font-bold leading-snug text-navy">{item.title}</span>
                  <span className="mt-1.5 line-clamp-2 block text-xs leading-relaxed text-navy-500">
                    {item.description}
                  </span>
                  <span className="mt-1.5 block text-[11px] text-navy-400">
                    {[item.bloggername, item.postdate].filter(Boolean).join(' · ')}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {total > items.length && (
            <p className="mt-1.5 text-[11px] text-navy-400">
              네이버 블로그 전체 {formatCount(total)}건 중 상위 {items.length}건
            </p>
          )}
        </>
      )}

      {(state === 'unconfigured' || state === 'error' || (state === 'done' && items.length === 0)) &&
        message && (
          <p className="mt-2 rounded-2xl border border-dashed border-cream-400 bg-cream-50 px-4 py-3 text-xs leading-relaxed text-navy-500">
            {message}
          </p>
        )}

      <div className="mt-2 flex flex-wrap gap-2">
        <a
          href={blogSearchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-cream-300 bg-white px-3 text-xs font-semibold text-navy-700 hover:border-forest-300 hover:text-forest-700"
        >
          네이버 블로그에서 더 보기
          <ExternalLinkIcon className="h-3.5 w-3.5" />
        </a>
        {(state === 'done' || state === 'error' || state === 'unconfigured') && (
          <button
            type="button"
            onClick={load}
            className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-cream-300 bg-white px-4 text-xs font-semibold text-navy-600 hover:border-forest-300 hover:text-forest-700"
          >
            다시 불러오기
          </button>
        )}
      </div>
    </section>
  );
}
