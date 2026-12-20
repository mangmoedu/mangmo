import { NextRequest, NextResponse } from 'next/server';
import { getServerSupabase } from '@/lib/supabase-server';
import type { Review } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** 영수증 사진 최대 크기 (5MB) */
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const RECEIPT_BUCKET = 'receipts';

/** 업로드된 영수증 사진을 운영진 확인 후 게시한다는 안내 문구 */
const PENDING_MESSAGE = '영수증 인증 후기가 접수됐어요! 운영진 확인 후 게시됩니다.';

const MIME_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

const IMAGE_EXTENSION_RE = /\.(jpe?g|png|webp|gif|heic|heif)$/i;

interface ReviewRow {
  id: string;
  academy_id: string;
  rating: number;
  headline: string;
  content: string;
  author_name: string;
  created_at: string;
  receipt_url?: string | null;
  approved?: boolean | null;
}

const REVIEW_COLUMNS = 'id, academy_id, rating, headline, content, author_name, receipt_url, approved, created_at';
const LEGACY_REVIEW_COLUMNS = 'id, academy_id, rating, headline, content, author_name, created_at';

function rowToReview(row: ReviewRow): Review {
  return {
    id: row.id,
    academyId: row.academy_id,
    rating: row.rating,
    headline: row.headline ?? '',
    content: row.content ?? '',
    authorName: row.author_name ?? '학부모',
    createdAt: row.created_at,
    receiptUrl: typeof row.receipt_url === 'string' && row.receipt_url ? row.receipt_url : null,
    approved: row.approved !== false,
  };
}

/** 이미지 파일인지 확인 (모바일 HEIC 등 파일명만 오는 경우도 허용) */
function isImageFile(file: File): boolean {
  if (file.type) return file.type.toLowerCase().startsWith('image/');
  return IMAGE_EXTENSION_RE.test(file.name ?? '');
}

function receiptExtension(file: File): string {
  const byMime = MIME_EXTENSION[file.type.toLowerCase()];
  if (byMime) return byMime;
  const name = file.name ?? '';
  const match = IMAGE_EXTENSION_RE.exec(name);
  if (match) return match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  return 'jpg';
}

/** GET /api/reviews?academyId=<학원 id> — 승인된 자체 학부모 후기 목록 (영수증 인증 후기 포함) */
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

  // 운영진 승인(approved = true)된 후기만 공개 (RLS 정책도 동일하게 막고 있음)
  const { data, error } = await supabase
    .from('reviews')
    .select(REVIEW_COLUMNS)
    .eq('academy_id', academyId)
    .eq('approved', true)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    // upgrade_v2.sql 실행 전(approved/receipt_url 컬럼 없음)이면 예전 컬럼으로 폴백
    if (error.code === '42703') {
      const legacy = await supabase
        .from('reviews')
        .select(LEGACY_REVIEW_COLUMNS)
        .eq('academy_id', academyId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (!legacy.error) {
        return NextResponse.json({
          configured: true,
          items: ((legacy.data ?? []) as ReviewRow[]).map(rowToReview),
        });
      }
    }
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

/**
 * POST /api/reviews — 영수증 인증 후기 접수 (multipart/form-data)
 * - 필수: academyId, rating, headline, receipt(이미지 파일, 5MB 이하)
 * - receipt 사진을 Storage 'receipts' 버킷에 업로드하고, 후기는 approved = false(승인 대기)로 저장
 */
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

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'invalid_form', message: '요청 형식이 올바르지 않습니다.' },
      { status: 400 },
    );
  }

  const getText = (key: string, max: number): string => {
    const value = form.get(key);
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
  };

  const academyId = getText('academyId', 40);
  const rating = Number(getText('rating', 4));
  const headline = getText('headline', 200);
  const content = getText('content', 4000);
  const rawAuthor = getText('authorName', 100);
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

  // 영수증 사진 필수 검증
  const receiptValue = form.get('receipt');
  if (!receiptValue || typeof receiptValue === 'string') {
    return NextResponse.json(
      { error: 'missing_receipt', message: '영수증 또는 수강료 이체내역 사진을 첨부해 주세요.' },
      { status: 400 },
    );
  }
  const receipt = receiptValue;
  if (receipt.size <= 0) {
    return NextResponse.json(
      { error: 'empty_receipt', message: '영수증 사진 파일이 비어 있어요. 다시 골라 주세요.' },
      { status: 400 },
    );
  }
  if (receipt.size > MAX_RECEIPT_BYTES) {
    return NextResponse.json(
      { error: 'receipt_too_large', message: '영수증 사진은 5MB 이하만 올릴 수 있어요.' },
      { status: 400 },
    );
  }
  if (!isImageFile(receipt)) {
    return NextResponse.json(
      { error: 'invalid_receipt_type', message: '영수증은 이미지 파일(JPG·PNG 등)만 올릴 수 있어요.' },
      { status: 400 },
    );
  }

  // 1) Storage 'receipts' 버킷에 영수증 사진 업로드 (비공개 버킷 — anon은 업로드만 가능)
  const safeAcademy = academyId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  const unique =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const objectPath = `${safeAcademy}/${Date.now()}-${unique}.${receiptExtension(receipt)}`;

  const { error: uploadError } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .upload(objectPath, receipt, {
      contentType: receipt.type || 'image/jpeg',
      upsert: false,
    });

  if (uploadError) {
    console.error('[reviews] receipt upload failed', uploadError);
    const missingBucket =
      uploadError.message?.toLowerCase().includes('bucket') ||
      (uploadError as { statusCode?: string }).statusCode === '404';
    return NextResponse.json(
      {
        error: 'upload_failed',
        message: missingBucket
          ? '영수증 사진 저장소가 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.'
          : '영수증 사진을 업로드하지 못했어요. 잠시 후 다시 시도해 주세요.',
      },
      { status: 500 },
    );
  }

  // 비공개 버킷 주소 (운영진이 대시보드에서 확인할 때 경로를 알아볼 수 있도록 저장)
  const receiptUrl = supabase.storage.from(RECEIPT_BUCKET).getPublicUrl(objectPath).data.publicUrl;

  // 2) 후기는 운영진 승인 전까지 비공개(approved = false)로 저장
  const { error: insertError } = await supabase.from('reviews').insert({
    academy_id: academyId,
    rating,
    headline,
    content,
    author_name: authorName,
    receipt_url: receiptUrl,
    approved: false,
  });

  if (insertError) {
    console.error('[reviews] insert failed', insertError);
    if (insertError.code === '23503') {
      return NextResponse.json(
        { error: 'academy_not_found', message: '학원 정보를 찾을 수 없어요.' },
        { status: 400 },
      );
    }
    if (insertError.code === '42703') {
      return NextResponse.json(
        {
          error: 'not_upgraded',
          message: '영수증 인증 후기 저장소가 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.',
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: 'insert_failed', message: '후기를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.' },
      { status: 500 },
    );
  }

  return NextResponse.json(
    { configured: true, ok: true, approved: false, message: PENDING_MESSAGE },
    { status: 201 },
  );
}
