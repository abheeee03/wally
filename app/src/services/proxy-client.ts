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
  realizedPnlUsd?: number
  unrealizedPnlUsd?: number
  totalBuyUsd?: number
  totalSellUsd?: number
}

export interface TokenPnlItem {
  mint: string
  symbol?: string
  realizedPnlUsd: number
  unrealizedPnlUsd: number
  totalBuyUsd: number
  totalSellUsd: number
  buyCount?: number
  sellCount?: number
}

export interface WalletSummaryResponse {
  address: string
  totalValueUsd: number
  totalHoldings: number
  realizedPnlUsd: number
  unrealizedPnlUsd: number
  totalTokensTraded?: number
  tokenPnl?: TokenPnlItem[]
  holdings: WalletHolding[]
  lastUpdatedAt: string
  attribution: string
}

export interface TradeTokenLeg {
  mint: string
  symbol: string
  name: string
  imageUrl: string | null
  amount: number
  executionPriceUsd: number | null
  currentPriceUsd: number | null
  reserveUsd: number | null
}

export interface NormalizedWalletTrade {
  id: string
  txHash: string
  blockNumber: number
  timestamp: string
  kind: 'buy' | 'sell'
  poolAddress: string
  dex: string
  volumeUsd: number
  fromToken: TradeTokenLeg
  toToken: TradeTokenLeg
  isAnomalous?: boolean
}

export interface WalletTradesResponse {
  address: string
  trades: NormalizedWalletTrade[]
  nextCursor: string | null
  attribution: string
}

export interface FetchWalletTradesParams {
  address: string
  token?: string | null
  from?: string | null
  to?: string | null
  cursor?: string | null
  perPage?: number
  includeAnomalous?: boolean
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

export interface CryptoNewsItem {
  title: string
  url: string
  imageUrl: string | null
  author: string | null
  postedAt: string
  type: 'news' | 'guide'
  sourceName: string
  relatedCoinIds: string[]
}

export interface NewsResponse {
  articles: CryptoNewsItem[]
  updatedAt: string
  attribution: string
}

export interface SiwsNoncePayload {
  chainId: 'solana:mainnet'
  domain: string
  expirationTime: string
  issuedAt: string
  nonce: string
  statement: string
  uri: string
  version: '1'
}

export interface SiwsVerifyRequest {
  address: string
  nonce: string
  signature: number[]
  signedMessage: number[]
}

export interface SiwsVerifyResponse {
  address: string
  verified: boolean
  isSeeker: boolean
  mintAddresses: string[]
  unlockedSkins: string[]
  verifiedAt: string
}

export function getProxyBaseUrl(): string {
  const url = process.env.EXPO_PUBLIC_PROXY_URL?.trim()
  if (!url) {
    throw new Error('EXPO_PUBLIC_PROXY_URL is not configured in .env')
  }
  return url.replace(/\/+$/, '')
}

export function getProxyRpcUrl(fallback = 'https://api.mainnet-beta.solana.com'): string {
  const url = process.env.EXPO_PUBLIC_PROXY_URL?.trim()
  if (!url) {
    return fallback
  }
  return `${url.replace(/\/+$/, '')}/rpc`
}

async function requestProxyJson<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const baseUrl = getProxyBaseUrl()
  const { method = 'GET', body, signal } = options
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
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

function fetchProxyJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  return requestProxyJson<T>(path, { method: 'GET', signal })
}

export function fetchSiwsNonce(signal?: AbortSignal): Promise<SiwsNoncePayload> {
  return requestProxyJson<SiwsNoncePayload>('/siws/nonce', { method: 'POST', signal })
}

export function verifySiwsSeeker(body: SiwsVerifyRequest, signal?: AbortSignal): Promise<SiwsVerifyResponse> {
  return requestProxyJson<SiwsVerifyResponse>('/siws/verify', { method: 'POST', body, signal })
}

export function fetchProxyHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return fetchProxyJson<HealthResponse>('/health', signal)
}

export function fetchWalletSummary(address: string, signal?: AbortSignal): Promise<WalletSummaryResponse> {
  return fetchProxyJson<WalletSummaryResponse>(`/wallet-summary?address=${encodeURIComponent(address)}`, signal)
}

export function fetchWalletTrades(
  params: FetchWalletTradesParams,
  signal?: AbortSignal,
): Promise<WalletTradesResponse> {
  const qs = new URLSearchParams()
  qs.set('address', params.address)
  if (params.token) qs.set('token', params.token)
  if (params.from && params.to) {
    qs.set('from', params.from)
    qs.set('to', params.to)
  }
  if (params.cursor) qs.set('cursor', params.cursor)
  if (params.perPage) qs.set('per_page', String(params.perPage))
  if (params.includeAnomalous) qs.set('include_anomalous', 'true')
  return fetchProxyJson<WalletTradesResponse>(`/wallet-trades?${qs.toString()}`, signal)
}

export function fetchMarketPulse(signal?: AbortSignal): Promise<MarketPulseResponse> {
  return fetchProxyJson<MarketPulseResponse>('/market-pulse', signal)
}

export function fetchTokenAudit(mint: string, signal?: AbortSignal): Promise<TokenAuditResponse> {
  return fetchProxyJson<TokenAuditResponse>(`/token-audit?mint=${encodeURIComponent(mint)}`, signal)
}

export function fetchCryptoNews(
  options?: { coinId?: string | null; perPage?: number },
  signal?: AbortSignal,
): Promise<NewsResponse> {
  const params = new URLSearchParams()
  if (options?.perPage) {
    params.set('per_page', String(options.perPage))
  }
  if (options?.coinId) {
    params.set('coin_id', options.coinId)
  }
  const qs = params.toString()
  return fetchProxyJson<NewsResponse>(qs ? `/news?${qs}` : '/news', signal)
}
