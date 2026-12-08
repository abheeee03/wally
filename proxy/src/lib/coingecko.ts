import type { Env } from '../types.js'
import { withTtlCache } from './cache.js'
import { HttpError } from './http.js'

const DEFAULT_COINGECKO_BASE_URL = 'https://pro-api.coingecko.com/api/v3'

export interface RawWalletBalancesResponse {
  data: {
    id: string
    type: string
    attributes: {
      wallet_address: string
      total_value_usd: string
      total_holdings: number
      networks: Array<{
        network: string
        value_usd: string
        holdings: number
        last_updated_at: string
      }>
      balances: Array<{
        network: string
        address: string
        token_type: string
        name: string | null
        symbol: string | null
        decimals: number
        coingecko_coin_id: string | null
        balance_raw: string
        balance: string | null
        price_usd: string | null
        value_usd: string | null
        h24_price_change_percentage: string | null
        total_reserve_in_usd: string | null
      }>
    }
  }
}

export interface RawWalletPnlResponse {
  data: {
    id: string
    type: string
    attributes: {
      wallet_address: string
      total_realized_pnl_usd: string
      total_unrealized_pnl_usd: string
      total_tokens: number
      networks: Array<{
        network: string
        realized_pnl_usd: string
        unrealized_pnl_usd: string
        tokens: number
      }>
    }
  }
}

export interface RawTrendingPoolsResponse {
  data: Array<{
    id: string
    type: string
    attributes: {
      address: string
      name: string
      base_token_price_usd: string | null
      fdv_usd: string | null
      market_cap_usd: string | null
      price_change_percentage?: {
        h24?: string | null
      }
      volume_usd?: {
        h24?: string | null
      }
      reserve_in_usd: string | null
    }
    relationships?: {
      base_token?: {
        data?: {
          id: string
          type: string
        } | null
      }
    }
  }>
  included?: Array<{
    id: string
    type: string
    attributes?: {
      address?: string
      name?: string
      symbol?: string
      decimals?: number
      image_url?: string | null
      coingecko_coin_id?: string | null
    }
  }>
}

export interface RawFearAndGreedChartResponse {
  fear_and_greed: Array<[number, number, string]>
}

export interface RawNewsArticle {
  title: string
  url: string
  image?: string | null
  author?: string | null
  posted_at: string
  type?: string | null
  source_name?: string | null
  related_coin_ids?: string[]
}

export interface RawTokenInfoResponse {
  data: {
    id: string
    type: string
    attributes: {
      address: string
      name: string | null
      symbol: string | null
      decimals: number
      image_url: string | null
      coingecko_coin_id: string | null
      websites?: string[]
      discord_url?: string | null
      telegram_handle?: string | null
      twitter_handle?: string | null
      gt_score?: number | null
      gt_verified?: boolean
      holders?: {
        count?: number
        distribution_percentage?: Record<string, string>
        last_updated?: string
      } | null
      mint_authority: string | null
      freeze_authority: string | null
      is_honeypot?: boolean | string | null
      is_nsfw?: boolean
      developer_address?: string | null
      developer_holding_percentage?: string | null
    }
  }
}

export interface RawTopHoldersResponse {
  data: {
    id: string
    type: string
    attributes: {
      last_updated_at: string
      holders: Array<{
        rank: number
        address: string
        label: string | null
        amount: string
        percentage: string
        value: string
        explorer_url?: string
      }>
    }
  }
}

export type Fetcher = typeof fetch

function getCoinGeckoConfig(env: Env): { baseUrl: string; authHeader: string; apiKey: string } {
  const apiKey = env.COINGECKO_API_KEY?.trim()
  if (!apiKey) {
    throw new HttpError(500, 'COINGECKO_API_KEY is not configured')
  }

  const baseUrl = (env.COINGECKO_API_BASE_URL?.trim() || DEFAULT_COINGECKO_BASE_URL).replace(/\/+$/, '')
  const authHeader = baseUrl.includes('pro-api.coingecko.com') ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'

  return { baseUrl, authHeader, apiKey }
}

async function fetchCoinGeckoJson<T>(
  path: string,
  env: Env,
  fetcher: Fetcher = fetch,
): Promise<T> {
  const { baseUrl, authHeader, apiKey } = getCoinGeckoConfig(env)
  const url = `${baseUrl}${path}`

  const response = await fetcher(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      [authHeader]: apiKey,
    },
  })

  if (!response.ok) {
    if (response.status === 404) {
      throw new HttpError(404, 'Resource not found on CoinGecko')
    }
    if (response.status === 429) {
      throw new HttpError(429, 'CoinGecko rate limit exceeded')
    }
    if (response.status === 401 || response.status === 403) {
      throw new HttpError(502, 'CoinGecko upstream authentication or plan error')
    }
    throw new HttpError(502, `CoinGecko upstream error (${response.status})`)
  }

  return (await response.json()) as T
}

export async function fetchWalletBalances(
  address: string,
  env: Env,
  fetcher: Fetcher = fetch,
): Promise<RawWalletBalancesResponse | null> {
  try {
    const { data } = await withTtlCache<RawWalletBalancesResponse | null>(
      `cg/wallet-balances/${address}`,
      15,
      async () => {
        try {
          return await fetchCoinGeckoJson<RawWalletBalancesResponse>(
            `/onchain/wallets/${encodeURIComponent(address)}/balances?networks=solana&per_page=100`,
            env,
            fetcher,
          )
        } catch (err) {
          // Fresh or inactive Solana addresses can return 404 from CoinGecko
          if (err instanceof HttpError && err.status === 404) {
            return null
          }
          throw err
        }
      },
    )
    return data
  } catch (err) {
    if (err instanceof HttpError) throw err
    throw new HttpError(502, 'Failed to fetch wallet balances from CoinGecko')
  }
}

export async function fetchWalletPnl(
  address: string,
  env: Env,
  fetcher: Fetcher = fetch,
): Promise<RawWalletPnlResponse | null> {
  try {
    const { data } = await withTtlCache<RawWalletPnlResponse>(
      `cg/wallet-pnl/${address}`,
      60,
      () =>
        fetchCoinGeckoJson<RawWalletPnlResponse>(
          `/onchain/wallets/${encodeURIComponent(address)}/pnl?networks=solana`,
          env,
          fetcher,
        ),
    )
    return data
  } catch {
    return null
  }
}

export async function fetchTrendingPools(
  env: Env,
  fetcher: Fetcher = fetch,
): Promise<RawTrendingPoolsResponse> {
  const { data } = await withTtlCache<RawTrendingPoolsResponse>(
    'cg/trending-pools/solana/24h',
    60,
    () =>
      fetchCoinGeckoJson<RawTrendingPoolsResponse>(
        '/onchain/networks/solana/trending_pools?include=base_token&duration=24h',
        env,
        fetcher,
      ),
  )
  return data
}

export async function fetchFearAndGreedChart(
  env: Env,
  fetcher: Fetcher = fetch,
): Promise<RawFearAndGreedChartResponse | null> {
  try {
    const { data } = await withTtlCache<RawFearAndGreedChartResponse>(
      'cg/global/fear-and-greed/1d',
      60,
      () =>
        fetchCoinGeckoJson<RawFearAndGreedChartResponse>(
          '/global/fear_and_greed_chart?days=1',
          env,
          fetcher,
        ),
    )
    return data
  } catch {
    return null
  }
}

export async function fetchTokenInfo(
  mint: string,
  env: Env,
  fetcher: Fetcher = fetch,
): Promise<RawTokenInfoResponse> {
  const { data } = await withTtlCache<RawTokenInfoResponse>(
    `cg/token-info/${mint}`,
    60,
    () =>
      fetchCoinGeckoJson<RawTokenInfoResponse>(
        `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/info`,
        env,
        fetcher,
      ),
  )
  return data
}

export async function fetchCryptoNews(
  options: {
    coinId?: string | null
    page?: number
    perPage?: number
    env: Env
    fetcher?: Fetcher
  },
): Promise<RawNewsArticle[]> {
  const { coinId, page = 1, perPage = 10, env, fetcher = fetch } = options
  const params = new URLSearchParams({
    language: 'en',
    page: String(page),
    per_page: String(perPage),
  })
  if (coinId) {
    params.set('coin_id', coinId)
  }

  const cacheKey = `cg/news/${coinId ?? 'all'}/${page}/${perPage}`
  const { data } = await withTtlCache<RawNewsArticle[]>(cacheKey, 120, () =>
    fetchCoinGeckoJson<RawNewsArticle[]>(`/news?${params.toString()}`, env, fetcher),
  )
  return data
}

export async function fetchTopHolders(
  mint: string,
  env: Env,
  fetcher: Fetcher = fetch,
): Promise<RawTopHoldersResponse | null> {
  try {
    const { data } = await withTtlCache<RawTopHoldersResponse>(
      `cg/top-holders/${mint}/10`,
      60,
      () =>
        fetchCoinGeckoJson<RawTopHoldersResponse>(
          `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/top_holders?holders=10`,
          env,
          fetcher,
        ),
    )
    return data
  } catch {
    return null
  }
}
