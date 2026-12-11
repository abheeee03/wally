import { classifyTrenchMover } from '@/features/caretaker/insights-engine'
import type { HealthEvaluation, RentScanResult, WallyMood } from '@/features/caretaker/types'
import type { WallyAnimationName } from '@/features/caretaker/wally-animation'
import type { CryptoNewsItem, MarketPulseResponse, WalletSummaryResponse } from '@/services/proxy-client'

export type BriefMode = 'roast' | 'brief'

export type BriefNumericSpec =
  | { kind: 'compactUsd'; value: number; signed?: boolean }
  | { kind: 'percent'; value: number; decimals?: number; signed?: boolean }
  | { kind: 'sol'; value: number; decimals?: number }
  | { kind: 'integer'; value: number; suffix?: string }

export interface WallyBriefStat {
  label: string
  value: string
  tone?: 'danger' | 'warning' | 'success' | 'neutral'
  numeric?: BriefNumericSpec
}

export interface WallyBriefReadout {
  id: string
  mode: BriefMode
  badge: string
  sourceTag: string
  heroHeadline: string
  heroSubtext: string
  wallyMood: WallyMood
  wallyAnimation: WallyAnimationName
  inspectMint?: string | null
  articleUrl?: string | null
  stats: WallyBriefStat[]
}

export interface BriefSignalSummary {
  hasFreshInsightOrRisk: boolean
  hasRisk: boolean
  buttonLabel: string
  buttonSublabel: string
}

function formatCompactMoney(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `$${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `$${(abs / 1_000).toFixed(1)}K`
  return `$${abs.toFixed(0)}`
}

function formatPct(value: number): string {
  const prefix = value >= 0 ? '+' : ''
  return `${prefix}${value.toFixed(1)}%`
}

export function getBriefSignalSummary(options: {
  evaluation: HealthEvaluation
  marketPulse: MarketPulseResponse | null
  articles: CryptoNewsItem[]
}): BriefSignalSummary {
  const { evaluation, marketPulse, articles } = options
  const thinCount = evaluation.thinLiquidityHoldings.length
  const hasRisk =
    thinCount > 0 ||
    evaluation.concentratedHoldings.length > 0 ||
    evaluation.flags.some((f) => f.code === 'HEAVY_DRAWDOWN')
  const hasInsights = (marketPulse?.trendingPools?.length ?? 0) > 0 || articles.length > 0

  if (thinCount > 0) {
    const riskiest = [...evaluation.thinLiquidityHoldings].sort((a, b) => a.liquidityUsd - b.liquidityUsd)[0]!
    return {
      hasFreshInsightOrRisk: true,
      hasRisk: true,
      buttonLabel: 'Roast Me',
      buttonSublabel: `${riskiest.symbol} thin pool`,
    }
  }

  if (hasRisk) {
    return {
      hasFreshInsightOrRisk: true,
      hasRisk: true,
      buttonLabel: 'Roast Me',
      buttonSublabel: 'Bag risk check',
    }
  }

  return {
    hasFreshInsightOrRisk: hasInsights || evaluation.flags.length > 0,
    hasRisk: false,
    buttonLabel: 'Brief Me',
    buttonSublabel: 'CoinGecko /insights',
  }
}

export function buildWallyBriefReadouts(options: {
  walletSummary: WalletSummaryResponse | null
  evaluation: HealthEvaluation
  marketPulse: MarketPulseResponse | null
  articles: CryptoNewsItem[]
  rentScan: RentScanResult | null
}): WallyBriefReadout[] {
  const { walletSummary, evaluation, marketPulse, articles, rentScan } = options
  const readouts: WallyBriefReadout[] = []
  const fg = marketPulse?.fearAndGreed ?? null
  const totalUsd = walletSummary?.totalValueUsd ?? 0

  // 1. Riskiest thin-pool bag roast (highest urgency)
  if (evaluation.thinLiquidityHoldings.length > 0) {
    const riskiest = [...evaluation.thinLiquidityHoldings].sort((a, b) => a.liquidityUsd - b.liquidityUsd)[0]!
    const liqText = formatCompactMoney(riskiest.liquidityUsd)
    const bagText = formatCompactMoney(riskiest.valueUsd)
    const isCritical = riskiest.liquidityUsd < 20_000

    readouts.push({
      id: `thin-${riskiest.mint}`,
      mode: 'roast',
      badge: isCritical ? 'Thin-Pool Roast' : 'Liquidity Warning',
      sourceTag: 'Riskiest Bag Callout',
      heroHeadline: isCritical
        ? `Bro, ${riskiest.symbol} pool is ${liqText} thin`
        : `Side-eyeing your ${riskiest.symbol} bag rn`,
      heroSubtext: `Holding ${bagText} on a ${liqText} reserve pool (${formatPct(riskiest.priceChange24h)} 24h) — one whale exit nukes your slippage. Tap audit before you get stuck.`,
      wallyMood: 'worried',
      wallyAnimation: isCritical ? 'Mixamo_Hook_Punch' : 'Mixamo_Nervously_Look_Around',
      inspectMint: riskiest.mint,
      stats: [
        {
          label: 'Pool Depth',
          value: liqText,
          tone: 'danger',
          numeric: { kind: 'compactUsd', value: riskiest.liquidityUsd },
        },
        {
          label: 'Your Bag',
          value: bagText,
          tone: 'warning',
          numeric: { kind: 'compactUsd', value: riskiest.valueUsd },
        },
        {
          label: '24h Move',
          value: formatPct(riskiest.priceChange24h),
          tone: riskiest.priceChange24h >= 0 ? 'success' : 'danger',
          numeric: { kind: 'percent', value: riskiest.priceChange24h, decimals: 1, signed: true },
        },
      ],
    })
  }

  // 2. Concentration roast if a single non-SOL/stable bag dominates
  if (evaluation.concentratedHoldings.length > 0 && totalUsd > 0) {
    const top = evaluation.concentratedHoldings[0]!
    const pct = Math.round((top.valueUsd / totalUsd) * 100)
    readouts.push({
      id: `conc-${top.mint}`,
      mode: 'roast',
      badge: 'Concentration Roast',
      sourceTag: 'Portfolio Balance',
      heroHeadline: `${pct}% in ${top.symbol}? Bold move bestie`,
      heroSubtext: `${formatCompactMoney(top.valueUsd)} riding on one ticker while F&G is ${fg ? fg.value : 'live'}. One nasty wick and we are both sweating circuits.`,
      wallyMood: 'worried',
      wallyAnimation: 'Mixamo_Nervously_Look_Around',
      inspectMint: top.mint,
      stats: [
        { label: 'Weight', value: `${pct}%`, tone: 'warning', numeric: { kind: 'percent', value: pct, decimals: 0 } },
        {
          label: 'Health',
          value: `${evaluation.score}/100`,
          tone: evaluation.score >= 60 ? 'success' : 'danger',
          numeric: { kind: 'integer', value: evaluation.score, suffix: '/100' },
        },
        {
          label: 'F&G',
          value: fg ? `${fg.value}` : '—',
          tone: 'neutral',
          ...(fg ? { numeric: { kind: 'integer' as const, value: fg.value } } : {}),
        },
      ],
    })
  }

  // 3. CoinGecko /insights trending Solana mover readout
  const pools = marketPulse?.trendingPools ?? []
  if (pools.length > 0) {
    const safePool =
      pools.find((p) => p.liquidityUsd >= 50_000) ?? [...pools].sort((a, b) => b.volume24hUsd - a.volume24hUsd)[0]!
    const verdict = classifyTrenchMover(safePool)
    const symbol = safePool.baseTokenSymbol ?? safePool.name.split('/')[0]?.trim() ?? 'SOL'
    const isFear = fg ? fg.value <= 25 : false

    readouts.push({
      id: `pulse-${safePool.poolAddress}`,
      mode: 'brief',
      badge: 'CoinGecko /insights',
      sourceTag: 'Solana Trench Radar',
      heroHeadline: isFear
        ? `Charts spooked (F&G ${fg?.value}), ${symbol} still moving`
        : `${symbol} running ${formatPct(safePool.priceChange24h)} on ${formatCompactMoney(safePool.liquidityUsd)} depth`,
      heroSubtext: `CoinGecko /insights radar clocked ${safePool.name} doing ${formatCompactMoney(safePool.volume24hUsd)} 24h vol (${verdict.badge}). ${verdict.tier === 'risky' ? 'Trap alert — skip thin size.' : 'Clean reserve depth if you are watching entries.'}`,
      wallyMood: isFear ? 'alert' : 'happy',
      wallyAnimation: isFear ? 'Mixamo_Nervously_Look_Around' : 'Mixamo_Excited',
      inspectMint: safePool.baseTokenMint,
      stats: [
        {
          label: '24h Vol',
          value: formatCompactMoney(safePool.volume24hUsd),
          tone: 'neutral',
          numeric: { kind: 'compactUsd', value: safePool.volume24hUsd },
        },
        {
          label: 'Depth',
          value: formatCompactMoney(safePool.liquidityUsd),
          tone: verdict.tier === 'safe' ? 'success' : 'warning',
          numeric: { kind: 'compactUsd', value: safePool.liquidityUsd },
        },
        { label: 'Verdict', value: verdict.badge, tone: verdict.tier === 'safe' ? 'success' : 'danger' },
      ],
    })
  }

  // 4. CoinGecko News /insights headline readout
  if (articles.length > 0) {
    const topArticle = articles[0]!
    readouts.push({
      id: `news-${topArticle.url}`,
      mode: 'brief',
      badge: 'CoinGecko /insights',
      sourceTag: topArticle.sourceName,
      heroHeadline: 'Fresh alpha off CoinGecko wire',
      heroSubtext: `"${topArticle.title}" — ${fg ? `Market F&G sits at ${fg.value}/100 rn.` : 'Live on your /insights feed.'} Stay sharp, don't FOMO blind.`,
      wallyMood: 'happy',
      wallyAnimation: 'Mixamo_Acknowledging',
      articleUrl: topArticle.url,
      stats: [
        { label: 'Source', value: topArticle.sourceName.slice(0, 14), tone: 'neutral' },
        {
          label: 'F&G',
          value: fg ? `${fg.value}/100` : '—',
          tone: fg && fg.value <= 25 ? 'danger' : 'neutral',
          ...(fg ? { numeric: { kind: 'integer' as const, value: fg.value, suffix: '/100' } } : {}),
        },
        {
          label: 'Health',
          value: `${evaluation.score}/100`,
          tone: evaluation.score >= 60 ? 'success' : 'warning',
          numeric: { kind: 'integer', value: evaluation.score, suffix: '/100' },
        },
      ],
    })
  }

  // 5. Trapped rent callout if available
  const emptyCount = rentScan?.emptyAccountCount ?? 0
  if (emptyCount > 0) {
    readouts.push({
      id: 'rent-leak',
      mode: 'roast',
      badge: 'Rent Leak',
      sourceTag: 'Solana Rent Scan',
      heroHeadline: `Left ${rentScan!.reclaimableSol.toFixed(3)} SOL on the floor`,
      heroSubtext: `${emptyCount} dead token accounts holding your SOL hostage for zero reason. Hit Reclaim and let me vacuum it back.`,
      wallyMood: 'alert',
      wallyAnimation: 'Wally_Hello',
      stats: [
        {
          label: 'Trapped',
          value: `${rentScan!.reclaimableSol.toFixed(3)} SOL`,
          tone: 'warning',
          numeric: { kind: 'sol', value: rentScan!.reclaimableSol, decimals: 3 },
        },
        { label: 'Accounts', value: `${emptyCount}`, tone: 'neutral', numeric: { kind: 'integer', value: emptyCount } },
        {
          label: 'Health',
          value: `${evaluation.score}/100`,
          tone: evaluation.score >= 60 ? 'success' : 'warning',
          numeric: { kind: 'integer', value: evaluation.score, suffix: '/100' },
        },
      ],
    })
  }

  // Fallback healthy readout
  if (readouts.length === 0) {
    readouts.push({
      id: 'healthy-vibing',
      mode: 'brief',
      badge: 'CoinGecko /insights',
      sourceTag: 'Caretaker Brief',
      heroHeadline: `Bags looking crispy (${evaluation.score}/100)`,
      heroSubtext: `Zero thin-pool traps detected and CoinGecko pulse is ${fg ? `at ${fg.value}/100 (${fg.label.replace('_', ' ')})` : 'steady'}. Keep those diamond circuits calm.`,
      wallyMood: 'happy',
      wallyAnimation: 'Mixamo_Happy_Idle',
      stats: [
        {
          label: 'Health',
          value: `${evaluation.score}/100`,
          tone: 'success',
          numeric: { kind: 'integer', value: evaluation.score, suffix: '/100' },
        },
        {
          label: 'F&G',
          value: fg ? `${fg.value}` : '—',
          tone: 'neutral',
          ...(fg ? { numeric: { kind: 'integer' as const, value: fg.value } } : {}),
        },
        { label: 'Traps', value: '0', tone: 'success', numeric: { kind: 'integer', value: 0 } },
      ],
    })
  }

  return readouts
}

export function pickWallyBriefReadout(
  options: Parameters<typeof buildWallyBriefReadouts>[0] & { index?: number },
): WallyBriefReadout {
  const list = buildWallyBriefReadouts(options)
  const idx = Math.abs(options.index ?? 0) % list.length
  return list[idx]!
}
