// 맹모 · 학원 모아보기 — 공용 타입 정의

/** 차량(셔틀) 운행 여부: 미확인 | 운행함 | 운행 안 함 */
export type ShuttleStatus = 'unknown' | 'yes' | 'no';

export type ShuttleFilter = 'all' | ShuttleStatus;

export interface TuitionItem {
  label: string;
  price: number;
}

/** 화면에서 쓰는 학원 데이터 (camelCase, 전국 확장을 위해 sidoCode/sidoName 포함) */
export interface Academy {
  id: string;
  name: string;
  sidoCode: string;
  sidoName: string;
  /** 구·군 (ADMST_ZONE_NM) */
  zone: string;
  /** 동·읍·면 */
  dong: string;
  /** 학원 | 교습소 */
  insti: string;
  /** 분야 코드: exam | art | intl */
  realm: string;
  /** 분야 표시명: 입시·보습 | 예능 | 국제화 */
  realmLabel: string;
  /** 나이스 원문 분야 (예: "입시.검정 및 보습") */
  realmOfficial: string;
  /** 교습계열 (LE_ORD_NM) */
  ord: string;
  /** 교습과정 (LE_CRSE_NM) */
  course: string;
  /** 교습과목 (LE_CRSE_LIST_NM) */
  courseList: string;
  /** 등록상태 (개원 등) */
  status: string;
  /** 정원 */
  capacity: number | null;
  /** 수강료 공개 여부 */
  tuitionOpen: boolean;
  /** 과목별 공식 수강료 */
  tuition: TuitionItem[];
  addrRoad: string;
  addrDetail: string;
  addrFull: string;
  zip: string;
  tel: string | null;
  /** 설립일 YYYYMMDD */
  estbl: string;
  /** 등록일 YYYYMMDD */
  reg: string;
  /** 데이터 기준일 YYYYMMDD */
  load: string;
  /** 셔틀(차량) 운행 여부 */
  shuttleBus: ShuttleStatus;
  lat: number | null;
  lng: number | null;
}

/** 자체 학부모 후기 */
export interface Review {
  id: string;
  academyId: string;
  /** 별점 1~5 */
  rating: number;
  /** 한줄평 */
  headline: string;
  /** 내용 */
  content: string;
  authorName: string;
  /** 작성일 ISO 8601 */
  createdAt: string;
  /** 영수증 사진 주소(경로). 값이 있으면 '영수증 인증' 배지 표시 */
  receiptUrl?: string | null;
  /** 운영진 승인 여부 (공개 목록에는 승인된 후기만 노출) */
  approved?: boolean;
}

/** 제보 유형: 차량 운행 여부 | 학원 정보 수정 | 새 학원 제보 */
export type ReportType = 'shuttle_bus' | 'info_fix' | 'new_academy';

/** 네이버 블로그 후기 검색 결과 항목 */
export interface NaverReviewItem {
  title: string;
  link: string;
  description: string;
  bloggername: string;
  postdate: string;
}

/** supabase/schema.sql 의 academies.row (snake_case) */
export interface AcademyRow {
  id: string;
  name: string;
  sido_code: string;
  sido_name: string;
  zone: string;
  dong: string;
  insti: string;
  realm: string;
  realm_label: string;
  realm_official: string;
  ord: string;
  course: string;
  course_list: string;
  status: string;
  capacity: number | null;
  tuition_open: boolean;
  tuition_items: TuitionItem[] | null;
  addr_road: string;
  addr_detail: string;
  addr_full: string;
  zip: string;
  tel: string | null;
  estbl_ymd: string;
  reg_ymd: string;
  load_dtm: string;
  shuttle_bus: string;
  lat: number | null;
  lng: number | null;
}

/** scripts/fetch_neis_daegu.py 가 만드는 JSON 항목 (일부 필드는 샘플 데이터에 없을 수 있어 옵션) */
export interface RawAcademy {
  id: string;
  name: string;
  sidoCode?: string;
  sidoName?: string;
  zone?: string;
  dong?: string;
  insti?: string;
  realm?: string;
  realmLabel?: string;
  realmOfficial?: string;
  ord?: string;
  course?: string;
  courseList?: string;
  status?: string;
  capacity?: number | null;
  tuitionOpen?: boolean;
  tuition?: TuitionItem[];
  addrRoad?: string;
  addrDetail?: string;
  addrFull?: string;
  zip?: string;
  tel?: string | null;
  estbl?: string;
  reg?: string;
  load?: string;
  shuttleBus?: string;
  lat?: number | null;
  lng?: number | null;
}

export interface ReportPayload {
  academyId: string | null;
  academyName: string;
  zone: string;
  reportType: ReportType;
  shuttleBus: ShuttleStatus;
  content: string;
  contact: string;
}
