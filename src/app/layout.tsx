import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Analytics } from '@vercel/analytics/next';
import { BRAND } from '@/lib/constants';
import './globals.css';

export const metadata: Metadata = {
  title: BRAND.pageTitle,
  description: BRAND.description,
  applicationName: BRAND.pageTitle,
  openGraph: {
    title: BRAND.pageTitle,
    description: BRAND.description,
    type: 'website',
    locale: 'ko_KR',
    siteName: BRAND.pageTitle,
  },
  twitter: {
    card: 'summary',
    title: BRAND.pageTitle,
    description: BRAND.description,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FAF8F5',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <head>
        {/* Pretendard 웹폰트 (로드 실패 시 시스템 한글 폰트로 자연스럽게 폴백) */}
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-dvh bg-cream text-navy">
        {children}
        {/* Vercel Web Analytics — 방문자 수·페이지뷰 (Vercel 프로젝트에서 Analytics 켜면 집계) */}
        <Analytics />
      </body>
    </html>
  );
}
