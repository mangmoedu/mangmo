import { NextRequest, NextResponse } from 'next/server';
import { naverBlogSearchUrl } from '@/lib/format';

export const dynamic = 'force-dynamic';

const MAX_DISPLAY = 5;

interface NaverSearchResponse {
  total?: number;
  items?: Array<Record<string, unknown>>;
}

function stripTags(input: string): string {
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();
}

function formatPostdate(value: string): string {
  if (!/^\d{8}$/.test(value)) return value;
  return `${value.slice(0, 4)}.${value.slice(4, 6)}.${value.slice(6, 8)}`;
}

/**
 * GET /api/naver-reviews?name=<학원명>&zone=<구·군>  (또는 ?q=<검색어>)
 *
 * 네이버 검색 API(블로그)로 학원 후기 글을 검색해 돌려줍니다.
 * - NAVER_CLIENT_ID / NAVER_CLIENT_SECRET 미설정 시: 200 + configured:false (화면은 안내 문구 표시)
 * - 성공 시: 상위 5건의 제목·링크·요약·블로그명·작성일
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const name = (searchParams.get('name') ?? '').trim();
  const zone = (searchParams.get('zone') ?? '').trim();
  const explicitQuery = (searchParams.get('q') ?? '').trim();
  const query = explicitQuery || [name, zone].filter(Boolean).join(' ').trim();

  if (!query) {
    return NextResponse.json(
      { error: 'missing_query', message: '학원명(name) 또는 검색어(q)가 필요합니다.' },
      { status: 400 },
    );
  }

  const clientId = process.env.NAVER_CLIENT_ID;
  const clientSecret = process.env.NAVER_CLIENT_SECRET;
  const blogSearchUrl = naverBlogSearchUrl(query);

  if (!clientId || !clientSecret) {
    return NextResponse.json({
      configured: false,
      query,
      total: 0,
      items: [],
      blogSearchUrl,
      message:
        '네이버 검색 API 키가 아직 설정되지 않았어요. (NAVER_CLIENT_ID / NAVER_CLIENT_SECRET을 .env.local에 넣어 주세요)',
    });
  }

  const apiUrl = `https://openapi.naver.com/v1/search/blog.json?query=${encodeURIComponent(
    query,
  )}&display=${MAX_DISPLAY}&sort=sim`;

  try {
    const response = await fetch(apiUrl, {
      headers: {
        'X-Naver-Client-Id': clientId,
        'X-Naver-Client-Secret': clientSecret,
      },
      // 같은 검색어는 1시간 동안 캐시해 네이버 API 호출을 아낍니다.
      next: { revalidate: 3600 },
    });

    if (response.status === 429) {
      return NextResponse.json(
        {
          configured: true,
          query,
          total: 0,
          items: [],
          blogSearchUrl,
          message: '네이버 검색 요청 한도를 초과했어요. 잠시 후 다시 시도해 주세요.',
        },
        { status: 429 },
      );
    }

    if (!response.ok) {
      console.error(
        '[naver-reviews] Naver API error',
        response.status,
        await response.text().catch(() => ''),
      );
      return NextResponse.json(
        {
          configured: true,
          query,
          total: 0,
          items: [],
          blogSearchUrl,
          message: `네이버 검색 API 오류가 발생했어요. (HTTP ${response.status})`,
        },
        { status: 502 },
      );
    }

    const data = (await response.json()) as NaverSearchResponse;
    const items = (data.items ?? []).map((item) => ({
      title: stripTags(String(item.title ?? '')),
      link: String(item.link ?? ''),
      description: stripTags(String(item.description ?? '')),
      bloggername: String(item.bloggername ?? ''),
      postdate: formatPostdate(String(item.postdate ?? '')),
    }));

    return NextResponse.json({
      configured: true,
      query,
      total: typeof data.total === 'number' ? data.total : items.length,
      items,
      blogSearchUrl,
    });
  } catch (error) {
    console.error('[naver-reviews] request failed', error);
    return NextResponse.json(
      {
        configured: true,
        query,
        total: 0,
        items: [],
        blogSearchUrl,
        message: '네이버 검색 API에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.',
      },
      { status: 502 },
    );
  }
}
