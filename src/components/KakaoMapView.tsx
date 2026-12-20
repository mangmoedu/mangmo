'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SHUTTLE_META } from '@/lib/constants';
import { formatCount, tuitionRange } from '@/lib/format';
import { getAcademySubjects, subjectMeta } from '@/lib/subjects';
import type { Academy } from '@/lib/types';

/* ── 카카오맵 JS SDK 최소 타입 정의 (libraries=services, autoload=false) ── */
interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}
interface KakaoLatLngBounds {
  extend(latlng: KakaoLatLng): void;
}
interface KakaoMapInstance {
  setCenter(latlng: KakaoLatLng): void;
  setBounds(bounds: KakaoLatLngBounds): void;
  panTo(latlng: KakaoLatLng): void;
  setLevel(level: number): void;
}
interface KakaoMarkerInstance {
  setMap(map: KakaoMapInstance | null): void;
}
interface KakaoCustomOverlayInstance {
  setMap(map: KakaoMapInstance | null): void;
}
interface KakaoMapsNamespace {
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  LatLngBounds: new () => KakaoLatLngBounds;
  Map: new (container: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMapInstance;
  Marker: new (options: {
    position: KakaoLatLng;
    map?: KakaoMapInstance | null;
    title?: string;
    clickable?: boolean;
  }) => KakaoMarkerInstance;
  CustomOverlay: new (options: {
    position: KakaoLatLng;
    content: string | HTMLElement;
    map?: KakaoMapInstance | null;
    yAnchor?: number;
    xAnchor?: number;
  }) => KakaoCustomOverlayInstance;
  event: {
    addListener(target: unknown, type: string, handler: () => void): void;
  };
}
declare global {
  interface Window {
    kakao?: { maps?: KakaoMapsNamespace };
  }
}

const KAKAO_KEY = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
const KAKAO_SDK_ID = 'kakao-maps-sdk';
/** 대구 시청 인근 (지도 기본 중심) */
const DEFAULT_CENTER = { lat: 35.8714, lng: 128.6014 };

type AcademyWithCoord = Academy & { lat: number; lng: number };

function hasCoord(academy: Academy): academy is AcademyWithCoord {
  return typeof academy.lat === 'number' && typeof academy.lng === 'number';
}

function loadKakaoSdk(): Promise<KakaoMapsNamespace> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('no_window'));
      return;
    }
    const maps = window.kakao?.maps;
    if (maps?.Map) {
      if (typeof maps.load === 'function') maps.load(() => resolve(maps));
      else resolve(maps);
      return;
    }

    const waitForSdk = () => {
      const sdk = window.kakao?.maps;
      if (!sdk) {
        reject(new Error('sdk_not_ready'));
        return;
      }
      if (typeof sdk.load === 'function') sdk.load(() => resolve(sdk));
      else resolve(sdk);
    };

    const existing = document.getElementById(KAKAO_SDK_ID) as HTMLScriptElement | null;
    if (existing) {
      if (window.kakao?.maps) waitForSdk();
      else {
        existing.addEventListener('load', waitForSdk, { once: true });
        existing.addEventListener('error', () => reject(new Error('sdk_load_error')), {
          once: true,
        });
      }
      return;
    }

    const script = document.createElement('script');
    script.id = KAKAO_SDK_ID;
    script.async = true;
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(
      KAKAO_KEY ?? '',
    )}&autoload=false&libraries=services`;
    script.addEventListener('load', waitForSdk, { once: true });
    script.addEventListener('error', () => reject(new Error('sdk_load_error')), { once: true });
    document.head.appendChild(script);
  });
}

interface KakaoMapViewProps {
  academies: Academy[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/**
 * 지도 보기 — 카카오맵 JS SDK로 좌표가 있는 학원을 마커로 표시합니다.
 * - NEXT_PUBLIC_KAKAO_MAP_KEY 미설정 시: 안내 패널 + 오른쪽 목록은 그대로 사용 가능
 * - 좌표가 없는 학원은 목록에만 표시되고, 지도에는 표시하지 않습니다.
 */
export default function KakaoMapView({ academies, selectedId, onSelect }: KakaoMapViewProps) {
  const withCoords = useMemo(() => academies.filter(hasCoord), [academies]);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<KakaoMapInstance | null>(null);
  const markersRef = useRef<KakaoMarkerInstance[]>([]);
  const overlayRef = useRef<KakaoCustomOverlayInstance | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [maps, setMaps] = useState<KakaoMapsNamespace | null>(null);
  const [mapStatus, setMapStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    KAKAO_KEY ? 'loading' : 'idle',
  );
  const [mapError, setMapError] = useState<string | null>(null);

  // 1) SDK 로드
  useEffect(() => {
    if (!KAKAO_KEY) return;
    let cancelled = false;
    setMapStatus('loading');
    loadKakaoSdk()
      .then((sdk) => {
        if (cancelled) return;
        setMaps(sdk);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error('[kakao-map] SDK load failed', error);
        setMapStatus('error');
        setMapError(
          '카카오맵을 불러오지 못했어요. NEXT_PUBLIC_KAKAO_MAP_KEY(JavaScript 키)와 카카오 디벨로퍼스의 웹 도메인 등록을 확인해 주세요.',
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 2) 지도 인스턴스 생성
  useEffect(() => {
    if (!maps || !containerRef.current) return;
    const container = containerRef.current;
    const map = new maps.Map(container, {
      center: new maps.LatLng(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng),
      level: 6,
    });
    mapRef.current = map;
    setMapStatus('ready');

    return () => {
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current = [];
      overlayRef.current?.setMap(null);
      overlayRef.current = null;
      mapRef.current = null;
    };
  }, [maps]);

  // 3) 마커 갱신
  useEffect(() => {
    if (!maps || !mapRef.current) return;
    const map = mapRef.current;
    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current = [];
    if (withCoords.length === 0) return;

    const bounds = new maps.LatLngBounds();
    withCoords.forEach((academy) => {
      const position = new maps.LatLng(academy.lat, academy.lng);
      bounds.extend(position);
      const marker = new maps.Marker({ position, map, title: academy.name, clickable: true });
      maps.event.addListener(marker, 'click', () => onSelectRef.current(academy.id));
      markersRef.current.push(marker);
    });

    if (withCoords.length > 1) {
      map.setBounds(bounds);
    } else {
      map.setCenter(new maps.LatLng(withCoords[0].lat, withCoords[0].lng));
      map.setLevel(4);
    }
  }, [maps, withCoords]);

  // 4) 선택된 학원 강조(이름 말풍선 + 이동)
  useEffect(() => {
    if (!maps || !mapRef.current) return;
    overlayRef.current?.setMap(null);
    overlayRef.current = null;
    const target = withCoords.find((academy) => academy.id === selectedId);
    if (!target || !mapRef.current) return;
    const position = new maps.LatLng(target.lat, target.lng);
    const content = document.createElement('div');
    content.textContent = target.name;
    content.style.cssText =
      'padding:6px 10px;border-radius:9999px;background:#1B4D3A;color:#fff;font-size:12px;font-weight:600;white-space:nowrap;box-shadow:0 4px 12px rgba(15,23,42,.25);';
    overlayRef.current = new maps.CustomOverlay({
      position,
      content,
      map: mapRef.current,
      yAnchor: 1.5,
      xAnchor: 0.5,
    });
    mapRef.current.panTo(position);
  }, [maps, selectedId, withCoords]);

  const withoutCoordCount = academies.length - withCoords.length;

  return (
    <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      {/* 지도 영역 */}
      <section
        className="relative overflow-hidden rounded-3xl border border-cream-300/70 bg-white shadow-card"
        aria-label="카카오맵"
      >
        <div className="relative h-[46vh] min-h-[320px] w-full sm:h-[420px] lg:h-[560px]">
          {KAKAO_KEY && <div ref={containerRef} className="h-full w-full bg-cream-200" />}

          {(!KAKAO_KEY || mapStatus === 'error') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-cream-100 p-6 text-center">
              <span className="text-3xl" aria-hidden="true">
                🗺️
              </span>
              <p className="text-sm font-bold text-navy">
                {!KAKAO_KEY ? '카카오맵 키가 아직 설정되지 않았어요' : '카카오맵을 불러오지 못했어요'}
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-navy-500">
                {!KAKAO_KEY
                  ? '.env.local에 NEXT_PUBLIC_KAKAO_MAP_KEY(JavaScript 키)를 넣으면 이 영역에 카카오맵이 표시돼요. 오른쪽 목록은 지금도 그대로 사용할 수 있어요.'
                  : mapError ?? '카카오 디벨로퍼스에서 키와 웹 도메인 등록을 확인해 주세요.'}
              </p>
            </div>
          )}

          {KAKAO_KEY && mapStatus === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center bg-cream-100 text-sm text-navy-500">
              지도를 불러오는 중…
            </div>
          )}

          {KAKAO_KEY && mapStatus === 'ready' && withCoords.length === 0 && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl bg-white/95 p-3 text-center text-xs leading-relaxed text-navy-600 shadow-card">
              지도에 표시할 좌표가 아직 없어요. <code className="rounded bg-cream-100 px-1">python3 scripts/geocode_kakao.py</code>{' '}
              실행 후 좌표가 채워집니다.
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cream-200 px-4 py-2.5 text-xs text-navy-500">
          <span>
            지도 표시 <strong className="font-semibold text-navy">{formatCount(withCoords.length)}</strong>곳
            {withoutCoordCount > 0 && (
              <span className="text-navy-400"> · 좌표 없는 학원 {formatCount(withoutCoordCount)}곳</span>
            )}
          </span>
          <span className="text-navy-400">출처 · 카카오맵</span>
        </div>
      </section>

      {/* 지도 옆 목록 */}
      <section aria-label="지도 목록" className="min-w-0">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-extrabold text-navy">목록에서 고르기</h2>
          <span className="text-xs text-navy-400">{formatCount(academies.length)}곳</span>
        </div>

        {academies.length === 0 ? (
          <p className="mt-2 rounded-2xl border border-dashed border-cream-400 bg-white/60 p-6 text-center text-sm text-navy-500">
            조건에 맞는 학원이 없어요.
          </p>
        ) : (
          <ul className="no-scrollbar mt-2 max-h-[46vh] min-h-[320px] space-y-2 overflow-y-auto pr-1 sm:max-h-[420px] lg:max-h-[560px]">
            {academies.slice(0, 300).map((academy) => {
              const subjects = getAcademySubjects(academy).map(subjectMeta);
              const primarySubject = subjects[0];
              const shuttle = SHUTTLE_META[academy.shuttleBus];
              const range = tuitionRange(academy.tuition);
              const active = selectedId === academy.id;
              return (
                <li key={academy.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(academy.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl border bg-white p-3 text-left shadow-sm transition hover:border-forest-300 active:scale-[0.99] ${
                      active
                        ? 'border-forest-500 ring-2 ring-forest-500/20'
                        : 'border-cream-300/70'
                    }`}
                  >
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${primarySubject?.dotClass ?? 'bg-navy-400'}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-navy">
                        {academy.name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-navy-500">
                        {[academy.zone, academy.dong].filter(Boolean).join(' ')} ·{' '}
                        {subjects.map((subject) => subject.label).join('·')} ·{' '}
                        {range ?? '수강료 정보 없음'}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${shuttle.badgeClass}`}
                      title={shuttle.label}
                    >
                      <span aria-hidden="true">{shuttle.emoji}</span>
                      <span className="sr-only">{shuttle.label}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {academies.length > 300 && (
          <p className="mt-2 px-1 text-xs text-navy-400">
            처음 300곳만 표시해요. 검색·필터로 좁혀 보세요.
          </p>
        )}
      </section>
    </div>
  );
}
