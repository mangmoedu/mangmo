import type { TuitionItem } from './types';

/** 8007 → "8,007" (서버·클라이언트 출력이 항상 같도록 직접 포맷) */
export function formatCount(value: number): string {
  const n = Math.round(value);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 190000 → "190,000원" (서버·클라이언트 출력이 항상 같도록 직접 포맷) */
export function formatPrice(value: number): string {
  const n = Math.round(value);
  const sign = n < 0 ? '-' : '';
  return `${sign}${Math.abs(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')}원`;
}

/** 수강료 목록 → "월 190,000원 ~ 280,000원" (값이 없으면 null) */
export function tuitionRange(items: TuitionItem[]): string | null {
  const prices = items.map((item) => item.price).filter((p) => Number.isFinite(p) && p > 0);
  if (prices.length === 0) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return `월 ${formatPrice(min)}`;
  return `월 ${formatPrice(min)} ~ ${formatPrice(max)}`;
}

/** "20090911" → "2009.09.11" (형식이 다르면 빈 문자열) */
export function formatYmd(ymd: string | null | undefined): string {
  const s = (ymd ?? '').trim();
  if (!/^\d{8}$/.test(s)) return '';
  return `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}`;
}

/** ISO 작성일 → "2026.12.20" */
export function formatIsoDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
}

/** 전화번호 → tel: 링크용 (숫자가 없으면 null) */
export function telHref(tel: string | null | undefined): string | null {
  if (!tel) return null;
  const digits = tel.replace(/[^0-9+]/g, '');
  return digits ? `tel:${digits}` : null;
}

/** 네이버 지도에서 학원 검색(리뷰·후기 바로보기) 링크 */
export function naverMapSearchUrl(name: string, zone?: string): string {
  const query = [name, zone].filter(Boolean).join(' ').trim();
  return `https://map.naver.com/p/search/${encodeURIComponent(query)}`;
}

/** 네이버 블로그 검색 링크 */
export function naverBlogSearchUrl(query: string): string {
  return `https://search.naver.com/search.naver?where=blog&query=${encodeURIComponent(query)}`;
}
