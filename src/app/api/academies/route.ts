import { NextRequest, NextResponse } from 'next/server';
import { getAcademies } from '@/lib/academies';
import { filterAcademies } from '@/lib/filter';
import { isSubjectKey, type SubjectFilter } from '@/lib/subjects';
import type { ShuttleFilter } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * GET /api/academies?q=&zone=&subject=&shuttle=&limit=&offset=
 * 추후 모바일 앱(웹뷰/네이티브)에서도 재사용할 수 있는 학원 목록 API.
 * subject: korean | english | math | science | social | essay | music | art | pe | coding | study | etc
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const shuttleParam = searchParams.get('shuttle');
  const shuttle: ShuttleFilter =
    shuttleParam === 'yes' || shuttleParam === 'no' || shuttleParam === 'unknown'
      ? shuttleParam
      : 'all';
  const subjectParam = searchParams.get('subject') ?? 'all';
  const subject: SubjectFilter = isSubjectKey(subjectParam) ? subjectParam : 'all';

  const { academies, source } = await getAcademies();
  const filtered = filterAcademies(academies, {
    query: searchParams.get('q') ?? '',
    zone: searchParams.get('zone') ?? 'all',
    subject,
    shuttle,
  });

  const rawLimit = Number(searchParams.get('limit') ?? 60);
  const rawOffset = Number(searchParams.get('offset') ?? 0);
  const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : 60, 1), 500);
  const offset = Math.max(Number.isFinite(rawOffset) ? rawOffset : 0, 0);

  return NextResponse.json({
    source,
    total: filtered.length,
    limit,
    offset,
    items: filtered.slice(offset, offset + limit),
  });
}
