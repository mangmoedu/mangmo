'use client';

import { BRAND, INSTAGRAM_URL } from '@/lib/constants';
import { InstagramIcon, PlusIcon } from './Icons';

interface HeaderProps {
  onReport: () => void;
}

/** 상단 헤더 — 맹모 브랜딩 · 인스타그램 링크 · 학원·차량 제보 */
export default function Header({ onReport }: HeaderProps) {
  return (
    <header className="relative z-30 border-b border-cream-300/70 bg-cream/90 backdrop-blur sm:sticky sm:top-0">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-navy sm:text-xl">{BRAND.title}</h1>
          <p className="mt-0.5 text-xs leading-relaxed text-navy-500 sm:text-[13px]">{BRAND.subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-navy-200 bg-white px-4 text-sm font-semibold text-navy-700 transition hover:border-forest-300 hover:text-forest-700 active:scale-[0.98] sm:flex-none"
          >
            <InstagramIcon className="h-4 w-4" />
            @mangmo_edu 인스타
          </a>
          <button
            type="button"
            onClick={onReport}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-forest-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-800 active:scale-[0.98] sm:flex-none"
          >
            <PlusIcon className="h-4 w-4" />
            학원·차량 제보
          </button>
        </div>
      </div>
    </header>
  );
}
