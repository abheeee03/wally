export interface Env {
  COINGECKO_API_KEY?: string | undefined
  COINGECKO_API_BASE_URL?: string | undefined
  ALLOWED_ORIGINS?: string | undefined
  SOLANA_MAINNET_RPC_URL?: string | undefined
  SEEKER_DEV_ALLOWLIST?: string | undefined
  SIWS_SECRET?: string | undefined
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

export interface SiwsVerifyResponse {
  address: string
  verified: true
  isSeeker: boolean
  mintAddresses: string[]
  unlockedSkins: ('arc')[]
  verifiedAt: string
}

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
