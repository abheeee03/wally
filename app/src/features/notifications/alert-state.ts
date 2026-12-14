import AsyncStorage from '@react-native-async-storage/async-storage'

export interface AlertPrefs {
  backgroundGuardEnabled: boolean
  riskAlertsEnabled: boolean
  rentAlertsEnabled: boolean
  bagIntelEnabled: boolean
  dailyCheckInEnabled: boolean
  quietHoursEnabled: boolean
  quietHoursStart: number
  quietHoursEnd: number
  severeRiskBypassQuietHours: boolean
  hasPromptedContextualPermission: boolean
}

export interface AlertCooldowns {
  risk: number
  rent: number
  intel: number
}

export interface AlertStateSnapshot {
  walletAddress: string | null
  knownRiskMints: string[]
  knownRiskLiquidityByMint: Record<string, number>
  lastEmptyAccountCount: number
  lastSeenInsightIds: string[]
  lastPortfolioUsd: number
  lastUnrealizedPnlUsd: number
  cooldowns: AlertCooldowns
  nonCriticalDailyCount: number
  nonCriticalDateKey: string
  lastOpenedDateKey: string | null
  streakDays: number
  dailyCheckInNotificationId: string | null
  lastUpdatedAt: number
}

export const ALERT_PREFS_STORAGE_KEY = 'wally:alert_prefs'
export const ALERT_STATE_STORAGE_KEY = 'wally:alert_state'

export function getLocalDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export const DEFAULT_ALERT_PREFS: AlertPrefs = {
  backgroundGuardEnabled: false,
  riskAlertsEnabled: true,
  rentAlertsEnabled: true,
  bagIntelEnabled: true,
  dailyCheckInEnabled: true,
  quietHoursEnabled: true,
  quietHoursStart: 23,
  quietHoursEnd: 8,
  severeRiskBypassQuietHours: false,
  hasPromptedContextualPermission: false,
}

export function createDefaultAlertState(nowMs: number = Date.now()): AlertStateSnapshot {
  return {
    walletAddress: null,
    knownRiskMints: [],
    knownRiskLiquidityByMint: {},
    lastEmptyAccountCount: 0,
    lastSeenInsightIds: [],
    lastPortfolioUsd: 0,
    lastUnrealizedPnlUsd: 0,
    cooldowns: {
      risk: 0,
      rent: 0,
      intel: 0,
    },
    nonCriticalDailyCount: 0,
    nonCriticalDateKey: getLocalDateKey(nowMs),
    lastOpenedDateKey: null,
    streakDays: 0,
    dailyCheckInNotificationId: null,
    lastUpdatedAt: 0,
  }
}

function safeParse<T extends object>(raw: string | null, fallback: T): T {
  if (!raw) return { ...fallback }
  try {
    const parsed = JSON.parse(raw) as Partial<T>
    if (parsed && typeof parsed === 'object') {
      return { ...fallback, ...parsed }
    }
    return { ...fallback }
  } catch {
    return { ...fallback }
  }
}

export async function getAlertPrefs(): Promise<AlertPrefs> {
  try {
    const raw = await AsyncStorage.getItem(ALERT_PREFS_STORAGE_KEY)
    return safeParse(raw, DEFAULT_ALERT_PREFS)
  } catch {
    return { ...DEFAULT_ALERT_PREFS }
  }
}

export async function setAlertPrefs(next: Partial<AlertPrefs>): Promise<AlertPrefs> {
  const current = await getAlertPrefs()
  const merged: AlertPrefs = { ...current, ...next }
  try {
    await AsyncStorage.setItem(ALERT_PREFS_STORAGE_KEY, JSON.stringify(merged))
  } catch {
    // Ignore storage write failure in restricted background contexts
  }
  return merged
}

export async function getAlertState(nowMs: number = Date.now()): Promise<AlertStateSnapshot> {
  const defaults = createDefaultAlertState(nowMs)
  try {
    const raw = await AsyncStorage.getItem(ALERT_STATE_STORAGE_KEY)
    const parsed = safeParse(raw, defaults)
    return {
      ...parsed,
      cooldowns: { ...defaults.cooldowns, ...(parsed.cooldowns ?? {}) },
      knownRiskMints: Array.isArray(parsed.knownRiskMints) ? parsed.knownRiskMints : [],
      knownRiskLiquidityByMint:
        parsed.knownRiskLiquidityByMint && typeof parsed.knownRiskLiquidityByMint === 'object'
          ? parsed.knownRiskLiquidityByMint
          : {},
      lastSeenInsightIds: Array.isArray(parsed.lastSeenInsightIds) ? parsed.lastSeenInsightIds : [],
    }
  } catch {
    return defaults
  }
}

let stateWriteQueue: Promise<unknown> = Promise.resolve()

function enqueueStateOperation<T>(op: () => Promise<T>): Promise<T> {
  const next = stateWriteQueue.then(op, op)
  stateWriteQueue = next.catch(() => {})
  return next
}

export async function setAlertState(next: AlertStateSnapshot): Promise<AlertStateSnapshot> {
  return enqueueStateOperation(async () => {
    try {
      await AsyncStorage.setItem(ALERT_STATE_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage write failure in restricted background contexts
    }
    return next
  })
}

export async function updateAlertState(
  updater: (prev: AlertStateSnapshot) => AlertStateSnapshot | Promise<AlertStateSnapshot>,
  nowMs: number = Date.now(),
): Promise<AlertStateSnapshot> {
  return enqueueStateOperation(async () => {
    const prev = await getAlertState(nowMs)
    const next = await updater(prev)
    try {
      await AsyncStorage.setItem(ALERT_STATE_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage write failure in restricted background contexts
    }
    return next
  })
}

export async function wipeAlertState(): Promise<AlertStateSnapshot> {
  return enqueueStateOperation(async () => {
    const fresh = createDefaultAlertState()
    try {
      await AsyncStorage.removeItem(ALERT_STATE_STORAGE_KEY)
    } catch {
      // Ignore storage clear failure
    }
    return fresh
  })
}
