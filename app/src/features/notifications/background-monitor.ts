import AsyncStorage from '@react-native-async-storage/async-storage'
import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { Platform } from 'react-native'

import { evaluateWalletHealth } from '@/features/caretaker/health-engine'
import { resolveCaretakerMood } from '@/features/caretaker/mood-mapper'
import { createSolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { getAlertPrefs, getAlertState, setAlertPrefs, setAlertState } from '@/features/notifications/alert-state'
import { evaluateAlertDiff } from '@/features/notifications/diff-engine'
import {
  dispatchAlertNotificationNow,
  ensureNotificationPermission,
  initNotificationChannelsAndCategories,
  syncDailyCheckInSchedule,
} from '@/features/notifications/notification-service'
import { scanEmptyTokenAccounts } from '@/features/rent/scan-accounts'
import { syncWallyWidgetData } from '@/features/widget/sync-widget'
import {
  fetchCryptoNews,
  fetchMarketPulse,
  fetchWalletSummary,
  type WalletSummaryResponse,
} from '@/services/proxy-client'

export const WALLY_GUARD_TASK_NAME = 'wally-background-guard-task'
const MONITOR_TARGET_KEY = 'wally:monitor_target'

export interface MonitoredWalletTarget {
  address: string
  rpcUrl: string
  displayName: string
  hasConnectedWallet: boolean
}

export interface GuardScanReport {
  ok: boolean
  statusMessage: string
  alertSentTitle: string | null
  thinPoolCount: number
  emptyAccountCount: number
}

function formatCompactUsd(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (Math.abs(value) >= 10_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${value.toFixed(2)}`
}

function formatSignedUsd(value: number): string {
  const prefix = value >= 0 ? '+' : '-'
  const abs = Math.abs(value)
  if (abs >= 1_000) return `${prefix}$${(abs / 1_000).toFixed(1)}K`
  return `${prefix}$${abs.toFixed(2)}`
}

function computePoolSafety(
  walletSummary: WalletSummaryResponse | null,
  thinHoldingsValueUsd: number,
): {
  poolSafe: boolean
  poolSafetyText: string
} {
  if (!walletSummary) {
    return { poolSafe: true, poolSafetyText: '100% Safe' }
  }
  const totalUsd = walletSummary.totalValueUsd
  const pct =
    totalUsd > 0
      ? Math.max(0, Math.round(((totalUsd - thinHoldingsValueUsd) / totalUsd) * 100))
      : thinHoldingsValueUsd === 0
        ? 100
        : 0
  const poolSafe = pct >= 80
  return { poolSafe, poolSafetyText: `${pct}% ${poolSafe ? 'Safe' : 'Risk'}` }
}

export async function getMonitoredWalletTarget(): Promise<MonitoredWalletTarget | null> {
  try {
    const raw = await AsyncStorage.getItem(MONITOR_TARGET_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<MonitoredWalletTarget>
    if (typeof parsed.address === 'string' && typeof parsed.rpcUrl === 'string') {
      return {
        address: parsed.address,
        rpcUrl: parsed.rpcUrl,
        displayName: parsed.displayName ?? 'Wally',
        hasConnectedWallet: Boolean(parsed.hasConnectedWallet),
      }
    }
    return null
  } catch {
    return null
  }
}

export async function setMonitoredWalletTarget(target: MonitoredWalletTarget | null): Promise<void> {
  try {
    if (!target) {
      await AsyncStorage.removeItem(MONITOR_TARGET_KEY)
      return
    }
    await AsyncStorage.setItem(MONITOR_TARGET_KEY, JSON.stringify(target))
  } catch {
    // Ignore storage write error
  }
}

export async function runGuardScan(options?: {
  targetOverride?: MonitoredWalletTarget | null
  bypassCooldowns?: boolean
}): Promise<GuardScanReport> {
  const target = options?.targetOverride ?? (await getMonitoredWalletTarget())
  if (!target) {
    return {
      ok: false,
      statusMessage: 'Connect a wallet or enable Demo Wallet first to run a Guard scan.',
      alertSentTitle: null,
      thinPoolCount: 0,
      emptyAccountCount: 0,
    }
  }

  const [prefs, prevState] = await Promise.all([getAlertPrefs(), getAlertState()])
  const client = createSolanaClient({
    id: 'solana:mainnet',
    label: 'Background Guard RPC',
    url: target.rpcUrl,
  })

  const [walletSummary, marketPulse, newsRes, rentScan] = await Promise.all([
    fetchWalletSummary(target.address).catch(() => null),
    fetchMarketPulse().catch(() => null),
    fetchCryptoNews({ perPage: 8 }).catch(() => null),
    target.hasConnectedWallet
      ? scanEmptyTokenAccounts(client, target.address).catch(() => null)
      : Promise.resolve(null),
  ])

  const evaluation = evaluateWalletHealth(walletSummary, rentScan, marketPulse)
  const moodResult = resolveCaretakerMood(
    {
      walletSummary,
      rentScan,
      marketPulse,
      displayName: target.displayName,
      isCelebrating: false,
    },
    evaluation,
  )

  // Piggyback Widget Sync on every wake (even when zero alert thresholds cross)
  const thinUsd = evaluation.thinLiquidityHoldings.reduce((sum, h) => sum + h.valueUsd, 0)
  const { poolSafe, poolSafetyText } = computePoolSafety(walletSummary, thinUsd)
  const fg = marketPulse?.fearAndGreed ?? null

  await syncWallyWidgetData({
    connected: true,
    mood: moodResult.mood,
    displayName: target.displayName,
    portfolioUsd: walletSummary ? formatCompactUsd(walletSummary.totalValueUsd) : '—',
    pnlText: walletSummary ? formatSignedUsd(walletSummary.unrealizedPnlUsd) : '+$0.00',
    pnlPositive: (walletSummary?.unrealizedPnlUsd ?? 0) >= 0,
    trappedRentSol: rentScan ? rentScan.reclaimableSol.toFixed(3) : '—',
    poolSafetyText,
    poolSafe,
    fearGreedValue: fg ? fg.value : null,
    fearGreedLabel: fg ? fg.label : 'F&G',
    updatedAt: new Date().toISOString(),
  })

  const diff = evaluateAlertDiff({
    address: target.address,
    prevState,
    prefs,
    walletSummary,
    rentScan,
    marketPulse,
    articles: newsRes?.articles ?? [],
    bypassCooldowns: options?.bypassCooldowns,
  })

  let alertSentTitle: string | null = null
  let permissionBlocked = false
  if (diff.emittedAlert) {
    const id = await dispatchAlertNotificationNow(diff.emittedAlert)
    if (id) {
      alertSentTitle = diff.emittedAlert.title
      await setAlertState(diff.nextState)
    } else {
      permissionBlocked = true
      // Keep baseline cooldowns intact so the alert can still fire once permission is granted
      await setAlertState({
        ...diff.nextState,
        cooldowns: prevState.cooldowns,
        nonCriticalDailyCount: prevState.nonCriticalDailyCount,
      })
    }
  } else {
    await setAlertState(diff.nextState)
  }

  const parts = [
    'Scanned via proxy',
    `${diff.thinPoolCount} thin pool${diff.thinPoolCount === 1 ? '' : 's'}`,
    alertSentTitle
      ? `Alert sent: "${alertSentTitle}"`
      : permissionBlocked && diff.emittedAlert
        ? `Alert ready ("${diff.emittedAlert.title}") · Grant notification permission to show banner`
        : diff.suppressedReason
          ? `${diff.suppressedReason}`
          : '0 new alerts · Widget synced',
  ]

  return {
    ok: true,
    statusMessage: parts.join(' · '),
    alertSentTitle,
    thinPoolCount: diff.thinPoolCount,
    emptyAccountCount: diff.emptyAccountCount,
  }
}

// Register WorkManager background task headlessly at module evaluation time
if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(WALLY_GUARD_TASK_NAME)) {
  TaskManager.defineTask(WALLY_GUARD_TASK_NAME, async () => {
    try {
      await initNotificationChannelsAndCategories()
      const prefs = await getAlertPrefs()
      if (!prefs.backgroundGuardEnabled) {
        return BackgroundTask.BackgroundTaskResult.Success
      }
      await runGuardScan()
      await syncDailyCheckInSchedule()
      return BackgroundTask.BackgroundTaskResult.Success
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed
    }
  })
}

export async function enableBackgroundGuard(): Promise<{ granted: boolean; registered: boolean }> {
  const granted = await ensureNotificationPermission()
  await setAlertPrefs({
    backgroundGuardEnabled: granted,
    hasPromptedContextualPermission: true,
  })

  if (!granted || Platform.OS === 'web') {
    return { granted, registered: false }
  }

  try {
    const status = await BackgroundTask.getStatusAsync()
    if (status === BackgroundTask.BackgroundTaskStatus.Available) {
      await BackgroundTask.registerTaskAsync(WALLY_GUARD_TASK_NAME, {
        minimumInterval: 15,
      })
    }
    await syncDailyCheckInSchedule()
    return { granted: true, registered: true }
  } catch {
    return { granted, registered: false }
  }
}

export async function disableBackgroundGuard(): Promise<void> {
  await setAlertPrefs({ backgroundGuardEnabled: false })
  if (Platform.OS === 'web') return
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(WALLY_GUARD_TASK_NAME)
    if (registered) {
      await BackgroundTask.unregisterTaskAsync(WALLY_GUARD_TASK_NAME)
    }
  } catch {
    // Ignore unregister error
  }
}
