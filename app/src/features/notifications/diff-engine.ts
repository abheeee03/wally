import { EXEMPT_SOL_MINTS, HEALTH_THRESHOLDS } from '@/constants/thresholds'
import { isSolOrStableHolding } from '@/features/caretaker/health-engine'
import type { RentScanResult } from '@/features/caretaker/types'
import {
  createDefaultAlertState,
  getLocalDateKey,
  type AlertPrefs,
  type AlertStateSnapshot,
} from '@/features/notifications/alert-state'
import type { CryptoNewsItem, MarketPulseResponse, WalletHolding, WalletSummaryResponse } from '@/services/proxy-client'

export type WallyAlertChannelId = 'caretaker-risk' | 'rent-found' | 'bag-intel' | 'daily-checkin'

export interface GeneratedAlertNotification {
  channelId: WallyAlertChannelId
  categoryId?: 'caretaker-risk' | 'rent-found'
  kind: 'risk' | 'rent' | 'intel'
  title: string
  body: string
  url: string
  data: Record<string, string>
}

export interface DiffEvaluationResult {
  emittedAlert: GeneratedAlertNotification | null
  nextState: AlertStateSnapshot
  suppressedReason: string | null
  thinPoolCount: number
  emptyAccountCount: number
  matchedInsightCount: number
}

export const ALERT_COOLDOWN_MS = {
  risk: 2 * 60 * 60 * 1000, // 2 hours
  rent: 12 * 60 * 60 * 1000, // 12 hours
  intel: 4 * 60 * 60 * 1000, // 4 hours
} as const

export const MAX_NON_CRITICAL_ALERTS_PER_DAY = 3
export const RENT_LATER_COOLDOWN_MS = 24 * 60 * 60 * 1000
const MAX_STORED_INSIGHT_IDS = 40

function formatCompactUsd(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${value.toFixed(0)}`
}

export function getInsightId(article: CryptoNewsItem): string {
  return article.url?.trim() || `${article.title}:${article.postedAt}`
}

export function isWithinQuietHours(
  nowMs: number,
  prefs: Pick<AlertPrefs, 'quietHoursEnabled' | 'quietHoursStart' | 'quietHoursEnd'>,
): boolean {
  if (!prefs.quietHoursEnabled) return false
  const hour = new Date(nowMs).getHours()
  if (prefs.quietHoursStart === prefs.quietHoursEnd) return false
  if (prefs.quietHoursStart > prefs.quietHoursEnd) {
    return hour >= prefs.quietHoursStart || hour < prefs.quietHoursEnd
  }
  return hour >= prefs.quietHoursStart && hour < prefs.quietHoursEnd
}

function getThinRiskHoldings(walletSummary: WalletSummaryResponse | null): WalletHolding[] {
  if (!walletSummary) return []
  return walletSummary.holdings.filter(
    (h) =>
      !isSolOrStableHolding(h) &&
      h.valueUsd >= HEALTH_THRESHOLDS.THIN_LIQUIDITY_MIN_VALUE_USD &&
      h.liquidityUsd < HEALTH_THRESHOLDS.THIN_LIQUIDITY_USD,
  )
}

function buildWalletCoinIdSet(walletSummary: WalletSummaryResponse | null): Set<string> {
  const ids = new Set<string>()
  if (!walletSummary) return ids
  for (const holding of walletSummary.holdings) {
    if (holding.coingeckoCoinId) {
      ids.add(holding.coingeckoCoinId.toLowerCase())
    }
    if (EXEMPT_SOL_MINTS.has(holding.mint) || holding.symbol.toUpperCase() === 'SOL') {
      ids.add('solana')
    }
  }
  return ids
}

function mergeInsightIds(existing: string[], incoming: CryptoNewsItem[]): string[] {
  const seen = new Set<string>(existing)
  const merged = [...existing]
  for (const article of incoming) {
    const id = getInsightId(article)
    if (!seen.has(id)) {
      seen.add(id)
      merged.push(id)
    }
  }
  return merged.slice(-MAX_STORED_INSIGHT_IDS)
}

export function evaluateAlertDiff(options: {
  address: string
  prevState: AlertStateSnapshot
  prefs: AlertPrefs
  walletSummary: WalletSummaryResponse | null
  rentScan: RentScanResult | null
  marketPulse: MarketPulseResponse | null
  articles: CryptoNewsItem[]
  nowMs?: number
  bypassCooldowns?: boolean
}): DiffEvaluationResult {
  const {
    address,
    prevState,
    prefs,
    walletSummary,
    rentScan,
    marketPulse,
    articles,
    nowMs = Date.now(),
    bypassCooldowns = false,
  } = options

  // Reset state cleanly if tracking a different wallet address
  const baseline =
    prevState.walletAddress && prevState.walletAddress !== address ? createDefaultAlertState(nowMs) : prevState

  const todayKey = getLocalDateKey(nowMs)
  const dailyCount = baseline.nonCriticalDateKey === todayKey ? baseline.nonCriticalDailyCount : 0
  const quietActive = isWithinQuietHours(nowMs, prefs)

  const thinHoldings = getThinRiskHoldings(walletSummary)
  const emptyCount = rentScan?.emptyAccountCount ?? baseline.lastEmptyAccountCount
  const reclaimableSol = rentScan?.reclaimableSol ?? 0
  let drawdownTriggered = false

  // 1. Evaluate Caretaker Risk candidate (new thin pool OR 50% further drop OR >15% PnL slide)
  let riskCandidate: GeneratedAlertNotification | null = null
  if (prefs.riskAlertsEnabled) {
    const newOrWorseThin = thinHoldings.find((h) => {
      if (!baseline.knownRiskMints.includes(h.mint)) return true
      const prevLiq = baseline.knownRiskLiquidityByMint[h.mint]
      return typeof prevLiq === 'number' && prevLiq > 0 && h.liquidityUsd <= prevLiq * 0.5
    })

    if (newOrWorseThin) {
      const reserveText =
        newOrWorseThin.liquidityUsd <= 0 ? '$0 (drained)' : formatCompactUsd(newOrWorseThin.liquidityUsd)
      riskCandidate = {
        channelId: 'caretaker-risk',
        categoryId: 'caretaker-risk',
        kind: 'risk',
        title: `Yo, ${newOrWorseThin.symbol} liquidity just got thin`,
        body: `Pool reserve dropped to ${reserveText}. Tap to audit top holders before getting stuck.`,
        url: `wally://portfolio?mint=${encodeURIComponent(newOrWorseThin.mint)}`,
        data: {
          url: `wally://portfolio?mint=${encodeURIComponent(newOrWorseThin.mint)}`,
          mint: newOrWorseThin.mint,
          kind: 'risk',
        },
      }
    } else if (walletSummary && baseline.lastPortfolioUsd >= 10) {
      const pnlDropRatio = (baseline.lastUnrealizedPnlUsd - walletSummary.unrealizedPnlUsd) / baseline.lastPortfolioUsd
      if (pnlDropRatio > 0.15) {
        drawdownTriggered = true
        const dropPct = Math.round(pnlDropRatio * 100)
        riskCandidate = {
          channelId: 'caretaker-risk',
          kind: 'risk',
          title: `Heads up — bag dipped ${dropPct}% since last check`,
          body: 'Unrealized PnL slipped >15%. Tap to inspect your highest-risk holdings before panic clicking.',
          url: 'wally://portfolio',
          data: {
            url: 'wally://portfolio',
            kind: 'risk',
          },
        }
      }
    }
  }

  // 2. Evaluate Rent Found candidate (empty account count increased vs last snapshot)
  let rentCandidate: GeneratedAlertNotification | null = null
  if (prefs.rentAlertsEnabled && rentScan && emptyCount > baseline.lastEmptyAccountCount) {
    const solUsdPrice =
      walletSummary?.holdings.find((h) => EXEMPT_SOL_MINTS.has(h.mint) || h.symbol.toUpperCase() === 'SOL')?.priceUsd ??
      0
    const approxUsdText =
      solUsdPrice > 0 ? `~$${(reclaimableSol * solUsdPrice).toFixed(2)}` : `${reclaimableSol.toFixed(3)} SOL`
    rentCandidate = {
      channelId: 'rent-found',
      categoryId: 'rent-found',
      kind: 'rent',
      title: `Free SOL on the floor (+${reclaimableSol.toFixed(3)} SOL)`,
      body: `Found ${emptyCount} empty account${emptyCount === 1 ? '' : 's'} locking ${approxUsdText}. Tap to let me vacuum it back.`,
      url: 'wally://reclaim',
      data: {
        url: 'wally://reclaim',
        kind: 'rent',
      },
    }
  }

  // 3. Evaluate Bag Intel candidate (unseen CoinGecko news/insight matching held coins)
  const walletCoinIds = buildWalletCoinIdSet(walletSummary)
  const seenIds = new Set(baseline.lastSeenInsightIds)
  const matchingNewArticles = articles.filter((article) => {
    const id = getInsightId(article)
    if (seenIds.has(id)) return false
    if (walletCoinIds.size === 0) return false
    return article.relatedCoinIds.some((cid) => walletCoinIds.has(cid.toLowerCase()))
  })

  let intelCandidate: GeneratedAlertNotification | null = null
  if (prefs.bagIntelEnabled && matchingNewArticles.length > 0) {
    const topArticle = matchingNewArticles[0]!
    const matchedCoin = topArticle.relatedCoinIds.find((cid) => walletCoinIds.has(cid.toLowerCase())) ?? 'Solana'
    const symbolLabel =
      walletSummary?.holdings.find((h) => h.coingeckoCoinId?.toLowerCase() === matchedCoin.toLowerCase())?.symbol ??
      matchedCoin.toUpperCase()
    const fgValue = marketPulse?.fearAndGreed.value
    const fgClause = typeof fgValue === 'number' ? ` while F&G sits at ${fgValue}` : ''

    intelCandidate = {
      channelId: 'bag-intel',
      kind: 'intel',
      title: `${symbolLabel} briefing just dropped`,
      body: `CoinGecko ${topArticle.type === 'guide' ? 'Guide' : 'Insight'}: ${topArticle.title}${fgClause}. Tap for the 10s read.`,
      url: 'wally://insights',
      data: {
        url: 'wally://insights',
        articleUrl: topArticle.url,
        kind: 'intel',
      },
    }
  }

  // 4. Priority Selection + Anti-Spam Gates (Risk > Rent > Bag Intel)
  let emittedAlert: GeneratedAlertNotification | null = null
  let suppressedReason: string | null = null
  const nextCooldowns = { ...baseline.cooldowns }
  let nextDailyCount = dailyCount

  const canFireRisk =
    riskCandidate !== null &&
    (bypassCooldowns || nowMs >= baseline.cooldowns.risk) &&
    (!quietActive || prefs.severeRiskBypassQuietHours)

  const canFireRent =
    rentCandidate !== null &&
    !quietActive &&
    (bypassCooldowns || (nowMs >= baseline.cooldowns.rent && dailyCount < MAX_NON_CRITICAL_ALERTS_PER_DAY))

  const canFireIntel =
    intelCandidate !== null &&
    !quietActive &&
    (bypassCooldowns || (nowMs >= baseline.cooldowns.intel && dailyCount < MAX_NON_CRITICAL_ALERTS_PER_DAY))

  if (canFireRisk && riskCandidate) {
    emittedAlert = riskCandidate
    nextCooldowns.risk = nowMs + ALERT_COOLDOWN_MS.risk
  } else if (canFireRent && rentCandidate) {
    emittedAlert = rentCandidate
    nextCooldowns.rent = nowMs + ALERT_COOLDOWN_MS.rent
    nextDailyCount = dailyCount + 1
  } else if (canFireIntel && intelCandidate) {
    emittedAlert = intelCandidate
    nextCooldowns.intel = nowMs + ALERT_COOLDOWN_MS.intel
    nextDailyCount = dailyCount + 1
  } else if (riskCandidate || rentCandidate || intelCandidate) {
    if (quietActive) {
      suppressedReason = 'Suppressed by Quiet Hours (11 PM – 8 AM)'
    } else if (dailyCount >= MAX_NON_CRITICAL_ALERTS_PER_DAY && !riskCandidate) {
      suppressedReason = `Daily cap reached (${MAX_NON_CRITICAL_ALERTS_PER_DAY} non-critical alerts today)`
    } else {
      suppressedReason = 'Channel cooldown active'
    }
  }

  const emittedRiskMint = emittedAlert?.kind === 'risk' ? emittedAlert.data.mint : undefined
  const drawdownEmitted = emittedAlert?.kind === 'risk' && !emittedAlert.data.mint
  const prevKnownSet = new Set(baseline.knownRiskMints)

  // Preserve un-alerted risks across Quiet Hours, cooldowns, and priority ties while pruning recovered pools
  const nextKnownRiskMints: string[] = []
  const nextRiskLiquidityByMint: Record<string, number> = {}
  for (const h of thinHoldings) {
    if (emittedRiskMint === h.mint) {
      nextKnownRiskMints.push(h.mint)
      nextRiskLiquidityByMint[h.mint] = h.liquidityUsd
    } else if (prevKnownSet.has(h.mint)) {
      nextKnownRiskMints.push(h.mint)
      nextRiskLiquidityByMint[h.mint] = baseline.knownRiskLiquidityByMint[h.mint] ?? h.liquidityUsd
    }
  }

  // Only advance rent baseline when accounts stayed/decreased or rent alert actually fired
  const nextEmptyAccountCount = rentScan
    ? rentScan.emptyAccountCount <= baseline.lastEmptyAccountCount || emittedAlert?.kind === 'rent'
      ? rentScan.emptyAccountCount
      : baseline.lastEmptyAccountCount
    : baseline.lastEmptyAccountCount

  // Preserve drawdown baseline if >15% drawdown was suppressed so it fires once gates lift
  const holdDrawdownBaseline = drawdownTriggered && !drawdownEmitted
  const nextPortfolioUsd =
    walletSummary && !holdDrawdownBaseline ? walletSummary.totalValueUsd : baseline.lastPortfolioUsd
  const nextUnrealizedPnlUsd =
    walletSummary && !holdDrawdownBaseline ? walletSummary.unrealizedPnlUsd : baseline.lastUnrealizedPnlUsd

  const nextState: AlertStateSnapshot = {
    walletAddress: address,
    knownRiskMints: nextKnownRiskMints,
    knownRiskLiquidityByMint: nextRiskLiquidityByMint,
    lastEmptyAccountCount: nextEmptyAccountCount,
    lastSeenInsightIds: mergeInsightIds(baseline.lastSeenInsightIds, articles),
    lastPortfolioUsd: nextPortfolioUsd,
    lastUnrealizedPnlUsd: nextUnrealizedPnlUsd,
    cooldowns: nextCooldowns,
    nonCriticalDailyCount: nextDailyCount,
    nonCriticalDateKey: todayKey,
    lastOpenedDateKey: baseline.lastOpenedDateKey,
    streakDays: baseline.streakDays,
    dailyCheckInNotificationId: baseline.dailyCheckInNotificationId,
    lastUpdatedAt: nowMs,
  }

  return {
    emittedAlert,
    nextState,
    suppressedReason,
    thinPoolCount: thinHoldings.length,
    emptyAccountCount: emptyCount,
    matchedInsightCount: matchingNewArticles.length,
  }
}

export function buildOpenedSnapshot(options: {
  address: string | null
  prevState: AlertStateSnapshot
  walletSummary: WalletSummaryResponse | null
  rentScan: RentScanResult | null
  articles: CryptoNewsItem[]
  nowMs?: number
}): AlertStateSnapshot {
  const { address, prevState, walletSummary, rentScan, articles, nowMs = Date.now() } = options
  const todayKey = getLocalDateKey(nowMs)
  const yesterdayKey = getLocalDateKey(nowMs - 86_400_000)

  let nextStreak = prevState.streakDays
  if (prevState.lastOpenedDateKey !== todayKey) {
    nextStreak =
      prevState.lastOpenedDateKey === yesterdayKey ? prevState.streakDays + 1 : Math.max(1, prevState.streakDays)
  }

  const thinHoldings = getThinRiskHoldings(walletSummary)
  const riskLiqMap: Record<string, number> = {}
  for (const h of thinHoldings) {
    riskLiqMap[h.mint] = h.liquidityUsd
  }

  return {
    walletAddress: address ?? prevState.walletAddress,
    knownRiskMints: walletSummary ? thinHoldings.map((h) => h.mint) : prevState.knownRiskMints,
    knownRiskLiquidityByMint: walletSummary ? riskLiqMap : prevState.knownRiskLiquidityByMint,
    lastEmptyAccountCount: rentScan ? rentScan.emptyAccountCount : prevState.lastEmptyAccountCount,
    lastSeenInsightIds:
      articles.length > 0 ? mergeInsightIds(prevState.lastSeenInsightIds, articles) : prevState.lastSeenInsightIds,
    lastPortfolioUsd: walletSummary ? walletSummary.totalValueUsd : prevState.lastPortfolioUsd,
    lastUnrealizedPnlUsd: walletSummary ? walletSummary.unrealizedPnlUsd : prevState.lastUnrealizedPnlUsd,
    cooldowns: prevState.cooldowns,
    nonCriticalDailyCount: prevState.nonCriticalDateKey === todayKey ? prevState.nonCriticalDailyCount : 0,
    nonCriticalDateKey: todayKey,
    lastOpenedDateKey: todayKey,
    streakDays: Math.max(1, nextStreak),
    dailyCheckInNotificationId: prevState.dailyCheckInNotificationId,
    lastUpdatedAt: nowMs,
  }
}

export function resolveNotificationRoute(rawUrl: string | undefined): {
  pathname: '/' | '/reclaim' | '/portfolio' | '/insights'
  params?: Record<string, string>
} {
  if (!rawUrl) return { pathname: '/' }

  try {
    const cleaned = rawUrl.replace(/^wally:\/\//, '')
    const [pathPart, queryPart] = cleaned.split('?')
    const normalizedPath = (pathPart ?? '').replace(/^\/+/, '').toLowerCase()
    const params = new URLSearchParams(queryPart ?? '')
    const mint = params.get('mint') ?? params.get('inspectMint')

    if (normalizedPath === 'reclaim') {
      return { pathname: '/reclaim' }
    }
    if (normalizedPath === 'insights') {
      return { pathname: '/insights' }
    }
    if (normalizedPath === 'portfolio') {
      return mint ? { pathname: '/portfolio', params: { inspectMint: mint } } : { pathname: '/portfolio' }
    }
  } catch {
    // Fallback cleanly to Home
  }

  return { pathname: '/' }
}
