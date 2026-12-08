import { HEALTH_THRESHOLDS } from '@/constants/thresholds'
import type {
  CaretakerInput,
  CaretakerMoodResult,
  DialogueChipKind,
  HealthEvaluation,
  RentScanResult,
} from '@/features/caretaker/types'
import type { MarketPulseResponse, WalletSummaryResponse } from '@/services/proxy-client'

function formatUsdCompact(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${value.toFixed(0)}`
}

export function resolveCaretakerMood(input: CaretakerInput, evaluation: HealthEvaluation): CaretakerMoodResult {
  const { walletSummary, rentScan, displayName, isCelebrating } = input
  const name = displayName?.trim() || 'anon'
  const totalUsd = walletSummary?.totalValueUsd ?? 0
  const emptyCount = rentScan?.emptyAccountCount ?? 0
  const reclaimableSol = rentScan?.reclaimableSol ?? 0

  const hasThinLiquidity = evaluation.flags.some((f) => f.code === 'THIN_LIQUIDITY')
  const hasHighConcentration = evaluation.flags.some((f) => f.code === 'HIGH_CONCENTRATION')
  const hasRentClaimable = evaluation.flags.some((f) => f.code === 'RENT_CLAIMABLE')
  const hasVolatility = evaluation.flags.some((f) => f.code === 'MARKET_VOLATILITY')

  // 1. Celebrating (15s after confirmed onchain action)
  if (isCelebrating) {
    return {
      mood: 'celebrating',
      headline: 'Nice sweep!',
      message: 'Transaction confirmed onchain. Your wallet looks cleaner already.',
      ctaLabel: null,
      ctaAction: null,
      primaryRiskMint: null,
    }
  }

  // 2. Worried (Score < 60 OR THIN_LIQUIDITY OR HIGH_CONCENTRATION)
  if (evaluation.score < HEALTH_THRESHOLDS.WORRIED_SCORE_THRESHOLD || hasThinLiquidity || hasHighConcentration) {
    const thinToken = evaluation.thinLiquidityHoldings[0]
    if (thinToken) {
      return {
        mood: 'worried',
        headline: 'Thin liquidity detected',
        message: `Heads up—${thinToken.symbol} sits in a thin ${formatUsdCompact(thinToken.liquidityUsd)} pool. Tap below to inspect top holders.`,
        ctaLabel: `Inspect ${thinToken.symbol}`,
        ctaAction: 'inspect_risk',
        primaryRiskMint: thinToken.mint,
      }
    }

    const concentrated = evaluation.concentratedHoldings[0]
    if (concentrated && totalUsd > 0) {
      const pct = Math.round((concentrated.valueUsd / totalUsd) * 100)
      return {
        mood: 'worried',
        headline: 'High concentration',
        message: `${concentrated.symbol} is ${pct}% of your wallet. Tap below to audit token risk.`,
        ctaLabel: `Inspect ${concentrated.symbol}`,
        ctaAction: 'inspect_risk',
        primaryRiskMint: concentrated.mint,
      }
    }

    return {
      mood: 'worried',
      headline: 'Portfolio risk elevated',
      message: `Health score dipped to ${evaluation.score}/100. Review your holdings and drawdown.`,
      ctaLabel: null,
      ctaAction: null,
      primaryRiskMint: null,
    }
  }

  // 3. Alert (RENT_CLAIMABLE OR MARKET_VOLATILITY)
  if (hasRentClaimable || hasVolatility) {
    if (hasRentClaimable) {
      return {
        mood: 'alert',
        headline: 'Reclaimable SOL found',
        message: `Found ${emptyCount} empty account${emptyCount === 1 ? '' : 's'} locking ${reclaimableSol.toFixed(4)} SOL. One tap and I'll sweep it back.`,
        ctaLabel: `Reclaim ${reclaimableSol.toFixed(4)} SOL`,
        ctaAction: 'reclaim',
        primaryRiskMint: null,
      }
    }

    const volFlag = evaluation.flags.find((f) => f.code === 'MARKET_VOLATILITY')
    return {
      mood: 'alert',
      headline: 'Market pulse alert',
      message: volFlag?.detail ?? 'Solana volatility is elevated right now. Keep an eye on your positions.',
      ctaLabel: null,
      ctaAction: null,
      primaryRiskMint: null,
    }
  }

  // 4. Sleeping (empty/quiet wallet: totalValueUsd < $1 and 0 empty accounts and no flags)
  if (totalUsd < HEALTH_THRESHOLDS.SLEEPING_MAX_PORTFOLIO_USD && emptyCount === 0 && evaluation.flags.length === 0) {
    return {
      mood: 'sleeping',
      headline: 'All quiet on Solana',
      message:
        'Connect an active bag or preview a trench wallet to wake me up. You can also send a daily onchain check-in.',
      ctaLabel: 'Daily Check-In',
      ctaAction: 'check_in',
      primaryRiskMint: null,
    }
  }

  // 5. Happy (Default healthy state)
  return {
    mood: 'happy',
    headline: 'Wallet looking clean',
    message: `Looking clean, ${name}! Portfolio is healthy at $${totalUsd.toFixed(2)} with zero trapped rent.`,
    ctaLabel: 'Daily Check-In',
    ctaAction: 'check_in',
    primaryRiskMint: null,
  }
}

export function buildDialogueChipReply(
  chip: DialogueChipKind,
  walletSummary: WalletSummaryResponse | null,
  rentScan: RentScanResult | null,
  marketPulse: MarketPulseResponse | null,
  evaluation: HealthEvaluation,
): { headline: string; message: string } {
  if (chip === 'check_health') {
    const topFlag = evaluation.flags[0]
    if (!topFlag) {
      return {
        headline: `Health Score: ${evaluation.score}/100`,
        message: `No risk flags triggered across ${walletSummary?.totalHoldings ?? 0} holdings. Distribution and liquidity look solid.`,
      }
    }
    return {
      headline: `Health Score: ${evaluation.score}/100`,
      message: `Top signal (${topFlag.label}): ${topFlag.detail}`,
    }
  }

  if (chip === 'scan_rent') {
    const count = rentScan?.emptyAccountCount ?? 0
    const sol = rentScan?.reclaimableSol ?? 0
    if (count === 0) {
      return {
        headline: 'Rent Scan Complete',
        message: 'Wallet spotless! 0 empty SPL or Token-2022 accounts locking SOL rent.',
      }
    }
    return {
      headline: `${count} Empty Account${count === 1 ? '' : 's'} Found`,
      message: `You have ${sol.toFixed(4)} SOL trapped in ${count} zero-balance token account${count === 1 ? '' : 's'}. Head to Reclaim to sweep it.`,
    }
  }

  // market_pulse
  const fng = marketPulse?.fearAndGreed
  const topPool = [...(marketPulse?.trendingPools ?? [])].sort((a, b) => b.volume24hUsd - a.volume24hUsd)[0]
  const fngText = fng ? `Fear & Greed: ${fng.value}/100 (${fng.label.replace('_', ' ')})` : 'Fear & Greed unavailable'
  const poolText = topPool
    ? `Top Solana pool: ${topPool.name} (${formatUsdCompact(topPool.volume24hUsd)} 24h vol, ${topPool.priceChange24h >= 0 ? '+' : ''}${topPool.priceChange24h.toFixed(1)}%)`
    : 'No trending pools loaded yet'

  return {
    headline: 'CoinGecko Market Pulse',
    message: `${fngText}. ${poolText}.`,
  }
}
