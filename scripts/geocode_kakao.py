#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""카카오 Local API로 학원 주소를 위·경도(lat/lng)로 변환하는 스크립트 (재개 가능한 체크포인트 방식)

환경변수 KAKAO_REST_API_KEY(또는 --key)가 필요합니다.
- data/daegu_academies.json(또는 --input)을 읽어 각 학원의 도로명 주소를 좌표로 바꿉니다.
- 결과는 입력 파일의 lat/lng 필드에 채워지고, 같은 파일(또는 --output)에 저장됩니다.
- 처리 결과는 data/geocode_checkpoint.json 에 저장되며, 중간에 끊겨도 다시 실행하면
  이미 처리한 학원은 건너뛰고 이어서 진행합니다.

사용 예:
    export KAKAO_REST_API_KEY=카카오_REST_API_KEY
    python3 scripts/geocode_kakao.py
    python3 scripts/geocode_kakao.py --limit 50 --sleep 0.1
    python3 scripts/geocode_kakao.py --retry-failed     # 이전에 못 찾은 학원 재시도
    python3 scripts/geocode_kakao.py --force            # 전체 재변환
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ADDRESS_URL = "https://dapi.kakao.com/v2/local/search/address.json"
KEYWORD_URL = "https://dapi.kakao.com/v2/local/search/keyword.json"
KST = timezone(timedelta(hours=9))


class KakaoAuthError(RuntimeError):
    """카카오 API 키가 잘못됐거나 권한이 없을 때 (401/403)."""


class KakaoRateLimitError(RuntimeError):
    """카카오 API 요청 한도 초과 (429)."""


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


def now_kst_iso() -> str:
    return datetime.now(KST).isoformat(timespec="seconds")


def save_json_atomic(path: Path, data: Any, *, indent: int | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with tmp.open("w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=indent)
        handle.write("\n")
    os.replace(tmp, path)


def valid_coord(lat: float, lng: float) -> bool:
    """대한민국 대략 범위 안의 좌표인지 확인합니다."""
    return 33.0 <= lat <= 39.0 and 124.0 <= lng <= 132.0


def kakao_get(
    url: str,
    params: dict[str, str],
    api_key: str,
    *,
    timeout: int = 10,
    retries: int = 3,
) -> dict[str, Any]:
    query = urllib.parse.urlencode(params)
    full_url = f"{url}?{query}"
    last_error: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            request = urllib.request.Request(
                full_url,
                headers={
                    "Authorization": f"KakaoAK {api_key}",
                    "Accept": "application/json",
                    "User-Agent": "mangmo-hakwon-web/0.1",
                },
            )
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403):
                raise KakaoAuthError(f"카카오 REST API 키 인증 실패 (HTTP {exc.code})") from exc
            if exc.code == 429:
                last_error = KakaoRateLimitError("카카오 API 요청 한도 초과 (HTTP 429)")
            else:
                body = exc.read().decode("utf-8", errors="replace")[:200]
                last_error = RuntimeError(f"HTTP {exc.code}: {body}")
            if exc.code in (400, 404):
                raise last_error
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            last_error = exc
        if attempt < retries:
            wait = min(2.0 * attempt, 6.0)
            time.sleep(wait)
    assert last_error is not None
    raise last_error


def geocode_one(record: dict[str, Any], api_key: str) -> dict[str, Any]:
    """학원 한 곳 → {'status': 'ok', 'lat', 'lng', 'source', 'matched'} 또는 {'status': 'not_found', 'error'}"""
    road = str(record.get("addrRoad") or "").strip()
    full = str(record.get("addrFull") or "").strip()
    name = str(record.get("name") or "").strip()
    zone = str(record.get("zone") or "").strip()

    # 1) 도로명 주소 검색
    address_queries = [q for q in dict.fromkeys([road, full]) if q]
    for query in address_queries:
        data = kakao_get(ADDRESS_URL, {"query": query, "size": "5"}, api_key)
        documents = data.get("documents") or []
        if documents:
            doc = documents[0]
            try:
                lat = float(doc["y"])
                lng = float(doc["x"])
            except (KeyError, TypeError, ValueError):
                continue
            if valid_coord(lat, lng):
                road_address = doc.get("road_address") or {}
                matched = (
                    road_address.get("address_name")
                    or doc.get("address_name")
                    or str(doc.get("address", {}).get("address_name") or "")
                    or query
                )
                return {
                    "status": "ok",
                    "lat": round(lat, 6),
                    "lng": round(lng, 6),
                    "source": "address",
                    "matched": matched,
                }

    # 2) 키워드(장소) 검색 폴백: "학원명 구·군 도로명주소"
    keyword_query = " ".join(part for part in [name, zone if zone not in road else "", road] if part).strip()
    if keyword_query:
        data = kakao_get(KEYWORD_URL, {"query": keyword_query, "size": "5"}, api_key)
        documents = data.get("documents") or []
        if documents:
            doc = documents[0]
            try:
                lat = float(doc["y"])
                lng = float(doc["x"])
            except (KeyError, TypeError, ValueError):
                lat = lng = 0.0
            if valid_coord(lat, lng):
                matched = doc.get("place_name") or keyword_query
                road_address_name = doc.get("road_address_name") or doc.get("address_name") or ""
                return {
                    "status": "ok",
                    "lat": round(lat, 6),
                    "lng": round(lng, 6),
                    "source": "keyword",
                    "matched": f"{matched} / {road_address_name}".strip(" /"),
                }

    return {"status": "not_found", "error": "no_result"}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="카카오 Local API로 학원 주소를 위·경도 좌표로 변환합니다 (체크포인트로 재개 가능)."
    )
    parser.add_argument(
        "--key",
        default=os.environ.get("KAKAO_REST_API_KEY", ""),
        help="카카오 REST API 키 (기본: 환경변수 KAKAO_REST_API_KEY)",
    )
    parser.add_argument(
        "--input",
        default=str(PROJECT_ROOT / "data" / "daegu_academies.json"),
        help="입력 JSON (기본: data/daegu_academies.json)",
    )
    parser.add_argument(
        "--output",
        default=None,
        help="출력 JSON (기본: 입력 파일과 같은 경로에 덮어씀)",
    )
    parser.add_argument(
        "--checkpoint",
        default=str(PROJECT_ROOT / "data" / "geocode_checkpoint.json"),
        help="재개용 체크포인트 JSON (기본: data/geocode_checkpoint.json)",
    )
    parser.add_argument("--limit", type=int, default=0, help="이번 실행에서 처리할 최대 건수 (0 = 전체)")
    parser.add_argument("--sleep", type=float, default=0.12, help="요청 사이 대기(초)")
    parser.add_argument("--save-every", type=int, default=20, help="체크포인트 저장 주기(건)")
    parser.add_argument("--retries", type=int, default=3, help="요청 재시도 횟수")
    parser.add_argument("--retry-failed", action="store_true", help="이전에 not_found였던 학원도 재시도")
    parser.add_argument("--force", action="store_true", help="이미 좌표가 있어도 전체 다시 변환")
    return parser


def main(argv: list[str] | None = None) -> int:
    load_env_files()
    args = build_parser().parse_args(argv)

    api_key = (args.key or "").strip()
    if not api_key:
        print(
            "KAKAO_REST_API_KEY가 없습니다. 카카오 디벨로퍼스(https://developers.kakao.com)에서 "
            "REST API 키를 확인해 환경변수 KAKAO_REST_API_KEY 또는 .env.local에 넣어 주세요.",
            file=sys.stderr,
        )
        return 2

    input_path = Path(args.input)
    output_path = Path(args.output) if args.output else input_path
    checkpoint_path = Path(args.checkpoint)

    if not input_path.is_file():
        print(
            f"입력 파일이 없습니다: {input_path}\n"
            "먼저 python3 scripts/fetch_neis_daegu.py 로 학원 데이터를 수집해 주세요.",
            file=sys.stderr,
        )
        return 1

    records: list[dict[str, Any]] = json.loads(input_path.read_text(encoding="utf-8"))
    if not isinstance(records, list):
        print("입력 JSON은 학원 목록(list)이어야 합니다.", file=sys.stderr)
        return 1

    checkpoint: dict[str, Any] = {"version": 1, "updated_at": None, "results": {}}
    if checkpoint_path.is_file():
        try:
            loaded = json.loads(checkpoint_path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict) and isinstance(loaded.get("results"), dict):
                checkpoint = loaded
        except (OSError, json.JSONDecodeError) as exc:
            print(f"! 체크포인트를 읽지 못해 새로 시작합니다: {exc}", file=sys.stderr)
    results: dict[str, dict[str, Any]] = checkpoint["results"]

    todo: list[dict[str, Any]] = []
    skipped_done = 0
    skipped_failed = 0
    for record in records:
        academy_id = str(record.get("id") or "")
        if not academy_id:
            continue
        saved = results.get(academy_id)
        has_coord = isinstance(record.get("lat"), (int, float)) and isinstance(record.get("lng"), (int, float))
        if not args.force:
            if has_coord and (saved is None or saved.get("status") == "ok"):
                skipped_done += 1
                continue
            if saved is not None and saved.get("status") == "ok":
                # 체크포인트엔 성공했는데 JSON에 좌표가 비어 있으면 체크포인트 값으로 복원
                record["lat"] = saved["lat"]
                record["lng"] = saved["lng"]
                skipped_done += 1
                continue
            if saved is not None and saved.get("status") != "ok" and not args.retry_failed:
                skipped_failed += 1
                continue
        todo.append(record)

    if args.limit and args.limit > 0:
        todo = todo[: args.limit]

    print(
        f"[맹모] 카카오 좌표 변환 시작 — 전체 {len(records):,}곳 · 이미 완료 {skipped_done:,} · "
        f"이전 실패 건너뜀 {skipped_failed:,} · 이번 처리 {len(todo):,}"
    )

    processed = 0
    succeeded = 0
    not_found = 0
    dirty = False

    def flush_checkpoint() -> None:
        nonlocal dirty
        checkpoint["updated_at"] = now_kst_iso()
        save_json_atomic(checkpoint_path, checkpoint, indent=1)
        save_json_atomic(output_path, records, indent=1)
        dirty = False

    try:
        for record in todo:
            academy_id = str(record.get("id"))
            processed += 1
            try:
                outcome = geocode_one(record, api_key)
            except KakaoAuthError as exc:
                print(f"\n오류: {exc} — 키를 확인한 뒤 다시 실행해 주세요.", file=sys.stderr)
                flush_checkpoint()
                return 1
            except KakaoRateLimitError as exc:
                print(f"  ! {academy_id}: {exc} — 3초 대기 후 계속", file=sys.stderr)
                time.sleep(3)
                outcome = {"status": "error", "error": "rate_limited"}
            except Exception as exc:  # 네트워크 등 일시 오류는 기록 후 계속 진행
                outcome = {"status": "error", "error": str(exc)[:200]}

            if outcome.get("status") == "ok":
                record["lat"] = outcome["lat"]
                record["lng"] = outcome["lng"]
                succeeded += 1
            elif outcome.get("status") == "not_found":
                not_found += 1
            results[academy_id] = {**outcome, "updated_at": now_kst_iso()}
            dirty = True

            if processed % 100 == 0 or processed == len(todo):
                print(
                    f"  · 진행 {processed:,}/{len(todo):,} — 성공 {succeeded:,} · 실패 {not_found:,}",
                    file=sys.stderr,
                )
            if args.save_every > 0 and processed % args.save_every == 0:
                flush_checkpoint()
            time.sleep(max(args.sleep, 0))
    except KeyboardInterrupt:
        print("\n중단됨 — 지금까지의 결과를 저장합니다. 다시 실행하면 이어서 진행합니다.", file=sys.stderr)
        flush_checkpoint()
        return 130

    if dirty or not output_path.exists() or output_path != input_path:
        # todo가 비어 있어도 체크포인트에서 복원한 좌표를 반영하기 위해 저장
        flush_checkpoint()

    total_with_coord = sum(
        1
        for r in records
        if isinstance(r.get("lat"), (int, float)) and isinstance(r.get("lng"), (int, float))
    )
    print("")
    print(f"[맹모] 완료 — 이번 성공 {succeeded:,} · 못 찾음 {not_found:,} · 좌표 보유 {total_with_coord:,}/{len(records):,}곳")
    print(f"  · 데이터: {output_path}")
    print(f"  · 체크포인트: {checkpoint_path} (다음 실행 시 이어서 진행)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
