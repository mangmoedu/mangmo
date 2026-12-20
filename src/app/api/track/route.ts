import { NextRequest, NextResponse } from 'next/server';
import { getServerSupabase } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

const FILTER_TYPES = ['zone', 'subject', 'age', 'shuttle'] as const;

function clip(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

interface SearchLogRow {
  event_type: 'search' | 'filter' | 'view_academy';
  keyword?: string;
  filter_type?: string;
  filter_value?: string;
  academy_id?: string;
  academy_name?: string;
}

/**
 * POST /api/track — 방문자 검색어·필터·학원 조회 이벤트를 public.search_logs 에 비공개로 기록.
 * - anon 키 + RLS(insert만 허용)로 저장하며, 일반 방문자는 이 테이블을 조회할 수 없습니다.
 * - 로그 저장 실패가 화면에 영향을 주지 않도록 항상 조용히 응답합니다.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const input = (body ?? {}) as Record<string, unknown>;
  const event = typeof input.event === 'string' ? input.event : '';

  let row: SearchLogRow;
  if (event === 'search') {
    const keyword = clip(input.keyword, 100);
    if (!keyword) return NextResponse.json({ ok: false }, { status: 400 });
    row = { event_type: 'search', keyword };
  } else if (event === 'filter') {
    const filterType = clip(input.filterType, 20);
    if (!FILTER_TYPES.includes(filterType as (typeof FILTER_TYPES)[number])) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    row = {
      event_type: 'filter',
      filter_type: filterType,
      filter_value: clip(input.value, 200),
    };
  } else if (event === 'view_academy') {
    const academyId = clip(input.academyId, 40);
    const academyName = clip(input.academyName, 120);
    if (!academyId && !academyName) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    row = { event_type: 'view_academy', academy_id: academyId, academy_name: academyName };
  } else {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    // Supabase 미설정(체험 모드)에서는 저장하지 않고 조용히 성공 처리
    return NextResponse.json({ ok: true, configured: false });
  }

  const { error } = await supabase.from('search_logs').insert(row);
  if (error) {
    // upgrade_v2.sql 실행 전(테이블 없음) 포함 — 로그 실패는 조용히 넘어감
    console.error('[track] insert failed', error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
