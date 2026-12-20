// 방문자 검색·필터·학원 조회 이벤트를 비공개 로그(/api/track → public.search_logs)로 조용히 보냅니다.
// 실패해도 화면(UI)에는 전혀 영향이 없도록 모든 오류를 무시합니다.

export type TrackFilterType = 'zone' | 'subject' | 'age' | 'shuttle';

export type TrackPayload =
  | { event: 'search'; keyword: string }
  | { event: 'filter'; filterType: TrackFilterType; value: string }
  | { event: 'view_academy'; academyId: string; academyName: string };

export function trackEvent(payload: TrackPayload): void {
  if (typeof window === 'undefined') return;
  try {
    void fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // 로그 전송 실패는 조용히 무시 (통계는 부가 기능)
    });
  } catch {
    // 네트워크·직렬화 오류도 조용히 무시
  }
}
