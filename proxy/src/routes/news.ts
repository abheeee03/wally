import type { CryptoNewsItem, Env, NewsResponse } from '../types.js'
import { fetchCryptoNews, type Fetcher } from '../lib/coingecko.js'
import { jsonResponse } from '../lib/http.js'

function clampInt(raw: string | null, fallback: number, min: number, max: number): number {
  if (!raw) return fallback
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(min, Math.min(max, parsed))
}

export async function handleNews(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  fetcher: Fetcher = fetch,
): Promise<Response> {
  const url = new URL(request.url)
  const page = clampInt(url.searchParams.get('page'), 1, 1, 20)
  const perPage = clampInt(url.searchParams.get('per_page'), 10, 1, 20)
  const rawCoinId = url.searchParams.get('coin_id')?.trim()
  const coinId = rawCoinId && /^[a-z0-9-]+$/i.test(rawCoinId) ? rawCoinId : null

  const rawArticles = await fetchCryptoNews({
    coinId,
    page,
    perPage,
    env,
    fetcher,
  })

  const articles: CryptoNewsItem[] = (Array.isArray(rawArticles) ? rawArticles : [])
    .filter((item) => Boolean(item?.title && item?.url))
    .map((item) => ({
      title: item.title.trim(),
      url: item.url,
      imageUrl: item.image?.trim() || null,
      author: item.author?.trim() || null,
      postedAt: item.posted_at,
      type: item.type === 'guide' ? 'guide' : 'news',
      sourceName: item.source_name?.trim() || 'CoinGecko News',
      relatedCoinIds: Array.isArray(item.related_coin_ids) ? item.related_coin_ids : [],
    }))

  const payload: NewsResponse = {
    articles,
    updatedAt: new Date().toISOString(),
    attribution: 'Powered by CoinGecko',
  }

  return jsonResponse(payload, {
    status: 200,
    cacheSeconds: 120,
    corsHeaders,
  })
}
