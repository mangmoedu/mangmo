import { NextRequest, NextResponse } from 'next/server';
import { getServerSupabase } from '@/lib/supabase-server';
import type { Review } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface ReviewRow {
  id: string;
  academy_id: string;
  rating: number;
  headline: string;
  content: string;
  author_name: string;
  created_at: string;
}

const REVIEW_COLUMNS = 'id, academy_id, rating, headline, content, author_name, created_at';

function rowToReview(row: ReviewRow): Review {
  return {
    id: row.id,
    academyId: row.academy_id,
    rating: row.rating,
    headline: row.headline ?? '',
    content: row.content ?? '',
    authorName: row.author_name ?? '학부모',
    createdAt: row.created_at,
  };
}

/** GET /api/reviews?academyId=<학원 id> — 자체 학부모 후기 목록 */
export async function GET(request: NextRequest) {
  const academyId = (new URL(request.url).searchParams.get('academyId') ?? '').trim();
  if (!academyId) {
    return NextResponse.json(
      { error: 'missing_academy_id', message: 'academyId가 필요합니다.' },
      { status: 400 },
    );
  }

  const supabase = getServerSupabase();
  if (!supabase) {
    // Supabase 미설정 → 화면은 체험 모드(localStorage)로 동작
    return NextResponse.json({ configured: false, items: [] });
  }

  const { data, error } = await supabase
    .from('reviews')
    .select(REVIEW_COLUMNS)
    .eq('academy_id', academyId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('[reviews] select failed', error);
    return NextResponse.json(
      { configured: true, items: [], message: '후기를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.' },
      { status: 500 },
    );
  }

  return NextResponse.json({
    configured: true,
    items: ((data ?? []) as ReviewRow[]).map(rowToReview),
  });
}

/** POST /api/reviews — 자체 학부모 후기 작성 */
export async function POST(request: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      {
        error: 'not_configured',
        message: 'Supabase가 연결되기 전에는 후기를 서버에 저장할 수 없어요.',
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'invalid_json', message: '요청 형식이 올바르지 않습니다.' },
      { status: 400 },
    );
  }

  const input = (body ?? {}) as Record<string, unknown>;
  const academyId = typeof input.academyId === 'string' ? input.academyId.trim() : '';
  const rating = typeof input.rating === 'number' ? Math.round(input.rating) : NaN;
  const headline = typeof input.headline === 'string' ? input.headline.trim() : '';
  const content = typeof input.content === 'string' ? input.content.trim() : '';
  const rawAuthor = typeof input.authorName === 'string' ? input.authorName.trim() : '';
  const authorName = (rawAuthor || '학부모').slice(0, 30);

  if (!academyId) {
    return NextResponse.json(
      { error: 'missing_academy_id', message: '학원 정보가 없어요.' },
      { status: 400 },
    );
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json(
      { error: 'invalid_rating', message: '별점은 1~5점 사이로 선택해 주세요.' },
      { status: 400 },
    );
  }
  if (headline.length < 1 || headline.length > 80) {
    return NextResponse.json(
      { error: 'invalid_headline', message: '한줄평은 1~80자로 입력해 주세요.' },
      { status: 400 },
    );
  }
  if (content.length > 2000) {
    return NextResponse.json(
      { error: 'invalid_content', message: '내용은 2000자 이내로 입력해 주세요.' },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from('reviews')
    .insert({
      academy_id: academyId,
      rating,
      headline,
      content,
      author_name: authorName,
    })
    .select(REVIEW_COLUMNS)
    .single();

  if (error || !data) {
    console.error('[reviews] insert failed', error);
    return NextResponse.json(
      { error: 'insert_failed', message: '후기를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.' },
      { status: 500 },
    );
  }

  return NextResponse.json({ configured: true, item: rowToReview(data as ReviewRow) }, { status: 201 });
}
