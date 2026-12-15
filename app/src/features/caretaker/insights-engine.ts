import { HEALTH_THRESHOLDS } from '@/constants/thresholds'
import type { RecentActivityItem } from '@/features/caretaker/data-access/use-wally-data'
import type { HealthEvaluation } from '@/features/caretaker/types'
import { detectTiltClusters } from '@/features/trades/trade-analytics-engine'
import type {
  CryptoNewsItem,
  MarketPulseResponse,
  NormalizedWalletTrade,
  TrendingPoolItem,
  WalletSummaryResponse,
} from '@/services/proxy-client'

export type MoverSafetyTier = 'safe' | 'caution' | 'risky'

export interface TrenchMoverClassification {
  tier: MoverSafetyTier
  badge: string
  reason: string
}

export interface BagInsightItem {
  id: string
  tone: 'warning' | 'positive' | 'neutral'
  title: string
  detail: string
  inspectMint?: string
}

export interface BagCoinFilter {
  id: string | null
  label: string
}

export interface TradeCoachReport {
  txCount7d: number
  rapidBurstCount: number
  realizedPnlUsd: number
  unrealizedPnlUsd: number
  statusLabel: string
  statusTone: 'danger' | 'warning' | 'success'
  summaryLine: string
  coachingLine: string
}

function formatCompactMoney(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `$${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `$${(abs / 1_000).toFixed(1)}K`
  return `$${abs.toFixed(2)}`
}

function formatSignedMoney(value: number): string {
  const prefix = value >= 0 ? '+' : '-'
  return `${prefix}${formatCompactMoney(value)}`
}

export function classifyTrenchMover(pool: TrendingPoolItem): TrenchMoverClassification {
  if (pool.liquidityUsd < 20_000) {
    return {
      tier: 'risky',
      badge: 'Thin Trap',
      reason: 'Sub-$20K pool reserve carries high slippage & rug risk',
    }
  }

  if (pool.liquidityUsd < HEALTH_THRESHOLDS.THIN_LIQUIDITY_USD || pool.priceChange24h >= 200) {
    return {
      tier: 'caution',
      badge: 'Volatile',
      reason:
        pool.liquidityUsd < HEALTH_THRESHOLDS.THIN_LIQUIDITY_USD
          ? 'Below $50K liquidity threshold · size with caution'
          : 'Parabolic 24h move · watch for sharp mean reversion',
    }
  }

  if (pool.liquidityUsd >= 250_000) {
    return {
      tier: 'safe',
      badge: 'Deep Safe',
      reason: 'Deep reserve pool with healthy 24h trading depth',
    }
  }

  return {
    tier: 'safe',
    badge: 'Liquid',
    reason: 'Above $50K pool reserve threshold',
  }
}

export function extractBagCoinFilters(walletSummary: WalletSummaryResponse | null): BagCoinFilter[] {
  const filters: BagCoinFilter[] = [{ id: null, label: 'All Bags' }]
  const seen = new Set<string>([''])

  if (walletSummary) {
    const sorted = [...walletSummary.holdings]
      .filter((holding) => Boolean(holding.coingeckoCoinId) && holding.valueUsd >= 1)
      .sort((a, b) => b.valueUsd - a.valueUsd)

    for (const holding of sorted) {
      const coinId = holding.coingeckoCoinId
      if (!coinId || seen.has(coinId)) continue
      seen.add(coinId)
      filters.push({
        id: coinId,
        label: holding.symbol.toUpperCase(),
      })
      if (filters.length >= 5) break
    }
  }

  if (!seen.has('solana')) {
    filters.push({ id: 'solana', label: 'SOL' })
  }

  return filters
}

export function selectBagNewsArticles(options: {
  selectedCoinId: string | null
  bagCoinArticles: CryptoNewsItem[]
  allArticles: CryptoNewsItem[]
  coinFilters: BagCoinFilter[]
}): CryptoNewsItem[] {
  const { selectedCoinId, bagCoinArticles, allArticles, coinFilters } = options

  if (selectedCoinId) {
    return bagCoinArticles
  }

  const heldCoinIds = new Set(coinFilters.map((filter) => filter.id).filter((id): id is string => Boolean(id)))

  const seenUrls = new Set<string>()
  const merged: CryptoNewsItem[] = []

  for (const article of allArticles) {
    if (article.relatedCoinIds.some((id) => heldCoinIds.has(id)) && !seenUrls.has(article.url)) {
      seenUrls.add(article.url)
      merged.push(article)
    }
  }

  for (const article of bagCoinArticles) {
    if (!seenUrls.has(article.url)) {
      seenUrls.add(article.url)
      merged.push(article)
    }
  }

  return merged
}

export function buildBagInsights(options: {
  walletSummary: WalletSummaryResponse | null
  evaluation: HealthEvaluation
  marketPulse: MarketPulseResponse | null
}): BagInsightItem[] {
  const { walletSummary, evaluation, marketPulse } = options
  const insights: BagInsightItem[] = []
  const fg = marketPulse?.fearAndGreed

  const thinHolding = evaluation.thinLiquidityHoldings[0]
  if (thinHolding) {
    insights.push({
      id: `thin-${thinHolding.mint}`,
      tone: 'warning',
      title: `Thin liquidity on ${thinHolding.symbol}`,
      detail: `${formatCompactMoney(thinHolding.liquidityUsd)} pool reserve vs ${formatCompactMoney(thinHolding.valueUsd)} held. Tap to inspect mint/freeze & top holders.`,
      inspectMint: thinHolding.mint,
    })
  }

  const concentrated = evaluation.concentratedHoldings[0]
  if (concentrated && walletSummary && walletSummary.totalValueUsd > 0) {
    const pct = Math.round((concentrated.valueUsd / walletSummary.totalValueUsd) * 100)
    insights.push({
      id: `conc-${concentrated.mint}`,
      tone: 'warning',
      title: `${pct}% concentrated in ${concentrated.symbol}`,
      detail: `High single-asset weight increases volatility shock. Avoid adding size unless depth exceeds $50K.`,
      inspectMint: concentrated.mint,
    })
  }

  if (walletSummary && walletSummary.holdings.length > 0) {
    const meaningful = walletSummary.holdings.filter((h) => h.valueUsd >= 1)
    const topMover = [...meaningful].sort((a, b) => Math.abs(b.priceChange24h) - Math.abs(a.priceChange24h))[0]
    if (topMover) {
      const isUp = topMover.priceChange24h >= 0
      insights.push({
        id: `mover-${topMover.mint}`,
        tone: isUp ? 'positive' : 'neutral',
        title: `${topMover.symbol} moved ${isUp ? '+' : ''}${topMover.priceChange24h.toFixed(1)}% (24h)`,
        detail: `${formatCompactMoney(topMover.valueUsd)} position in your wallet${fg ? ` while Market Fear & Greed sits at ${fg.value}.` : '.'}`,
        inspectMint: topMover.mint,
      })
    }
  }

  if (insights.length === 0) {
    insights.push({
      id: 'pulse-default',
      tone: fg && fg.value <= 25 ? 'warning' : 'positive',
      title: fg ? `Fear & Greed Index at ${fg.value}` : 'Solana market pulse synced',
      detail:
        fg && fg.value <= 25
          ? 'Market sentiment is fearful — prioritize deep-liquidity pools and skip low-reserve chases.'
          : `Wallet health is ${evaluation.score}/100 with clean liquidity balance across active Solana positions.`,
    })
  }

  return insights.slice(0, 3)
}

export function buildTradeCoachReport(options: {
  activity: RecentActivityItem[]
  trades?: NormalizedWalletTrade[]
  walletSummary: WalletSummaryResponse | null
  marketPulse: MarketPulseResponse | null
  evaluation: HealthEvaluation
  nowSec?: number
}): TradeCoachReport {
  const { activity, trades, walletSummary, marketPulse, evaluation, nowSec = Math.floor(Date.now() / 1000) } = options
  const weekCutoff = nowSec - 7 * 86_400

  let txCount7d = 0
  let rapidBurstCount = 0

  if (trades && trades.length > 0) {
    const recentTrades = trades.filter((t) => {
      const sec = Math.floor(Date.parse(t.timestamp) / 1000)
      return Number.isFinite(sec) && sec >= weekCutoff
    })
    txCount7d = recentTrades.length
    rapidBurstCount = detectTiltClusters(recentTrades).clusters.length
  } else {
    const timestamps = activity
      .map((item) => item.blockTime)
      .filter((ts): ts is number => ts !== null && ts >= weekCutoff)
      .sort((a, b) => b - a)

    txCount7d = timestamps.length
    for (let i = 0; i < timestamps.length - 1; i += 1) {
      if (timestamps[i]! - timestamps[i + 1]! <= 900) {
        rapidBurstCount += 1
      }
    }
  }

  const realizedPnlUsd = walletSummary?.realizedPnlUsd ?? 0
  const unrealizedPnlUsd = walletSummary?.unrealizedPnlUsd ?? 0
  const fg = marketPulse?.fearAndGreed.value ?? 50
  const actionWord = txCount7d === 1 ? 'swap/tx' : 'swaps/txs'
  const summaryLine = `${txCount7d} Solana ${actionWord} this week · Net realized ${formatSignedMoney(realizedPnlUsd)}`

  if (rapidBurstCount >= 2 || (txCount7d >= 8 && realizedPnlUsd < 0)) {
    return {
      txCount7d,
      rapidBurstCount,
      realizedPnlUsd,
      unrealizedPnlUsd,
      statusLabel: 'Cooldown Needed',
      statusTone: 'danger',
      summaryLine,
      coachingLine: `${rapidBurstCount > 0 ? `${rapidBurstCount} rapid back-to-back moves (<15m apart)` : `${txCount7d} txs in 7d`} with ${formatSignedMoney(realizedPnlUsd)} realized — step away before revenge-trading.`,
    }
  }

  if (realizedPnlUsd < -1 || evaluation.flags.some((f) => f.code === 'HEAVY_DRAWDOWN')) {
    return {
      txCount7d,
      rapidBurstCount,
      realizedPnlUsd,
      unrealizedPnlUsd,
      statusLabel: 'Round-Trip Watch',
      statusTone: 'warning',
      summaryLine,
      coachingLine: `Realized is ${formatSignedMoney(realizedPnlUsd)} — don't widen risk chasing green candles in thin pools to break even.`,
    }
  }

  const thinHolding = evaluation.thinLiquidityHoldings[0]
  if (realizedPnlUsd > 0 && thinHolding) {
    return {
      txCount7d,
      rapidBurstCount,
      realizedPnlUsd,
      unrealizedPnlUsd,
      statusLabel: 'Protect Gains',
      statusTone: 'warning',
      summaryLine,
      coachingLine: `Realized ${formatSignedMoney(realizedPnlUsd)}, but ${thinHolding.symbol} sits on ${formatCompactMoney(thinHolding.liquidityUsd)} depth — trim into strength before round-tripping.`,
    }
  }

  if (txCount7d === 0) {
    return {
      txCount7d,
      rapidBurstCount,
      realizedPnlUsd,
      unrealizedPnlUsd,
      statusLabel: 'Low Churn',
      statusTone: 'success',
      summaryLine,
      coachingLine: `Zero swaps this week while Fear & Greed sits at ${fg} — sitting on your hands protects capital from choppy spreads.`,
    }
  }

  return {
    txCount7d,
    rapidBurstCount,
    realizedPnlUsd,
    unrealizedPnlUsd,
    statusLabel: 'Steady Hands',
    statusTone: 'success',
    summaryLine,
    coachingLine: `Measured ${txCount7d}-tx week with ${formatSignedMoney(realizedPnlUsd)} realized — keep entries patient and avoid rapid over-trading.`,
  }
}
