import type { Env, WalletHolding, WalletSummaryResponse } from '../types.js'
import { fetchWalletBalances, fetchWalletPnl, type Fetcher } from '../lib/coingecko.js'
import { jsonResponse, toFiniteNumber } from '../lib/http.js'
import { parseSolanaAddress } from '../lib/solana.js'

function computeBalance(balance: string | null, balanceRaw: string, decimals: number): number {
  if (balance !== null && balance !== undefined) {
    return toFiniteNumber(balance, 0)
  }
  const raw = toFiniteNumber(balanceRaw, 0)
  if (!Number.isFinite(decimals) || decimals < 0) return raw
  return raw / 10 ** decimals
}

export async function handleWalletSummary(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  fetcher: Fetcher = fetch,
): Promise<Response> {
  const url = new URL(request.url)
  const rawAddress = url.searchParams.get('address')
  const validAddress = parseSolanaAddress(rawAddress)

  if (!validAddress) {
    return jsonResponse(
      { error: 'Invalid or missing Solana wallet address' },
      { status: 400, corsHeaders },
    )
  }

  const [balancesRes, pnlRes] = await Promise.all([
    fetchWalletBalances(validAddress, env, fetcher),
    fetchWalletPnl(validAddress, env, fetcher).catch(() => null),
  ])

  const attrs = balancesRes?.data?.attributes
  const rawBalances = attrs?.balances ?? []

  const holdings: WalletHolding[] = rawBalances.map((item) => ({
    network: item.network,
    mint: item.address,
    tokenType: item.token_type,
    name: item.name?.trim() || 'Unknown Token',
    symbol: item.symbol?.trim() || 'UNKNOWN',
    decimals: item.decimals,
    coingeckoCoinId: item.coingecko_coin_id ?? null,
    balanceRaw: item.balance_raw,
    balance: computeBalance(item.balance, item.balance_raw, item.decimals),
    priceUsd: toFiniteNumber(item.price_usd, 0),
    valueUsd: toFiniteNumber(item.value_usd, 0),
    priceChange24h: toFiniteNumber(item.h24_price_change_percentage, 0),
    liquidityUsd: toFiniteNumber(item.total_reserve_in_usd, 0),
  }))

  const totalValueUsd = attrs ? toFiniteNumber(attrs.total_value_usd, 0) : 0
  const totalHoldings = attrs?.total_holdings ?? holdings.length
  const lastUpdatedAt = attrs?.networks?.[0]?.last_updated_at ?? new Date().toISOString()

  const summary: WalletSummaryResponse = {
    address: validAddress,
    totalValueUsd,
    totalHoldings,
    realizedPnlUsd: toFiniteNumber(pnlRes?.data?.attributes?.total_realized_pnl_usd, 0),
    unrealizedPnlUsd: toFiniteNumber(pnlRes?.data?.attributes?.total_unrealized_pnl_usd, 0),
    holdings,
    lastUpdatedAt,
    attribution: 'Powered by CoinGecko',
  }

  return jsonResponse(summary, {
    status: 200,
    cacheSeconds: 15,
    corsHeaders,
  })
}
