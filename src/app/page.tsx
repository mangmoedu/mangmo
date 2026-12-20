import AcademyExplorer from '@/components/AcademyExplorer';
import { getAcademies } from '@/lib/academies';

// 학원 데이터·후기는 DB에서 최신 상태로 읽어옵니다. (Supabase 미설정 시 샘플로 폴백)
export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { academies, source } = await getAcademies();

  return <AcademyExplorer academies={academies} source={source} />;
}
