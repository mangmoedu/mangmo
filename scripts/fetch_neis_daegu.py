#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""나이스(NEIS) 교육정보 개방포털 '학원·교습소 현황(acaInsTiInfo)' 수집 스크립트 (대구 우선, 전국 확장 가능)

환경변수 NEIS_API_KEY(또는 --key)로 나이스 Open API를 페이지 단위(pSize=1000)로 호출해
학원·교습소 데이터를 정제한 뒤 data/daegu_academies.json 으로 저장합니다.

사용 예:
    export NEIS_API_KEY=발급받은_인증키
    python3 scripts/fetch_neis_daegu.py
    python3 scripts/fetch_neis_daegu.py --csv data/daegu_academies.csv
    python3 scripts/fetch_neis_daegu.py --sido B10 --sido-name 서울특별시   # 전국 확장(시·도별)

인증키 발급: https://open.neis.go.kr/portal/guide/apiGuidePage.do
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent
API_URL = "https://open.neis.go.kr/hub/acaInsTiInfo"
PAGE_SIZE = 1000
KST = timezone(timedelta(hours=9))

# 나이스 시·도교육청 코드 → 시·도 표시명 (전국 확장 대비)
SIDO_NAME_BY_CODE: dict[str, str] = {
    "B10": "서울특별시",
    "C10": "부산광역시",
    "D10": "대구광역시",
    "E10": "인천광역시",
    "F10": "광주광역시",
    "G10": "대전광역시",
    "H10": "울산광역시",
    "I10": "세종특별자치시",
    "J10": "경기도",
    "K10": "강원특별자치도",
    "L10": "충청북도",
    "M10": "충청남도",
    "N10": "전북특별자치도",
    "O10": "전라남도",
    "P10": "경상북도",
    "Q10": "경상남도",
    "R10": "제주특별자치도",
}

# 나이스 분야(REALM_SC_NM) → (코드, 표시명)
REALM_MAP: dict[str, tuple[str, str]] = {
    "입시.검정 및 보습": ("exam", "입시·보습"),
    "예능(대)": ("art", "예능"),
    "국제화": ("intl", "국제화"),
    "종합(대)": ("comprehensive", "종합"),
    "직업기술": ("vocational", "직업기술"),
    "기예(대)": ("arts", "기예"),
    "인문사회(대)": ("humanities", "인문사회"),
    "독서실": ("reading", "독서실"),
    "정보": ("info", "정보"),
    "기타(대)": ("etc", "기타"),
}
REALM_FALLBACK: tuple[tuple[str, tuple[str, str]], ...] = (
    ("예능", ("art", "예능")),
    ("국제", ("intl", "국제화")),
    ("입시", ("exam", "입시·보습")),
    ("보습", ("exam", "입시·보습")),
)

DAEGU_ZONES = ["수성구", "달서구", "중구", "북구", "동구", "서구", "남구", "달성군", "군위군"]
ZONE_ORDER = {z: i for i, z in enumerate(DAEGU_ZONES)}
REALM_ORDER = {
    "exam": 0,
    "art": 1,
    "intl": 2,
    "comprehensive": 3,
    "vocational": 4,
    "arts": 5,
    "humanities": 6,
    "reading": 7,
    "info": 8,
    "etc": 9,
}

# 동·음·면 이름은 '상동', '중동'처럼 두 글자인 경우도 있어 {1,8}로 허용
DONG_RE = re.compile(r"(?:[가-힣]{1,8}(?:동|읍|면)\d*가?|[가-힣]{1,8}로\d+가)")
ZONE_RE = re.compile(r"^[가-힣]+?(?:구|군)$")

# --csv 로 내보낼 때의 헤더 (supabase/schema.sql 의 academies 컬럼명과 동일)
CSV_COLUMNS = [
    "id",
    "name",
    "sido_code",
    "sido_name",
    "zone",
    "dong",
    "insti",
    "realm",
    "realm_label",
    "realm_official",
    "ord",
    "course",
    "course_list",
    "status",
    "capacity",
    "tuition_open",
    "tuition_items",
    "addr_road",
    "addr_detail",
    "addr_full",
    "zip",
    "tel",
    "estbl_ymd",
    "reg_ymd",
    "load_dtm",
    "shuttle_bus",
    "lat",
    "lng",
]


def load_env_files() -> None:
    """프로젝트 루트의 .env.local / .env 를 읽어 미설정 환경변수만 채웁니다."""
    for name in (".env.local", ".env"):
        path = PROJECT_ROOT / name
        if not path.is_file():
            continue
        try:
            lines = path.read_text(encoding="utf-8").splitlines()
        except OSError:
            continue
        for line in lines:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value


def clean(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    return "" if text.lower() == "null" else text


def map_realm(official: str) -> tuple[str, str]:
    if official in REALM_MAP:
        return REALM_MAP[official]
    for needle, mapped in REALM_FALLBACK:
        if needle in official:
            return mapped
    return ("other", official or "기타")


def extract_zone(addr_road: str, sido_name: str) -> str:
    """ADMST_ZONE_NM이 비어 있는 소수 학원은 도로명 주소에서 구·군을 보완합니다.
    예: '대구광역시 남구 현충로 243' → '남구'"""
    tokens = addr_road.split()
    if len(tokens) >= 2 and tokens[0].startswith(sido_name[:2]):
        if ZONE_RE.fullmatch(tokens[1]):
            return tokens[1]
    return ""


def extract_dong(addr_detail: str, addr_road: str) -> str:
    """상세주소 괄호 안(예: '2층 (만촌동)') 또는 도로명 주소에서 동·읍·면을 추출합니다."""
    for text in (addr_detail or "", addr_road or ""):
        for match in re.finditer(r"\(([^)]+)\)", text):
            for part in re.split(r"[,\s]+", match.group(1)):
                if DONG_RE.fullmatch(part) and not part.endswith("상가동"):
                    return part
        for part in re.split(r"[\s,]+", text):
            if DONG_RE.fullmatch(part) and not part.endswith("상가동"):
                return part
    return ""


def parse_tuition(raw: str) -> list[dict[str, Any]]:
    """PSNBY_THCC_CNTNT('중등:250000, 고등:300000') → [{'label': '중등', 'price': 250000}, ...]"""
    if not raw:
        return []
    items: list[dict[str, Any]] = []
    for match in re.finditer(r"(?:^|,\s*)([^:]+?)\s*:\s*(\d[\d,]*)\s*(?=,|$)", raw):
        label = match.group(1).strip().strip(",").strip()
        price = int(match.group(2).replace(",", ""))
        if label:
            items.append({"label": label, "price": price})
    return items


def to_int_or_none(value: Any) -> int | None:
    text = clean(value)
    if not text:
        return None
    try:
        return int(float(text))
    except ValueError:
        return None


def build_record(row: dict[str, Any], sido_code: str, sido_name: str) -> dict[str, Any] | None:
    """나이스 응답 한 행 → 앱 공용 Academy 형식(camelCase). 필수값(id·name)이 없으면 None."""
    academy_id = clean(row.get("ACA_ASNUM"))
    name = clean(row.get("ACA_NM"))
    if not academy_id or not name:
        return None

    realm_official = clean(row.get("REALM_SC_NM"))
    realm_key, realm_label = map_realm(realm_official)

    addr_road = clean(row.get("FA_RDNMA"))
    addr_detail_raw = clean(row.get("FA_RDNDA"))
    addr_detail = addr_detail_raw.lstrip(",").strip()
    if addr_detail.startswith("("):
        addr_full = f"{addr_road} {addr_detail}".strip()
    elif addr_detail:
        addr_full = f"{addr_road}, {addr_detail}"
    else:
        addr_full = addr_road

    tel = clean(row.get("FA_TELNO")).replace(" ", "-") or None
    zone = clean(row.get("ADMST_ZONE_NM")) or extract_zone(addr_road, sido_name)

    return {
        "id": academy_id,
        "name": name,
        "sidoCode": sido_code,
        "sidoName": sido_name,
        "zone": zone,
        "dong": extract_dong(addr_detail_raw, addr_road),
        "insti": clean(row.get("ACA_INSTI_SC_NM")),
        "realm": realm_key,
        "realmLabel": realm_label,
        "realmOfficial": realm_official,
        "ord": clean(row.get("LE_ORD_NM")),
        "course": clean(row.get("LE_CRSE_NM")),
        "courseList": clean(row.get("LE_CRSE_LIST_NM")).strip(", "),
        "status": clean(row.get("REG_STTUS_NM")),
        "capacity": to_int_or_none(row.get("TOFOR_SMTOT")),
        "tuitionOpen": clean(row.get("THCC_OTHBC_YN")) == "Y",
        "tuition": parse_tuition(clean(row.get("PSNBY_THCC_CNTNT"))),
        "addrRoad": addr_road,
        "addrDetail": addr_detail,
        "addrFull": addr_full,
        "zip": clean(row.get("FA_RDNZC")),
        "tel": tel,
        "estbl": clean(row.get("ESTBL_YMD")),
        "reg": clean(row.get("REG_YMD")),
        "load": clean(row.get("LOAD_DTM")),
        "shuttleBus": "unknown",
        "lat": None,
        "lng": None,
    }


def sort_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        records,
        key=lambda r: (
            ZONE_ORDER.get(r["zone"], 100),
            r["zone"],
            REALM_ORDER.get(r["realm"], 9),
            r["name"],
        ),
    )


def request_json(
    endpoint: str, params: dict[str, str], *, timeout: int = 40, retries: int = 3
) -> dict[str, Any]:
    url = f"{endpoint}?{urllib.parse.urlencode(params)}"
    last_error: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            request = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "mangmo-hakwon-web/0.1",
                    # 주의: 나이스 API는 Accept: application/json 헤더를 주면 HTTP 500을 반환한다.
                    "Accept": "*/*",
                },
            )
            with urllib.request.urlopen(request, timeout=timeout) as response:
                raw = response.read().decode("utf-8")
            return json.loads(raw)
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")[:300]
            last_error = RuntimeError(f"HTTP {exc.code}: {body}")
            if exc.code in (400, 401, 403, 404):
                raise last_error
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            last_error = exc
        if attempt < retries:
            wait = min(2**attempt, 8)
            print(
                f"  ! 요청 실패({attempt}/{retries}): {last_error} — {wait}초 후 재시도",
                file=sys.stderr,
            )
            time.sleep(wait)
    raise RuntimeError(f"NEIS API 요청 실패: {last_error}")


def parse_payload(payload: dict[str, Any]) -> tuple[int | None, list[dict[str, Any]]]:
    """acaInsTiInfo 응답 → (전체 건수, 행 목록). 오류 응답이면 RuntimeError."""
    if "RESULT" in payload:
        result = payload.get("RESULT") or {}
        code = str(result.get("CODE", ""))
        message = str(result.get("MESSAGE", ""))
        if code == "INFO-200":
            return 0, []
        raise RuntimeError(f"NEIS API 오류 [{code}] {message}")

    blocks = payload.get("acaInsTiInfo")
    if not isinstance(blocks, list) or not blocks:
        raise RuntimeError(f"예상치 못한 응답 형식: {str(payload)[:300]}")

    head = blocks[0].get("head", []) if isinstance(blocks[0], dict) else []
    total: int | None = None
    result_code: str | None = None
    result_message = ""
    for item in head:
        if not isinstance(item, dict):
            continue
        if "list_total_count" in item:
            try:
                total = int(item["list_total_count"])
            except (TypeError, ValueError):
                pass
        if "RESULT" in item and isinstance(item["RESULT"], dict):
            result_code = str(item["RESULT"].get("CODE", "")) or None
            result_message = str(item["RESULT"].get("MESSAGE", ""))

    if result_code == "INFO-200":
        return 0, []
    if result_code and result_code != "INFO-000":
        raise RuntimeError(f"NEIS API 오류 [{result_code}] {result_message}")

    rows: list[dict[str, Any]] = []
    if len(blocks) > 1 and isinstance(blocks[1], dict):
        rows = [row for row in (blocks[1].get("row") or []) if isinstance(row, dict)]
    return total, rows


def collect_rows(
    *,
    endpoint: str,
    api_key: str,
    sido_code: str,
    page_size: int,
    sleep_sec: float,
    max_pages: int,
    retries: int,
) -> tuple[int | None, list[dict[str, Any]]]:
    all_rows: list[dict[str, Any]] = []
    total: int | None = None
    page = 1
    while True:
        if max_pages and page > max_pages:
            break
        params = {
            "Type": "json",
            "pIndex": str(page),
            "pSize": str(page_size),
            "ATPT_OFCDC_SC_CODE": sido_code,
        }
        if api_key:
            params["KEY"] = api_key
        print(f"  · {page}페이지 요청 (pIndex={page}, pSize={page_size})", file=sys.stderr)
        payload = request_json(endpoint, params, retries=retries)
        page_total, rows = parse_payload(payload)
        if page_total is not None:
            total = page_total
        if not rows:
            break
        all_rows.extend(rows)
        total_text = f"{total:,}" if total is not None else "?"
        print(f"    → {len(rows):,}건 수신 (누적 {len(all_rows):,}/{total_text})")
        if total is not None and len(all_rows) >= total:
            break
        if len(rows) < page_size:
            break
        page += 1
        time.sleep(max(sleep_sec, 0))
    return total, all_rows


def write_json_atomic(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with tmp.open("w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=1)
        handle.write("\n")
    os.replace(tmp, path)


def to_csv_row(rec: dict[str, Any]) -> dict[str, Any]:
    """JSON 레코드 → Supabase academies 테이블에 바로 Import 할 수 있는 CSV 행."""
    return {
        "id": rec["id"],
        "name": rec["name"],
        "sido_code": rec["sidoCode"],
        "sido_name": rec["sidoName"],
        "zone": rec["zone"],
        "dong": rec["dong"],
        "insti": rec["insti"],
        "realm": rec["realm"],
        "realm_label": rec["realmLabel"],
        "realm_official": rec["realmOfficial"],
        "ord": rec["ord"],
        "course": rec["course"],
        "course_list": rec["courseList"],
        "status": rec["status"],
        "capacity": "" if rec["capacity"] is None else rec["capacity"],
        "tuition_open": "true" if rec["tuitionOpen"] else "false",
        "tuition_items": json.dumps(rec["tuition"], ensure_ascii=False),
        "addr_road": rec["addrRoad"],
        "addr_detail": rec["addrDetail"],
        "addr_full": rec["addrFull"],
        "zip": rec["zip"],
        "tel": rec["tel"] or "",
        "estbl_ymd": rec["estbl"],
        "reg_ymd": rec["reg"],
        "load_dtm": rec["load"],
        "shuttle_bus": rec["shuttleBus"],
        "lat": "" if rec["lat"] is None else rec["lat"],
        "lng": "" if rec["lng"] is None else rec["lng"],
    }


def write_csv(path: Path, records: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=CSV_COLUMNS)
        writer.writeheader()
        for rec in records:
            writer.writerow(to_csv_row(rec))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="나이스(NEIS) 학원·교습소 현황을 수집·정제해 JSON으로 저장합니다."
    )
    parser.add_argument(
        "--key",
        default=os.environ.get("NEIS_API_KEY", ""),
        help="나이스 Open API 인증키 (기본: 환경변수 NEIS_API_KEY)",
    )
    parser.add_argument("--sido", default="D10", help="시·도교육청 코드 (기본: D10 대구광역시교육청)")
    parser.add_argument("--sido-name", default=None, help="sido_name 표시명 (기본: 코드로 자동 매핑)")
    parser.add_argument("--page-size", type=int, default=PAGE_SIZE, help="페이지당 건수 (기본 1000)")
    parser.add_argument("--sleep", type=float, default=0.4, help="페이지 요청 사이 대기(초)")
    parser.add_argument("--max-pages", type=int, default=0, help="최대 페이지 수 (0 = 전체)")
    parser.add_argument("--retries", type=int, default=3, help="요청 재시도 횟수")
    parser.add_argument("--output", default=None, help="저장할 JSON 경로 (기본: data/daegu_academies.json)")
    parser.add_argument(
        "--csv",
        default=None,
        help="(선택) Supabase Import용 CSV 저장 경로 (예: data/daegu_academies.csv)",
    )
    parser.add_argument(
        "--include-closed",
        action="store_true",
        help="폐원·휴원 등 '개원'이 아닌 학원도 포함 (기본: 개원만)",
    )
    parser.add_argument("--endpoint", default=API_URL, help=argparse.SUPPRESS)
    return parser


def main(argv: list[str] | None = None) -> int:
    load_env_files()
    args = build_parser().parse_args(argv)

    api_key = (args.key or "").strip()
    if not api_key:
        print(
            "NEIS_API_KEY가 없습니다. 나이스 교육정보 개방포털(https://open.neis.go.kr)에서 "
            "인증키를 발급받아 환경변수 NEIS_API_KEY 또는 .env.local에 넣어 주세요.",
            file=sys.stderr,
        )
        return 2

    sido_code = args.sido.strip()
    sido_name = args.sido_name or SIDO_NAME_BY_CODE.get(sido_code, sido_code)
    if args.output:
        output_path = Path(args.output)
    elif sido_code == "D10":
        output_path = PROJECT_ROOT / "data" / "daegu_academies.json"
    else:
        output_path = PROJECT_ROOT / "data" / f"{sido_code.lower()}_academies.json"

    print(f"[맹모] 나이스 학원·교습소 수집 시작 — {sido_name}({sido_code}) → {output_path}")

    try:
        total, rows = collect_rows(
            endpoint=args.endpoint,
            api_key=api_key,
            sido_code=sido_code,
            page_size=max(1, args.page_size),
            sleep_sec=args.sleep,
            max_pages=max(0, args.max_pages),
            retries=max(1, args.retries),
        )
    except RuntimeError as exc:
        print(f"오류: {exc}", file=sys.stderr)
        return 1

    deduped: dict[str, dict[str, Any]] = {}
    skipped_closed = 0
    skipped_invalid = 0
    for row in rows:
        rec = build_record(row, sido_code, sido_name)
        if rec is None:
            skipped_invalid += 1
            continue
        if not args.include_closed and rec["status"] and rec["status"] != "개원":
            skipped_closed += 1
            continue
        previous = deduped.get(rec["id"])
        if previous is None or rec["load"] >= previous["load"]:
            deduped[rec["id"]] = rec

    records = sort_records(list(deduped.values()))
    write_json_atomic(output_path, records)

    if args.csv:
        csv_path = Path(args.csv)
        write_csv(csv_path, records)
        print(f"[맹모] CSV 저장: {csv_path} ({len(records):,}곳)")

    zones = Counter(r["zone"] for r in records)
    realms = Counter(r["realmLabel"] for r in records)
    with_tel = sum(1 for r in records if r["tel"])
    with_tuition = sum(1 for r in records if r["tuition"])
    loads = [r["load"] for r in records if r["load"]]

    print("")
    print(f"[맹모] 완료 — API 전체 {total if total is not None else '?':,}건 중 저장 {len(records):,}곳")
    print(f"  · 원본 수신 {len(rows):,}행 / 중복 제거 후 {len(records):,}곳 / 폐원 등 제외 {skipped_closed:,} / 무효 {skipped_invalid:,}")
    print(f"  · 구·군: {dict(zones.most_common())}")
    print(f"  · 분야: {dict(realms.most_common())}")
    print(f"  · 전화번호 있음 {with_tel:,}곳 · 수강료 있음 {with_tuition:,}곳")
    if loads:
        print(f"  · 데이터 기준일 범위: {min(loads)} ~ {max(loads)}")
    print(f"  · 다음 단계: python3 scripts/geocode_kakao.py  (KAKAO_REST_API_KEY 필요)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
