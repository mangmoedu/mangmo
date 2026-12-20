import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * API 라우트(서버)용 Supabase 클라이언트.
 * 환경변수가 없으면 null을 반환해 각 라우트가 "미설정" 폴백 응답을 주도록 합니다.
 * (anon 키 + RLS 정책으로 동작하며, service_role 키는 사용하지 않습니다.)
 */
export function getServerSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
