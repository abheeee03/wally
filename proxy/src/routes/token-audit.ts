import type { Env, TokenAuditResponse, TokenHolderSummary } from '../types.js'
import { fetchTokenInfo, fetchTopHolders, type Fetcher } from '../lib/coingecko.js'
import { jsonResponse, toFiniteNumber } from '../lib/http.js'
import { parseSolanaAddress } from '../lib/solana.js'

function normalizeHoneypot(value: boolean | string | null | undefined): boolean | 'unknown' {
  if (typeof value === 'boolean') return value
  if (value === 'true') return true
  if (value === 'false') return false
  return 'unknown'
}

export async function handleTokenAudit(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  fetcher: Fetcher = fetch,
): Promise<Response> {
  const url = new URL(request.url)
  const rawMint = url.searchParams.get('mint')
  const validMint = parseSolanaAddress(rawMint)

  if (!validMint) {
    return jsonResponse(
      { error: 'Invalid or missing Solana token mint address' },
      { status: 400, corsHeaders },
    )
  }

  const [tokenInfoRes, topHoldersRes] = await Promise.all([
    fetchTokenInfo(validMint, env, fetcher),
    fetchTopHolders(validMint, env, fetcher).catch(() => null),
  ])

  const attrs = tokenInfoRes.data.attributes
  const rawHolders = topHoldersRes?.data?.attributes?.holders ?? []

  const topHolders: TokenHolderSummary[] = rawHolders.slice(0, 10).map((holder) => ({
    rank: holder.rank,
    address: holder.address,
    label: holder.label ?? null,
    amount: holder.amount,
    percentage: toFiniteNumber(holder.percentage, 0),
    valueUsd: toFiniteNumber(holder.value, 0),
    explorerUrl: holder.explorer_url ?? null,
  }))

  let top10HolderPercent: number | null = null
  if (topHolders.length > 0) {
    const sum = topHolders.reduce((acc, holder) => acc + holder.percentage, 0)
    top10HolderPercent = Math.round(sum * 100) / 100
  } else if (attrs.holders?.distribution_percentage?.top_10 !== undefined) {
    top10HolderPercent = toFiniteNumber(attrs.holders.distribution_percentage.top_10, 0)
  }

  const devPercentRaw = attrs.developer_holding_percentage
  const developerHoldingPercent =
    devPercentRaw !== null && devPercentRaw !== undefined
      ? toFiniteNumber(devPercentRaw, 0)
      : null

  const payload: TokenAuditResponse = {
    mint: attrs.address || validMint,
    name: attrs.name?.trim() || 'Unknown Token',
    symbol: attrs.symbol?.trim() || 'UNKNOWN',
    decimals: attrs.decimals,
    imageUrl: attrs.image_url ?? null,
    coingeckoCoinId: attrs.coingecko_coin_id ?? null,
    mintAuthority: attrs.mint_authority ?? null,
    freezeAuthority: attrs.freeze_authority ?? null,
    isHoneypot: normalizeHoneypot(attrs.is_honeypot),
    isNsfw: Boolean(attrs.is_nsfw),
    gtScore: typeof attrs.gt_score === 'number' ? attrs.gt_score : null,
    gtVerified: Boolean(attrs.gt_verified),
    holdersCount: typeof attrs.holders?.count === 'number' ? attrs.holders.count : null,
    top10HolderPercent,
    developerAddress: attrs.developer_address ?? null,
    developerHoldingPercent,
    websites: Array.isArray(attrs.websites) ? attrs.websites : [],
    twitterHandle: attrs.twitter_handle ?? null,
    telegramHandle: attrs.telegram_handle ?? null,
    discordUrl: attrs.discord_url ?? null,
    topHolders,
    lastUpdatedAt:
      topHoldersRes?.data?.attributes?.last_updated_at ??
      attrs.holders?.last_updated ??
      null,
    attribution: 'Powered by CoinGecko',
  }

  return jsonResponse(payload, {
    status: 200,
    cacheSeconds: 60,
    corsHeaders,
  })
}
