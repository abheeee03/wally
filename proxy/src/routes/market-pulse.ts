import type { Env, FearAndGreedSnapshot, MarketPulseResponse, TrendingPoolItem } from '../types.js'
import { fetchFearAndGreedChart, fetchTrendingPools, type Fetcher } from '../lib/coingecko.js'
import { jsonResponse, toFiniteNumber } from '../lib/http.js'

const DEFAULT_FEAR_AND_GREED: FearAndGreedSnapshot = {
  value: 50,
  label: 'neutral',
  timestamp: null,
}

export async function handleMarketPulse(
  env: Env,
  corsHeaders: Record<string, string>,
  fetcher: Fetcher = fetch,
): Promise<Response> {
  const [poolsRes, fngRes] = await Promise.all([
    fetchTrendingPools(env, fetcher),
    fetchFearAndGreedChart(env, fetcher).catch(() => null),
  ])

  const includedTokens = new Map<
    string,
    { address?: string; name?: string; symbol?: string; image_url?: string | null }
  >()
  for (const item of poolsRes.included ?? []) {
    if (item.type === 'token' && item.attributes) {
      includedTokens.set(item.id, item.attributes)
    }
  }

  const trendingPools: TrendingPoolItem[] = (poolsRes.data ?? []).slice(0, 10).map((pool) => {
    const baseTokenId = pool.relationships?.base_token?.data?.id ?? null
    const baseToken = baseTokenId ? includedTokens.get(baseTokenId) : undefined
    const fallbackMint = baseTokenId?.startsWith('solana_')
      ? baseTokenId.slice('solana_'.length)
      : null

    const rawMarketCap = pool.attributes.market_cap_usd
    const marketCapUsd =
      rawMarketCap !== null && rawMarketCap !== undefined
        ? toFiniteNumber(rawMarketCap, 0)
        : null

    return {
      poolAddress: pool.attributes.address,
      name: pool.attributes.name,
      baseTokenMint: baseToken?.address ?? fallbackMint,
      baseTokenSymbol: baseToken?.symbol ?? null,
      baseTokenName: baseToken?.name ?? null,
      baseTokenImageUrl: baseToken?.image_url ?? null,
      priceUsd: toFiniteNumber(pool.attributes.base_token_price_usd, 0),
      priceChange24h: toFiniteNumber(pool.attributes.price_change_percentage?.h24, 0),
      volume24hUsd: toFiniteNumber(pool.attributes.volume_usd?.h24, 0),
      liquidityUsd: toFiniteNumber(pool.attributes.reserve_in_usd, 0),
      fdvUsd: toFiniteNumber(pool.attributes.fdv_usd, 0),
      marketCapUsd,
    }
  })

  const points = fngRes?.fear_and_greed ?? []
  const latestPoint = points.length > 0 ? points[points.length - 1] : undefined
  const fearAndGreed: FearAndGreedSnapshot = latestPoint
    ? {
        timestamp: typeof latestPoint[0] === 'number' ? latestPoint[0] : null,
        value: toFiniteNumber(latestPoint[1], 50),
        label: typeof latestPoint[2] === 'string' && latestPoint[2] ? latestPoint[2] : 'neutral',
      }
    : DEFAULT_FEAR_AND_GREED

  const payload: MarketPulseResponse = {
    fearAndGreed,
    trendingPools,
    updatedAt: new Date().toISOString(),
    attribution: 'Powered by CoinGecko',
  }

  return jsonResponse(payload, {
    status: 200,
    cacheSeconds: 60,
    corsHeaders,
  })
}
