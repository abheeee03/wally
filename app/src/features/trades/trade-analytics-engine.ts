import { EXEMPT_SOL_MINTS, EXEMPT_STABLE_MINTS, EXEMPT_STABLE_SYMBOLS } from '@/constants/thresholds'
import type { WallyMood } from '@/features/caretaker/types'
import type { WallyAnimationName } from '@/features/caretaker/wally-animation'
import type {
  NormalizedWalletTrade,
  TokenPnlItem,
  TradeTokenLeg,
  WalletHolding,
  WalletSummaryResponse,
} from '@/services/proxy-client'

export type TradeSfx = 'tap' | 'chirp' | 'celebrate' | 'alert'

export type TradeVerdict =
  | 'sniper_entry'
  | 'underwater'
  | 'thin_ape'
  | 'steady_entry'
  | 'dodged_rug'
  | 'paper_hands'
  | 'clean_take'

export type PositionTag = 'Sniper' | 'Protect Gains' | 'Thin Trap' | 'Heavy Bag' | 'Steady'

export type TraderArchetype =
  | 'Cold-Blooded Sniper'
  | 'Trench Sprinter'
  | 'Diamond-Hand Believer'
  | 'Tilt Chaser'
  | 'Steady Allocator'
  | 'Fresh Explorer'

export interface WallyReactionProfile {
  mood: WallyMood
  animationPreset: WallyAnimationName
  sfx: TradeSfx
  headline: string
  roastLine: string
  angles: [string, string, string]
}

export interface TradeOutcomeEvaluation extends WallyReactionProfile {
  verdict: TradeVerdict
  label: string
  primaryLeg: TradeTokenLeg
  sinceTradePct: number | null
}

export interface ActivePositionEvaluation extends WallyReactionProfile {
  tag: PositionTag
  unrealizedUsd: number
  realizedUsd: number
  unrealizedPct: number
}

export interface TiltCluster {
  startIso: string
  endIso: string
  count: number
  totalVolumeUsd: number
}

export interface TiltClusterReport {
  clusterTradeIds: Set<string>
  clusters: TiltCluster[]
}

export interface DexBreakdownItem {
  dex: string
  count: number
  volumeUsd: number
  sharePct: number
}

export interface TradeDnaReport extends WallyReactionProfile {
  totalSwaps: number
  buyCount: number
  sellCount: number
  buyVolumeUsd: number
  sellVolumeUsd: number
  avgTradeUsd: number
  winRatePct: number
  dexBreakdown: DexBreakdownItem[]
  bestPlay: { trade: NormalizedWalletTrade; outcome: TradeOutcomeEvaluation } | null
  worstPlay: { trade: NormalizedWalletTrade; outcome: TradeOutcomeEvaluation } | null
  tiltClusters: TiltClusterReport
  archetype: TraderArchetype
}

function isBaseQuoteLeg(leg: TradeTokenLeg): boolean {
  if (EXEMPT_SOL_MINTS.has(leg.mint)) return true
  if (EXEMPT_STABLE_MINTS.has(leg.mint)) return true
  if (EXEMPT_STABLE_SYMBOLS.has(leg.symbol.toUpperCase())) return true
  return false
}

function pickPrimaryTradeLeg(trade: NormalizedWalletTrade): TradeTokenLeg {
  const fromIsBase = isBaseQuoteLeg(trade.fromToken)
  const toIsBase = isBaseQuoteLeg(trade.toToken)
  if (fromIsBase && !toIsBase) return trade.toToken
  if (toIsBase && !fromIsBase) return trade.fromToken
  return trade.kind === 'buy' ? trade.toToken : trade.fromToken
}

function fmtCompactUsd(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A'
  const abs = Math.abs(val)
  if (abs >= 1_000_000) return `$${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (abs >= 1_000) return `$${Math.round(val / 1_000)}K`
  return `$${Math.round(val)}`
}

function fmtSignedPct(val: number): string {
  const rounded = Math.round(val)
  return `${rounded >= 0 ? '+' : ''}${rounded}%`
}

export function evaluateTradeOutcome(trade: NormalizedWalletTrade): TradeOutcomeEvaluation {
  const primaryLeg = pickPrimaryTradeLeg(trade)
  const exec = primaryLeg.executionPriceUsd
  const spot = primaryLeg.currentPriceUsd
  const sinceTradePct =
    exec !== null && exec > 0 && spot !== null && spot > 0 ? ((spot - exec) / exec) * 100 : null

  const sym = primaryLeg.symbol || 'TOKEN'
  const reserve = primaryLeg.reserveUsd
  const isThin = reserve !== null && reserve < 50_000
  const reserveText = reserve !== null ? fmtCompactUsd(reserve) : 'unindexed'

  if (trade.kind === 'buy') {
    if (sinceTradePct !== null && sinceTradePct >= 20) {
      const pctText = fmtSignedPct(sinceTradePct)
      return {
        verdict: 'sniper_entry',
        label: 'Sniper Entry',
        primaryLeg,
        sinceTradePct,
        mood: 'celebrating',
        animationPreset: 'Mixamo_Twist_Dance',
        sfx: 'celebrate',
        headline: `${sym} entry is up ${pctText}`,
        roastLine: `Clean sniper fill on ${trade.dex} — you caught ${sym} before the crowd.`,
        angles: [
          `Outcome: ${sym} is ${pctText} since your ${fmtCompactUsd(trade.volumeUsd)} entry on ${trade.dex}.`,
          `Liquidity: Pool reserve sits at ${reserveText}${isThin ? ' (thin — watch slippage on exit)' : ' (healthy depth)'}.`,
          `Discipline: Don't round-trip a ${pctText} winner — consider scaling out into strength.`,
        ],
      }
    }

    if (sinceTradePct !== null && sinceTradePct <= -20) {
      const pctText = fmtSignedPct(sinceTradePct)
      return {
        verdict: 'underwater',
        label: 'Underwater',
        primaryLeg,
        sinceTradePct,
        mood: 'worried',
        animationPreset: 'Mixamo_Sad_Idle',
        sfx: 'alert',
        headline: `${sym} dipped ${pctText} post-buy`,
        roastLine: `Rough timing on ${trade.dex} — ${sym} is ${pctText} below your fill.`,
        angles: [
          `Outcome: ${sym} is ${pctText} since your ${fmtCompactUsd(trade.volumeUsd)} buy.`,
          `Liquidity: Pool depth is ${reserveText}. ${isThin ? 'Thin liquidity amplifies every sell wick.' : 'Depth is holding.'}`,
          `Discipline: Avoid revenge-averaging down unless the thesis is intact.`,
        ],
      }
    }

    if (isThin) {
      return {
        verdict: 'thin_ape',
        label: 'Thin Pool Entry',
        primaryLeg,
        sinceTradePct,
        mood: 'alert',
        animationPreset: 'Mixamo_Nervously_Look_Around',
        sfx: 'alert',
        headline: `Thin ${sym} pool (${reserveText})`,
        roastLine: `Bold ape on ${trade.dex} — ${sym} only has ${reserveText} pool depth.`,
        angles: [
          `Outcome: ${sinceTradePct !== null ? `${sym} is ${fmtSignedPct(sinceTradePct)} since entry.` : `Entered ${fmtCompactUsd(trade.volumeUsd)} on ${trade.dex}.`}`,
          `Liquidity: Reserve is only ${reserveText} (<$50K). One whale can move this hard.`,
          `Discipline: Audit mint/freeze authority and keep size capped on thin pools.`,
        ],
      }
    }

    return {
      verdict: 'steady_entry',
      label: 'Steady Entry',
      primaryLeg,
      sinceTradePct,
      mood: 'happy',
      animationPreset: 'Mixamo_Acknowledging',
      sfx: 'tap',
      headline: `Steady ${sym} fill on ${trade.dex}`,
      roastLine: `Calm ${fmtCompactUsd(trade.volumeUsd)} entry — no chaos detected.`,
      angles: [
        `Outcome: ${sinceTradePct !== null ? `${sym} is ${fmtSignedPct(sinceTradePct)} vs entry.` : `${fmtCompactUsd(trade.volumeUsd)} swapped on ${trade.dex}.`}`,
        `Liquidity: Pool reserve is ${reserveText}.`,
        `Discipline: Clean execution without chasing extreme wicks.`,
      ],
    }
  }

  // SELL
  if (sinceTradePct !== null && sinceTradePct <= -25) {
    const pctText = fmtSignedPct(sinceTradePct)
    return {
      verdict: 'dodged_rug',
      label: 'Clean Exit',
      primaryLeg,
      sinceTradePct,
      mood: 'celebrating',
      animationPreset: 'Mixamo_Happy_Idle',
      sfx: 'celebrate',
      headline: `Dodged ${pctText} on ${sym}!`,
      roastLine: `Elite exit on ${trade.dex} — ${sym} dumped ${pctText} right after you sold.`,
      angles: [
        `Outcome: ${sym} dropped ${pctText} after your ${fmtCompactUsd(trade.volumeUsd)} sell.`,
        `Liquidity: Current pool reserve is ${reserveText}.`,
        `Discipline: Taking profits before the rug is how you survive Solana trenches.`,
      ],
    }
  }

  if (sinceTradePct !== null && sinceTradePct >= 35) {
    const pctText = fmtSignedPct(sinceTradePct)
    return {
      verdict: 'paper_hands',
      label: 'Paper Hands',
      primaryLeg,
      sinceTradePct,
      mood: 'worried',
      animationPreset: 'Mixamo_Hook_Punch',
      sfx: 'chirp',
      headline: `Sold ${sym} too early (${pctText})`,
      roastLine: `Ouch — ${sym} ran ${pctText} after you dumped on ${trade.dex}.`,
      angles: [
        `Outcome: ${sym} is up ${pctText} since your ${fmtCompactUsd(trade.volumeUsd)} exit.`,
        `Liquidity: Pool reserve sits at ${reserveText}.`,
        `Discipline: Profit is profit, but leaving a runner next time saves FOMO.`,
      ],
    }
  }

  return {
    verdict: 'clean_take',
    label: 'Clean Take',
    primaryLeg,
    sinceTradePct,
    mood: 'happy',
    animationPreset: 'Mixamo_Acknowledging',
    sfx: 'tap',
    headline: `Clean ${sym} exit on ${trade.dex}`,
    roastLine: `Rotated ${fmtCompactUsd(trade.volumeUsd)} out of ${sym} cleanly.`,
    angles: [
      `Outcome: ${sinceTradePct !== null ? `${sym} moved ${fmtSignedPct(sinceTradePct)} after your sell.` : `Exited ${fmtCompactUsd(trade.volumeUsd)} on ${trade.dex}.`}`,
      `Liquidity: Pool reserve is ${reserveText}.`,
      `Discipline: Disciplined rotation keeps dry powder ready.`,
    ],
  }
}

export function evaluateActivePosition(
  holding: WalletHolding,
  tokenPnl?: TokenPnlItem | null,
): ActivePositionEvaluation {
  const realizedUsd = tokenPnl?.realizedPnlUsd ?? holding.realizedPnlUsd ?? 0
  const unrealizedUsd = tokenPnl?.unrealizedPnlUsd ?? holding.unrealizedPnlUsd ?? 0

  let unrealizedPct = holding.priceChange24h
  if (tokenPnl && tokenPnl.totalBuyUsd > 0) {
    const remainingBasis = Math.max(1, tokenPnl.totalBuyUsd - tokenPnl.totalSellUsd)
    unrealizedPct = (unrealizedUsd / remainingBasis) * 100
  } else if (holding.valueUsd > 0 && unrealizedUsd !== 0) {
    const basis = holding.valueUsd - unrealizedUsd
    if (basis > 0) {
      unrealizedPct = (unrealizedUsd / basis) * 100
    }
  }

  const isThin = holding.liquidityUsd < 50_000
  const liqText = fmtCompactUsd(holding.liquidityUsd)

  if (unrealizedPct >= 25) {
    return {
      tag: 'Sniper',
      unrealizedUsd,
      realizedUsd,
      unrealizedPct,
      mood: 'celebrating',
      animationPreset: 'Mixamo_Twist_Dance',
      sfx: 'celebrate',
      headline: `${holding.symbol} is cooking (${fmtSignedPct(unrealizedPct)})`,
      roastLine: `Up ${fmtSignedPct(unrealizedPct)} on ${holding.symbol} — real sniper positioning.`,
      angles: [
        `Outcome: ${holding.symbol} sits at ${fmtSignedPct(unrealizedPct)} unrealized (${fmtCompactUsd(holding.valueUsd)} value).`,
        `Liquidity: Pool depth is ${liqText}${isThin ? ' — thin exit, scale carefully' : ' — solid exit depth'}.`,
        `Discipline: Lock partial gains so green doesn't turn red.`,
      ],
    }
  }

  if (unrealizedPct >= 15 && isThin) {
    return {
      tag: 'Protect Gains',
      unrealizedUsd,
      realizedUsd,
      unrealizedPct,
      mood: 'alert',
      animationPreset: 'Mixamo_Nervously_Look_Around',
      sfx: 'alert',
      headline: `Protect ${holding.symbol} gains`,
      roastLine: `You're up ${fmtSignedPct(unrealizedPct)} on ${holding.symbol}, but pool depth is only ${liqText}.`,
      angles: [
        `Outcome: ${holding.symbol} is ${fmtSignedPct(unrealizedPct)} in profit.`,
        `Liquidity: Only ${liqText} reserve (<$50K) — slippage will bite on market sells.`,
        `Discipline: Trim into green candles before liquidity dries up.`,
      ],
    }
  }

  if (isThin && unrealizedPct < 0) {
    return {
      tag: 'Thin Trap',
      unrealizedUsd,
      realizedUsd,
      unrealizedPct,
      mood: 'worried',
      animationPreset: 'Mixamo_Hook_Punch',
      sfx: 'alert',
      headline: `${holding.symbol} thin pool trap`,
      roastLine: `Down ${fmtSignedPct(unrealizedPct)} in a ${liqText} pool — classic liquidity trap.`,
      angles: [
        `Outcome: ${holding.symbol} is ${fmtSignedPct(unrealizedPct)} (${fmtCompactUsd(holding.valueUsd)} left).`,
        `Liquidity: Pool reserve is ${liqText} (<$50K).`,
        `Discipline: Audit top holders before deciding whether to cut or wait.`,
      ],
    }
  }

  if (unrealizedPct <= -25) {
    return {
      tag: 'Heavy Bag',
      unrealizedUsd,
      realizedUsd,
      unrealizedPct,
      mood: 'worried',
      animationPreset: 'Mixamo_Sad_Idle',
      sfx: 'alert',
      headline: `${holding.symbol} heavy bag (${fmtSignedPct(unrealizedPct)})`,
      roastLine: `${holding.symbol} is weighing down the bag at ${fmtSignedPct(unrealizedPct)}.`,
      angles: [
        `Outcome: Unrealized ${fmtSignedPct(unrealizedPct)} on ${holding.symbol}.`,
        `Liquidity: Pool reserve sits at ${liqText}.`,
        `Discipline: Don't marry bags out of ego — check if capital works harder elsewhere.`,
      ],
    }
  }

  return {
    tag: 'Steady',
    unrealizedUsd,
    realizedUsd,
    unrealizedPct,
    mood: 'happy',
    animationPreset: 'Mixamo_Happy_Idle',
    sfx: 'tap',
    headline: `${holding.symbol} holding steady`,
    roastLine: `${holding.symbol} is cruising with ${liqText} pool depth.`,
    angles: [
      `Outcome: ${holding.symbol} is ${fmtSignedPct(unrealizedPct)} (${fmtCompactUsd(holding.valueUsd)} held).`,
      `Liquidity: Pool depth is ${liqText}.`,
      `Discipline: Steady sizing keeps portfolio volatility in check.`,
    ],
  }
}

export function detectTiltClusters(trades: NormalizedWalletTrade[]): TiltClusterReport {
  const WINDOW_MS = 15 * 60 * 1000
  const parsed = trades
    .map((t) => ({ trade: t, ms: Date.parse(t.timestamp) }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => a.ms - b.ms)

  const clusterTradeIds = new Set<string>()
  const clusters: TiltCluster[] = []

  let left = 0
  let activeClusterStart = -1
  let activeClusterEnd = -1

  for (let right = 0; right < parsed.length; right += 1) {
    while (parsed[right]!.ms - parsed[left]!.ms > WINDOW_MS) {
      left += 1
    }
    const windowCount = right - left + 1
    if (windowCount >= 3) {
      for (let k = left; k <= right; k += 1) {
        clusterTradeIds.add(parsed[k]!.trade.id)
      }
      if (activeClusterStart === -1 || left > activeClusterEnd) {
        if (activeClusterStart !== -1) {
          const slice = parsed.slice(activeClusterStart, activeClusterEnd + 1)
          clusters.push({
            startIso: slice[0]!.trade.timestamp,
            endIso: slice[slice.length - 1]!.trade.timestamp,
            count: slice.length,
            totalVolumeUsd: slice.reduce((sum, item) => sum + item.trade.volumeUsd, 0),
          })
        }
        activeClusterStart = left
        activeClusterEnd = right
      } else {
        activeClusterEnd = right
      }
    }
  }

  if (activeClusterStart !== -1) {
    const slice = parsed.slice(activeClusterStart, activeClusterEnd + 1)
    clusters.push({
      startIso: slice[0]!.trade.timestamp,
      endIso: slice[slice.length - 1]!.trade.timestamp,
      count: slice.length,
      totalVolumeUsd: slice.reduce((sum, item) => sum + item.trade.volumeUsd, 0),
    })
  }

  return { clusterTradeIds, clusters }
}

function computePlayScore(trade: NormalizedWalletTrade, outcome: TradeOutcomeEvaluation): number {
  const pct = outcome.sinceTradePct ?? 0
  return trade.kind === 'sell' ? -pct : pct
}

export function buildTradeDnaReport(
  trades: NormalizedWalletTrade[],
  walletSummary: WalletSummaryResponse | null,
): TradeDnaReport {
  const totalSwaps = trades.length
  let buyCount = 0
  let sellCount = 0
  let buyVolumeUsd = 0
  let sellVolumeUsd = 0

  const dexMap = new Map<string, { count: number; volumeUsd: number }>()
  const evaluated = trades.map((trade) => ({
    trade,
    outcome: evaluateTradeOutcome(trade),
  }))

  for (const { trade } of evaluated) {
    if (trade.kind === 'buy') {
      buyCount += 1
      buyVolumeUsd += trade.volumeUsd
    } else {
      sellCount += 1
      sellVolumeUsd += trade.volumeUsd
    }
    const dexKey = trade.dex || 'Solana DEX'
    const prev = dexMap.get(dexKey) ?? { count: 0, volumeUsd: 0 }
    dexMap.set(dexKey, {
      count: prev.count + 1,
      volumeUsd: prev.volumeUsd + trade.volumeUsd,
    })
  }

  const totalVolume = buyVolumeUsd + sellVolumeUsd
  const avgTradeUsd = totalSwaps > 0 ? totalVolume / totalSwaps : 0

  const dexBreakdown: DexBreakdownItem[] = Array.from(dexMap.entries())
    .map(([dex, stats]) => ({
      dex,
      count: stats.count,
      volumeUsd: stats.volumeUsd,
      sharePct: totalSwaps > 0 ? Math.round((stats.count / totalSwaps) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || b.volumeUsd - a.volumeUsd)

  // Win rate: prefer tokenPnl[] if available, else positive trade outcomes
  const tokenPnlList = walletSummary?.tokenPnl ?? []
  let winRatePct = 0
  if (tokenPnlList.length > 0) {
    const winners = tokenPnlList.filter((t) => t.realizedPnlUsd + t.unrealizedPnlUsd > 0).length
    winRatePct = Math.round((winners / tokenPnlList.length) * 100)
  } else if (evaluated.length > 0) {
    const winners = evaluated.filter(
      ({ outcome }) =>
        outcome.verdict === 'sniper_entry' ||
        outcome.verdict === 'dodged_rug' ||
        (outcome.sinceTradePct !== null && outcome.sinceTradePct > 0 && outcome.verdict !== 'paper_hands'),
    ).length
    winRatePct = Math.round((winners / evaluated.length) * 100)
  }

  const scored = evaluated.filter((item) => item.outcome.sinceTradePct !== null)
  const bestPlay =
    scored.length > 0
      ? [...scored].sort((a, b) => computePlayScore(b.trade, b.outcome) - computePlayScore(a.trade, a.outcome))[0]!
      : evaluated[0] ?? null
  const worstPlay =
    scored.length > 0
      ? [...scored].sort((a, b) => computePlayScore(a.trade, a.outcome) - computePlayScore(b.trade, b.outcome))[0]!
      : evaluated[0] ?? null

  const tiltClusters = detectTiltClusters(trades)

  const realizedPnl = walletSummary?.realizedPnlUsd ?? 0
  let archetype: TraderArchetype = 'Fresh Explorer'
  if (totalSwaps === 0) {
    archetype = 'Fresh Explorer'
  } else if (tiltClusters.clusters.length >= 2 || (tiltClusters.clusters.length >= 1 && realizedPnl < 0)) {
    archetype = 'Tilt Chaser'
  } else if (winRatePct >= 60 && realizedPnl > 0) {
    archetype = 'Cold-Blooded Sniper'
  } else if (totalSwaps >= 12) {
    archetype = 'Trench Sprinter'
  } else if (buyCount > sellCount * 2 && sellCount <= 2) {
    archetype = 'Diamond-Hand Believer'
  } else {
    archetype = 'Steady Allocator'
  }

  const profileMap: Record<TraderArchetype, WallyReactionProfile> = {
    'Cold-Blooded Sniper': {
      mood: 'celebrating',
      animationPreset: 'Mixamo_Twist_Dance',
      sfx: 'celebrate',
      headline: `Cold-Blooded Sniper (${winRatePct}% win rate)`,
      roastLine: `${totalSwaps} swaps and ${fmtCompactUsd(realizedPnl)} realized — surgical execution.`,
      angles: [
        `Outcome: ${winRatePct}% win rate across ${totalSwaps} swaps (${fmtCompactUsd(totalVolume)} volume).`,
        `Liquidity: Top DEX is ${dexBreakdown[0]?.dex ?? 'Solana DEX'} (${dexBreakdown[0]?.sharePct ?? 100}% of flow).`,
        `Discipline: Zero tilt chasing — keep protecting your downside.`,
      ],
    },
    'Tilt Chaser': {
      mood: 'worried',
      animationPreset: 'Mixamo_Nervously_Look_Around',
      sfx: 'alert',
      headline: `Tilt Chaser (${tiltClusters.clusters.length} burst${tiltClusters.clusters.length === 1 ? '' : 's'})`,
      roastLine: `Spotted ${tiltClusters.clusters.length} rapid 15-min swap cluster(s). Breathe before clicking.`,
      angles: [
        `Outcome: ${totalSwaps} swaps with ${winRatePct}% win rate and ${fmtCompactUsd(realizedPnl)} realized.`,
        `Liquidity: ${tiltClusters.clusterTradeIds.size} swaps fired inside 15-min tilt bursts.`,
        `Discipline: Enforce a 10-minute cooldown after every red exit.`,
      ],
    },
    'Trench Sprinter': {
      mood: 'alert',
      animationPreset: 'Mixamo_Acknowledging',
      sfx: 'chirp',
      headline: `Trench Sprinter (${totalSwaps} swaps)`,
      roastLine: `High-tempo ${fmtCompactUsd(totalVolume)} flow across ${dexBreakdown.length} DEX(s).`,
      angles: [
        `Outcome: ${buyCount} buys vs ${sellCount} sells, averaging ${fmtCompactUsd(avgTradeUsd)} per swap.`,
        `Liquidity: Most active on ${dexBreakdown[0]?.dex ?? 'Solana DEX'}.`,
        `Discipline: High frequency fees add up — filter for >=$50K pools.`,
      ],
    },
    'Diamond-Hand Believer': {
      mood: 'happy',
      animationPreset: 'Mixamo_Happy_Idle',
      sfx: 'tap',
      headline: `Diamond-Hand Believer`,
      roastLine: `${buyCount} buys vs ${sellCount} sells — you love holding conviction.`,
      angles: [
        `Outcome: ${buyCount} entries vs ${sellCount} exits (${winRatePct}% win rate).`,
        `Liquidity: Avg trade size ${fmtCompactUsd(avgTradeUsd)} on ${dexBreakdown[0]?.dex ?? 'Solana DEX'}.`,
        `Discipline: Conviction is great, just remember to pay yourself on 2x+ spikes.`,
      ],
    },
    'Steady Allocator': {
      mood: 'happy',
      animationPreset: 'Mixamo_Happy_Idle',
      sfx: 'tap',
      headline: `Steady Allocator (${winRatePct}% win rate)`,
      roastLine: `Balanced ${buyCount}B / ${sellCount}S cadence with zero tilt.`,
      angles: [
        `Outcome: ${totalSwaps} swaps totaling ${fmtCompactUsd(totalVolume)} (${fmtCompactUsd(avgTradeUsd)} avg).`,
        `Liquidity: Primary venue ${dexBreakdown[0]?.dex ?? 'Solana DEX'}.`,
        `Discipline: Clean pacing — keep auditing thin pools before sizing up.`,
      ],
    },
    'Fresh Explorer': {
      mood: 'sleeping',
      animationPreset: 'Wally_Idle',
      sfx: 'tap',
      headline: 'No recent Solana swaps found',
      roastLine: 'Quiet tape — preview the Demo Trench Wallet to see Wally dissect live swaps.',
      angles: [
        'Outcome: 0 indexed Solana DEX swaps in the active window.',
        'Liquidity: Connect an active wallet or toggle Demo Wallet to inspect live pools.',
        'Discipline: Watching from the sidelines beats forcing bad entries.',
      ],
    },
  }

  return {
    totalSwaps,
    buyCount,
    sellCount,
    buyVolumeUsd,
    sellVolumeUsd,
    avgTradeUsd,
    winRatePct,
    dexBreakdown,
    bestPlay,
    worstPlay,
    tiltClusters,
    archetype,
    ...profileMap[archetype],
  }
}
