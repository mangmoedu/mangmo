'use client';

import { naverMapSearchUrl } from '@/lib/format';
import type { Academy } from '@/lib/types';
import { ExternalLinkIcon } from './Icons';

/** 학원 상세의 네이버 후기 — 네이버 지도/검색 후기로 이동하는 링크 버튼 */
export default function NaverReviews({ academy }: { academy: Academy }) {
  const naverMapUrl = naverMapSearchUrl(academy.name, academy.zone);

  return (
    <section className="mt-5" aria-label="네이버 후기">
      <a
        href={naverMapUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl border border-forest-200 bg-forest-50 px-4 text-sm font-semibold text-forest-700 transition hover:border-forest-300 hover:bg-forest-100 active:scale-[0.98]"
      >
        <ExternalLinkIcon className="h-4 w-4" />
        네이버 후기 보기
      </a>
    </section>
  );
}
