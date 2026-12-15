import type {
  Env,
  NormalizedWalletTrade,
  TradeTokenLeg,
  WalletTradesResponse,
} from '../types.js'
import {
  fetchMultiTokenInfo,
  fetchWalletTrades,
  type Fetcher,
  type RawMultiTokenItem,
} from '../lib/coingecko.js'
import { jsonResponse, toFiniteNumber } from '../lib/http.js'
import { parseSolanaAddress } from '../lib/solana.js'

const MAX_RANGE_MS = 30 * 24 * 60 * 60 * 1000
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/

function parseIsoDateMs(value: string): number | null {
  const trimmed = value.trim()
  if (!ISO_DATE_RE.test(trimmed)) return null
  const ms = Date.parse(trimmed)
  return Number.isFinite(ms) ? ms : null
}

function formatDexName(rawDex?: string | null): string {
  const clean = (rawDex ?? '').trim().toLowerCase()
  if (!clean) return 'Solana DEX'
  if (clean.includes('raydium')) return 'Raydium'
  if (clean.includes('meteora')) return 'Meteora'
  if (clean.includes('orca')) return 'Orca'
  if (clean.includes('pumpswap') || clean.includes('pump_swap')) return 'PumpSwap'
  if (clean.includes('pump')) return 'Pump.fun'
  if (clean.includes('jupiter')) return 'Jupiter'
  if (clean.includes('phoenix')) return 'Phoenix'
  if (clean.includes('lifinity')) return 'Lifinity'
  return clean
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function extractCursorFromNextLink(nextUrl?: string | null): string | null {
  if (!nextUrl) return null
  try {
    const parsed = new URL(nextUrl)
    return parsed.searchParams.get('cursor') ?? parsed.searchParams.get('page') ?? null
  } catch {
    return null
  }
}

function buildTokenLeg(
  mint: string,
  amountRaw: string | number | null | undefined,
  execPriceRaw: string | number | null | undefined,
  tokenMap: Map<string, RawMultiTokenItem['attributes']>,
): TradeTokenLeg {
  const meta = tokenMap.get(mint)
  const amount = toFiniteNumber(amountRaw, 0)
  const execPrice =
    execPriceRaw !== null && execPriceRaw !== undefined && execPriceRaw !== ''
      ? toFiniteNumber(execPriceRaw, 0)
      : null
  const currentPrice =
    meta?.price_usd !== null && meta?.price_usd !== undefined && meta.price_usd !== ''
      ? toFiniteNumber(meta.price_usd, 0)
      : null
  const reserveUsd =
    meta?.total_reserve_in_usd !== null &&
    meta?.total_reserve_in_usd !== undefined &&
    meta.total_reserve_in_usd !== ''
      ? toFiniteNumber(meta.total_reserve_in_usd, 0)
      : null

  const fallbackSymbol = mint.length > 6 ? `${mint.slice(0, 4)}…` : mint

  return {
    mint,
    symbol: meta?.symbol?.trim() || fallbackSymbol,
    name: meta?.name?.trim() || meta?.symbol?.trim() || 'Unknown Token',
    imageUrl: meta?.image_url ?? null,
    amount,
    executionPriceUsd: execPrice !== null && execPrice > 0 ? execPrice : null,
    currentPriceUsd: currentPrice !== null && currentPrice > 0 ? currentPrice : null,
    reserveUsd: reserveUsd !== null && reserveUsd >= 0 ? reserveUsd : null,
  }
}

export async function handleWalletTrades(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  fetcher: Fetcher = fetch,
): Promise<Response> {
  const url = new URL(request.url)
  const validAddress = parseSolanaAddress(url.searchParams.get('address'))
  if (!validAddress) {
    return jsonResponse(
      { error: 'Invalid or missing Solana wallet address' },
      { status: 400, corsHeaders },
    )
  }

  const rawToken = url.searchParams.get('token')?.trim() || null
  let validToken: string | null = null
  if (rawToken) {
    validToken = parseSolanaAddress(rawToken)
    if (!validToken) {
      return jsonResponse(
        { error: 'Invalid Solana token mint address' },
        { status: 400, corsHeaders },
      )
    }
  }

  const rawFrom = url.searchParams.get('from')?.trim() || null
  const rawTo = url.searchParams.get('to')?.trim() || null
  if ((rawFrom && !rawTo) || (!rawFrom && rawTo)) {
    return jsonResponse(
      { error: 'Both from and to date parameters must be supplied together' },
      { status: 400, corsHeaders },
    )
  }

  if (rawFrom && rawTo) {
    const fromMs = parseIsoDateMs(rawFrom)
    const toMs = parseIsoDateMs(rawTo)
    if (fromMs === null || toMs === null) {
      return jsonResponse(
        { error: 'Invalid ISO date format for from/to parameters' },
        { status: 400, corsHeaders },
      )
    }
    if (toMs < fromMs) {
      return jsonResponse(
        { error: 'to date must be on or after from date' },
        { status: 400, corsHeaders },
      )
    }
    if (toMs - fromMs > MAX_RANGE_MS) {
      return jsonResponse(
        { error: 'Date range between from and to cannot exceed 30 days' },
        { status: 400, corsHeaders },
      )
    }
  }

  const rawPerPage = url.searchParams.get('per_page')
  const parsedPerPage = rawPerPage ? Number.parseInt(rawPerPage, 10) : 50
  const perPage = Number.isFinite(parsedPerPage) ? Math.min(100, Math.max(1, parsedPerPage)) : 50

  const cursor = url.searchParams.get('cursor')?.trim() || null
  const includeAnomalousRaw = url.searchParams.get('include_anomalous')?.trim().toLowerCase()
  const includeAnomalous = includeAnomalousRaw === 'true' || includeAnomalousRaw === '1'

  const upstreamParams = new URLSearchParams()
  upstreamParams.set('per_page', String(perPage))
  if (validToken) upstreamParams.set('token', validToken)
  if (rawFrom && rawTo) {
    upstreamParams.set('from', rawFrom)
    upstreamParams.set('to', rawTo)
  }
  if (cursor) upstreamParams.set('cursor', cursor)
  if (includeAnomalous) upstreamParams.set('include_anomalous', 'true')

  const rawTrades = await fetchWalletTrades({
    address: validAddress,
    queryString: upstreamParams.toString(),
    env,
    fetcher,
  })

  if (!rawTrades) {
    const emptyResponse: WalletTradesResponse = {
      address: validAddress,
      trades: [],
      nextCursor: null,
      attribution: 'Powered by CoinGecko',
    }
    return jsonResponse(emptyResponse, {
      status: 200,
      cacheSeconds: 12,
      corsHeaders,
    })
  }

  const rawList = rawTrades.data ?? []
  const mints = new Set<string>()
  for (const item of rawList) {
    if (item.attributes.from_token_address) mints.add(item.attributes.from_token_address)
    if (item.attributes.to_token_address) mints.add(item.attributes.to_token_address)
  }

  const tokenItems = await fetchMultiTokenInfo(Array.from(mints), env, fetcher)
  const tokenMap = new Map<string, RawMultiTokenItem['attributes']>()
  for (const tokenItem of tokenItems) {
    if (tokenItem.attributes?.address) {
      tokenMap.set(tokenItem.attributes.address, tokenItem.attributes)
    }
  }

  const trades: NormalizedWalletTrade[] = rawList
    .map((item): NormalizedWalletTrade | null => {
      const attr = item.attributes
      const isAnomalous = Boolean(attr.is_anomalous ?? attr.anomalous)
      if (!includeAnomalous && isAnomalous) {
        return null
      }

      const fromToken = buildTokenLeg(
        attr.from_token_address,
        attr.from_token_amount,
        attr.price_from_in_usd,
        tokenMap,
      )
      const toToken = buildTokenLeg(
        attr.to_token_address,
        attr.to_token_amount,
        attr.price_to_in_usd,
        tokenMap,
      )

      if (validToken && fromToken.mint !== validToken && toToken.mint !== validToken) {
        return null
      }

      const poolId = item.relationships?.pool?.data?.id ?? ''
      const poolAddress = attr.pool_address?.trim() || poolId.replace(/^solana_/, '') || ''
      const dexRaw = attr.dex ?? item.relationships?.dex?.data?.id ?? null
      const kind = attr.kind?.toLowerCase() === 'sell' ? 'sell' : 'buy'

      return {
        id: item.id,
        txHash: attr.tx_hash,
        blockNumber: toFiniteNumber(attr.block_number, 0),
        timestamp: attr.block_timestamp,
        kind,
        poolAddress,
        dex: formatDexName(dexRaw),
        volumeUsd: toFiniteNumber(attr.volume_in_usd, 0),
        fromToken,
        toToken,
        ...(isAnomalous ? { isAnomalous: true } : {}),
      }
    })
    .filter((t): t is NormalizedWalletTrade => t !== null)

  const nextCursor =
    rawTrades.meta?.next_cursor ??
    rawTrades.meta?.cursor ??
    extractCursorFromNextLink(rawTrades.links?.next) ??
    null

  const payload: WalletTradesResponse = {
    address: validAddress,
    trades,
    nextCursor,
    attribution: 'Powered by CoinGecko',
  }

  return jsonResponse(payload, {
    status: 200,
    cacheSeconds: 12,
    corsHeaders,
  })
}
