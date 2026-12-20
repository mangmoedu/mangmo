import { NextRequest, NextResponse } from 'next/server';
import { getServerSupabase } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

const REPORT_TYPES = ['shuttle_bus', 'info_fix', 'new_academy'] as const;
const SHUTTLE_VALUES = ['unknown', 'yes', 'no'] as const;

/** POST /api/reports — 차량 운행 여부 / 학원 정보 제보 */
export async function POST(request: NextRequest) {
  const supabase = getServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      {
        error: 'not_configured',
        message: 'Supabase가 연결되기 전에는 제보를 서버에 저장할 수 없어요.',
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
  const reportType = typeof input.reportType === 'string' ? input.reportType : '';
  const academyId = typeof input.academyId === 'string' ? input.academyId.trim() : '';
  const academyName = typeof input.academyName === 'string' ? input.academyName.trim() : '';
  const zone = typeof input.zone === 'string' ? input.zone.trim() : '';
  const shuttleBus = typeof input.shuttleBus === 'string' ? input.shuttleBus : 'unknown';
  const content = typeof input.content === 'string' ? input.content.trim() : '';
  const contact = typeof input.contact === 'string' ? input.contact.trim().slice(0, 100) : '';

  if (!REPORT_TYPES.includes(reportType as (typeof REPORT_TYPES)[number])) {
    return NextResponse.json(
      { error: 'invalid_report_type', message: '제보 유형을 선택해 주세요.' },
      { status: 400 },
    );
  }
  if (!SHUTTLE_VALUES.includes(shuttleBus as (typeof SHUTTLE_VALUES)[number])) {
    return NextResponse.json(
      { error: 'invalid_shuttle_bus', message: '차량 운행 값이 올바르지 않습니다.' },
      { status: 400 },
    );
  }
  if (academyName.length < 1 || academyName.length > 100) {
    return NextResponse.json(
      { error: 'invalid_academy_name', message: '학원명을 1~100자로 입력해 주세요.' },
      { status: 400 },
    );
  }
  if (content.length < 2 || content.length > 2000) {
    return NextResponse.json(
      { error: 'invalid_content', message: '제보 내용은 2~2000자로 입력해 주세요.' },
      { status: 400 },
    );
  }

  const payload = {
    academy_id: academyId || null,
    academy_name: academyName,
    zone,
    report_type: reportType,
    // 차량 제보가 아니면 shuttle_bus는 unknown으로 저장
    shuttle_bus: reportType === 'shuttle_bus' ? shuttleBus : 'unknown',
    content,
    contact,
  };

  let { error } = await supabase.from('reports').insert(payload);

  // academies에 없는 id(예: 샘플·신규 학원)라 FK 오류가 나면 academy_id 없이 한 번 더 저장
  if (error && error.code === '23503' && payload.academy_id) {
    ({ error } = await supabase.from('reports').insert({ ...payload, academy_id: null }));
  }

  if (error) {
    console.error('[reports] insert failed', error);
    return NextResponse.json(
      { error: 'insert_failed', message: '제보를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.' },
      { status: 500 },
    );
  }

  return NextResponse.json({ configured: true, ok: true }, { status: 201 });
}
