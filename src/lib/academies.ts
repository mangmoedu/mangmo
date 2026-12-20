import { createClient } from '@supabase/supabase-js';
import sampleRaw from '@/data/sample-academies.json';
import { sortAcademies } from './filter';
import type { Academy, AcademyRow, RawAcademy, ShuttleStatus, TuitionItem } from './types';

function normalizeShuttle(value: unknown): ShuttleStatus {
  return value === 'yes' || value === 'no' || value === 'unknown' ? value : 'unknown';
}

function normalizeCoord(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeTuition(value: unknown): TuitionItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is TuitionItem =>
        !!item &&
        typeof item === 'object' &&
        typeof (item as TuitionItem).label === 'string' &&
        typeof (item as TuitionItem).price === 'number',
    )
    .map((item) => ({ label: item.label, price: item.price }));
}

/** 샘플(또는 수집 스크립트 산출물) JSON 항목 → 화면용 Academy */
export function normalizeAcademy(raw: RawAcademy): Academy {
  return {
    id: String(raw.id),
    name: raw.name ?? '',
    sidoCode: raw.sidoCode ?? 'D10',
    sidoName: raw.sidoName ?? '대구광역시',
    zone: raw.zone ?? '',
    dong: raw.dong ?? '',
    insti: raw.insti ?? '',
    realm: raw.realm ?? '',
    realmLabel: raw.realmLabel ?? '',
    realmOfficial: raw.realmOfficial ?? '',
    ord: raw.ord ?? '',
    course: raw.course ?? '',
    courseList: raw.courseList ?? '',
    status: raw.status ?? '',
    capacity: typeof raw.capacity === 'number' ? raw.capacity : null,
    tuitionOpen: raw.tuitionOpen === true,
    tuition: normalizeTuition(raw.tuition),
    addrRoad: raw.addrRoad ?? '',
    addrDetail: raw.addrDetail ?? '',
    addrFull: raw.addrFull ?? raw.addrRoad ?? '',
    zip: raw.zip ?? '',
    tel: raw.tel ?? null,
    estbl: raw.estbl ?? '',
    reg: raw.reg ?? '',
    load: raw.load ?? '',
    shuttleBus: normalizeShuttle(raw.shuttleBus),
    lat: normalizeCoord(raw.lat),
    lng: normalizeCoord(raw.lng),
  };
}

/** Supabase academies.row(snake_case) → 화면용 Academy */
export function rowToAcademy(row: AcademyRow): Academy {
  return {
    id: String(row.id),
    name: row.name ?? '',
    sidoCode: row.sido_code ?? 'D10',
    sidoName: row.sido_name ?? '대구광역시',
    zone: row.zone ?? '',
    dong: row.dong ?? '',
    insti: row.insti ?? '',
    realm: row.realm ?? '',
    realmLabel: row.realm_label ?? '',
    realmOfficial: row.realm_official ?? '',
    ord: row.ord ?? '',
    course: row.course ?? '',
    courseList: row.course_list ?? '',
    status: row.status ?? '',
    capacity: typeof row.capacity === 'number' ? row.capacity : null,
    tuitionOpen: row.tuition_open === true,
    tuition: normalizeTuition(row.tuition_items),
    addrRoad: row.addr_road ?? '',
    addrDetail: row.addr_detail ?? '',
    addrFull: row.addr_full ?? row.addr_road ?? '',
    zip: row.zip ?? '',
    tel: row.tel ?? null,
    estbl: row.estbl_ymd ?? '',
    reg: row.reg_ymd ?? '',
    load: row.load_dtm ?? '',
    shuttleBus: normalizeShuttle(row.shuttle_bus),
    lat: normalizeCoord(row.lat),
    lng: normalizeCoord(row.lng),
  };
}

/** 환경변수 미설정 시에도 화면을 바로 확인할 수 있는 폴백 샘플 (실제 나이스 수집 48곳) */
export const SAMPLE_ACADEMIES: Academy[] = sortAcademies(
  (sampleRaw as RawAcademy[]).map(normalizeAcademy),
);

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export type AcademySource = 'supabase' | 'sample';

export interface AcademiesResult {
  academies: Academy[];
  source: AcademySource;
}

const PAGE_SIZE = 1000;

/**
 * 학원 목록 로드.
 * - Supabase 환경변수가 설정돼 있으면 academies 테이블 전체를 페이지 단위로 읽어옵니다.
 * - 미설정·연결 실패·빈 테이블이면 샘플 48곳으로 폴백합니다.
 */
export async function getAcademies(): Promise<AcademiesResult> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL as string,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
        {
          auth: { persistSession: false, autoRefreshToken: false },
          // Next.js(Vercel) Data Cache에 Supabase 응답이 묶이지 않도록 항상 no-store로 요청한다.
          // DB 변경(달서구 보정·차량 제보·후기 등)이 배포 환경에서도 즉시 반영된다.
          global: {
            fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
          },
        },
      );

      const rows: AcademyRow[] = [];
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await supabase
          .from('academies')
          .select('*')
          .order('zone', { ascending: true })
          .order('name', { ascending: true })
          .range(from, from + PAGE_SIZE - 1);

        if (error) throw error;
        const page = (data ?? []) as AcademyRow[];
        rows.push(...page);
        if (page.length < PAGE_SIZE) break;
      }

      if (rows.length > 0) {
        return { academies: sortAcademies(rows.map(rowToAcademy)), source: 'supabase' };
      }
      console.warn('[academies] Supabase academies 테이블이 비어 있어 샘플 데이터로 대체합니다.');
    } catch (error) {
      console.error('[academies] Supabase 조회 실패 — 샘플 데이터로 대체합니다.', error);
    }
  }

  return { academies: SAMPLE_ACADEMIES, source: 'sample' };
}
