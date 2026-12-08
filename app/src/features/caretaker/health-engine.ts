import { EXEMPT_SOL_MINTS, EXEMPT_STABLE_MINTS, EXEMPT_STABLE_SYMBOLS, HEALTH_THRESHOLDS } from '@/constants/thresholds'
import type { HealthEvaluation, HealthFlag, HoldingLiquidityTier, RentScanResult } from '@/features/caretaker/types'
import type { MarketPulseResponse, WalletHolding, WalletSummaryResponse } from '@/services/proxy-client'

export function isSolOrStableHolding(holding: WalletHolding): boolean {
  if (holding.tokenType === 'native') return true
  if (EXEMPT_SOL_MINTS.has(holding.mint)) return true
  if (EXEMPT_STABLE_MINTS.has(holding.mint)) return true
  if (EXEMPT_STABLE_SYMBOLS.has(holding.symbol.toUpperCase())) return true
  return false
}

export function classifyHoldingTier(holding: WalletHolding): HoldingLiquidityTier {
  if (holding.balance > 0 && holding.valueUsd < HEALTH_THRESHOLDS.DUST_MAX_VALUE_USD) {
    if (holding.liquidityUsd < HEALTH_THRESHOLDS.DEAD_DUST_LIQUIDITY_USD) {
      return 'dead_dust'
    }
    return holding.liquidityUsd < HEALTH_THRESHOLDS.THIN_LIQUIDITY_USD ? 'thin' : 'salvageable_dust'
  }
  if (!isSolOrStableHolding(holding) && holding.liquidityUsd < HEALTH_THRESHOLDS.THIN_LIQUIDITY_USD) {
    return 'thin'
  }
  return 'deep'
}

export function evaluateWalletHealth(
  walletSummary: WalletSummaryResponse | null,
  rentScan: RentScanResult | null,
  marketPulse: MarketPulseResponse | null,
): HealthEvaluation {
  const holdings = walletSummary?.holdings ?? []
  const totalValueUsd = walletSummary?.totalValueUsd ?? 0
  const unrealizedPnlUsd = walletSummary?.unrealizedPnlUsd ?? 0

  let score = 100
  const flags: HealthFlag[] = []

  // 1. Thin-Pool Exposure (-25 per risky slice, max -50)
  const thinLiquidityHoldings = holdings.filter(
    (h) =>
      !isSolOrStableHolding(h) &&
      h.valueUsd >= HEALTH_THRESHOLDS.THIN_LIQUIDITY_MIN_VALUE_USD &&
      h.liquidityUsd < HEALTH_THRESHOLDS.THIN_LIQUIDITY_USD,
  )
  if (thinLiquidityHoldings.length > 0) {
    const impact = Math.min(
      thinLiquidityHoldings.length * HEALTH_THRESHOLDS.THIN_LIQUIDITY_PENALTY,
      HEALTH_THRESHOLDS.THIN_LIQUIDITY_MAX_PENALTY,
    )
    score -= impact
    const symbols = thinLiquidityHoldings.map((h) => h.symbol).join(', ')
    flags.push({
      code: 'THIN_LIQUIDITY',
      label: 'Thin-Pool Exposure',
      detail: `${symbols} sits in pool(s) under $${(HEALTH_THRESHOLDS.THIN_LIQUIDITY_USD / 1000).toFixed(0)}K liquidity.`,
      impact: -impact,
    })
  }

  // 2. Single-Asset Concentration (> 45% non-SOL/non-stablecoin)
  const concentratedHoldings =
    totalValueUsd > 0
      ? holdings.filter(
          (h) => !isSolOrStableHolding(h) && h.valueUsd / totalValueUsd > HEALTH_THRESHOLDS.HIGH_CONCENTRATION_RATIO,
        )
      : []

  if (concentratedHoldings.length > 0) {
    score -= HEALTH_THRESHOLDS.HIGH_CONCENTRATION_PENALTY
    const top = concentratedHoldings[0]!
    const pct = Math.round((top.valueUsd / totalValueUsd) * 100)
    flags.push({
      code: 'HIGH_CONCENTRATION',
      label: 'Single-Asset Concentration',
      detail: `${top.symbol} makes up ${pct}% of your portfolio.`,
      impact: -HEALTH_THRESHOLDS.HIGH_CONCENTRATION_PENALTY,
    })
  }

  // 3. Severe Unrealized Drawdown (< -20% of total value)
  if (totalValueUsd > 0 && unrealizedPnlUsd < HEALTH_THRESHOLDS.HEAVY_DRAWDOWN_RATIO * totalValueUsd) {
    score -= HEALTH_THRESHOLDS.HEAVY_DRAWDOWN_PENALTY
    flags.push({
      code: 'HEAVY_DRAWDOWN',
      label: 'Heavy Drawdown',
      detail: `Unrealized PnL is -$${Math.abs(unrealizedPnlUsd).toFixed(2)}.`,
      impact: -HEALTH_THRESHOLDS.HEAVY_DRAWDOWN_PENALTY,
    })
  }

  // 4. Trapped SOL Rent (opportunity, 0 penalty)
  const emptyCount = rentScan?.emptyAccountCount ?? 0
  const reclaimableSol = rentScan?.reclaimableSol ?? 0
  if (emptyCount >= HEALTH_THRESHOLDS.MIN_RENT_ACCOUNTS) {
    flags.push({
      code: 'RENT_CLAIMABLE',
      label: 'Trapped SOL Rent',
      detail: `${emptyCount} empty account${emptyCount === 1 ? '' : 's'} locking ${reclaimableSol.toFixed(4)} SOL.`,
      impact: 0,
    })
  }

  // 5. Market Spike / Extreme Fear (-5 ambient alert)
  const holdingMints = new Set(holdings.map((h) => h.mint))
  const overlappingTrending = (marketPulse?.trendingPools ?? []).filter(
    (pool) =>
      pool.baseTokenMint !== null &&
      holdingMints.has(pool.baseTokenMint) &&
      pool.priceChange24h >= HEALTH_THRESHOLDS.MARKET_SPIKE_CHANGE_24H,
  )
  const fearValue = marketPulse?.fearAndGreed?.value
  const isExtremeFear = typeof fearValue === 'number' && fearValue <= HEALTH_THRESHOLDS.EXTREME_FEAR_VALUE

  if (overlappingTrending.length > 0 || isExtremeFear) {
    score -= HEALTH_THRESHOLDS.MARKET_VOLATILITY_PENALTY
    const reasons: string[] = []
    if (overlappingTrending.length > 0) {
      reasons.push(
        `${overlappingTrending[0]!.baseTokenSymbol ?? 'Held token'} surged +${overlappingTrending[0]!.priceChange24h.toFixed(1)}% (24h)`,
      )
    }
    if (isExtremeFear) {
      reasons.push(`Market Fear & Greed at ${fearValue} (${marketPulse?.fearAndGreed.label ?? 'extreme_fear'})`)
    }
    flags.push({
      code: 'MARKET_VOLATILITY',
      label: 'Market Volatility',
      detail: reasons.join(' · '),
      impact: -HEALTH_THRESHOLDS.MARKET_VOLATILITY_PENALTY,
    })
  }

  // Dust classification for non-zero micro-holdings
  const deadDustHoldings = holdings.filter(
    (h) =>
      h.balance > 0 &&
      h.valueUsd < HEALTH_THRESHOLDS.DUST_MAX_VALUE_USD &&
      h.liquidityUsd < HEALTH_THRESHOLDS.DEAD_DUST_LIQUIDITY_USD,
  )
  const salvageableDustHoldings = holdings.filter(
    (h) =>
      h.balance > 0 &&
      h.valueUsd < HEALTH_THRESHOLDS.DUST_MAX_VALUE_USD &&
      h.liquidityUsd >= HEALTH_THRESHOLDS.DEAD_DUST_LIQUIDITY_USD,
  )

  const clampedScore = Math.max(0, Math.min(100, score))

  return {
    score: clampedScore,
    flags,
    thinLiquidityHoldings,
    concentratedHoldings,
    deadDustHoldings,
    salvageableDustHoldings,
    overlappingTrendingMints: overlappingTrending.map((p) => p.baseTokenMint).filter((m): m is string => m !== null),
  }
}
