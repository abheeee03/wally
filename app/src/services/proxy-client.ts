export interface HealthResponse {
  ok: true
  service: 'wally-proxy'
}

export interface WalletHolding {
  network: string
  mint: string
  tokenType: string
  name: string
  symbol: string
  decimals: number
  coingeckoCoinId: string | null
  balanceRaw: string
  balance: number
  priceUsd: number
  valueUsd: number
  priceChange24h: number
  liquidityUsd: number
}

export interface WalletSummaryResponse {
  address: string
  totalValueUsd: number
  totalHoldings: number
  realizedPnlUsd: number
  unrealizedPnlUsd: number
  holdings: WalletHolding[]
  lastUpdatedAt: string
  attribution: string
}

export interface TrendingPoolItem {
  poolAddress: string
  name: string
  baseTokenMint: string | null
  baseTokenSymbol: string | null
  baseTokenName: string | null
  baseTokenImageUrl: string | null
  priceUsd: number
  priceChange24h: number
  volume24hUsd: number
  liquidityUsd: number
  fdvUsd: number
  marketCapUsd: number | null
}

export interface FearAndGreedSnapshot {
  value: number
  label: string
  timestamp: number | null
}

export interface MarketPulseResponse {
  fearAndGreed: FearAndGreedSnapshot
  trendingPools: TrendingPoolItem[]
  updatedAt: string
  attribution: string
}

export interface TokenHolderSummary {
  rank: number
  address: string
  label: string | null
  amount: string
  percentage: number
  valueUsd: number
  explorerUrl: string | null
}

export interface TokenAuditResponse {
  mint: string
  name: string
  symbol: string
  decimals: number
  imageUrl: string | null
  coingeckoCoinId: string | null
  mintAuthority: string | null
  freezeAuthority: string | null
  isHoneypot: boolean | 'unknown'
  isNsfw: boolean
  gtScore: number | null
  gtVerified: boolean
  holdersCount: number | null
  top10HolderPercent: number | null
  developerAddress: string | null
  developerHoldingPercent: number | null
  websites: string[]
  twitterHandle: string | null
  telegramHandle: string | null
  discordUrl: string | null
  topHolders: TokenHolderSummary[]
  lastUpdatedAt: string | null
  attribution: string
}

export function getProxyBaseUrl(): string {
  const url = process.env.EXPO_PUBLIC_PROXY_URL?.trim()
  if (!url) {
    throw new Error('EXPO_PUBLIC_PROXY_URL is not configured in .env')
  }
  return url.replace(/\/+$/, '')
}

async function fetchProxyJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const baseUrl = getProxyBaseUrl()
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    signal,
  })

  if (!response.ok) {
    let errorMessage = `Proxy request failed (${response.status})`
    try {
      const errBody = (await response.json()) as { error?: string }
      if (errBody.error) {
        errorMessage = errBody.error
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(errorMessage)
  }

  return (await response.json()) as T
}

export function fetchProxyHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return fetchProxyJson<HealthResponse>('/health', signal)
}

export function fetchWalletSummary(address: string, signal?: AbortSignal): Promise<WalletSummaryResponse> {
  return fetchProxyJson<WalletSummaryResponse>(`/wallet-summary?address=${encodeURIComponent(address)}`, signal)
}

export function fetchMarketPulse(signal?: AbortSignal): Promise<MarketPulseResponse> {
  return fetchProxyJson<MarketPulseResponse>('/market-pulse', signal)
}

export function fetchTokenAudit(mint: string, signal?: AbortSignal): Promise<TokenAuditResponse> {
  return fetchProxyJson<TokenAuditResponse>(`/token-audit?mint=${encodeURIComponent(mint)}`, signal)
}
