import { NextRequest, NextResponse } from 'next/server';
import { getAcademies } from '@/lib/academies';
import { isAgeKey, type AgeKey } from '@/lib/ages';
import { filterAcademies } from '@/lib/filter';
import { isSubjectKey, type SubjectKey } from '@/lib/subjects';
import type { ShuttleFilter } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** 쉼표로 구분된 다중 값 파라미터를 해석한다. ('all'·빈 값은 전체 = 빈 배열) */
function parseMulti(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '' && part !== 'all');
}

/**
 * GET /api/academies?q=&zone=&zones=&subject=&subjects=&age=&ages=&shuttle=&limit=&offset=
 * 추후 모바일 앱(웹뷰/네이티브)에서도 재사용할 수 있는 학원 목록 API.
 * - zones: 쉼표 구분 다중 선택 (예: zones=수성구,달서구) / zone=단일 값도 허용
 * - subjects: korean | english | math | science | social | essay | music | art | pe | coding | study | etc (쉼표 구분 다중)
 * - ages: preschool | elementary | middle | high | adult (쉼표 구분 다중)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const shuttleParam = searchParams.get('shuttle');
  const shuttle: ShuttleFilter =
    shuttleParam === 'yes' || shuttleParam === 'no' || shuttleParam === 'unknown'
      ? shuttleParam
      : 'all';

  const zones = parseMulti(searchParams.get('zones') ?? searchParams.get('zone'));
  const subjects = parseMulti(searchParams.get('subjects') ?? searchParams.get('subject')).filter(
    isSubjectKey,
  ) as SubjectKey[];
  const ages = parseMulti(searchParams.get('ages') ?? searchParams.get('age')).filter(
    isAgeKey,
  ) as AgeKey[];

  const { academies, source } = await getAcademies();
  const filtered = filterAcademies(academies, {
    query: searchParams.get('q') ?? '',
    zones,
    subjects,
    ages,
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
