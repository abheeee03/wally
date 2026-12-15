import AsyncStorage from '@react-native-async-storage/async-storage'

import type { WallyMood } from '@/features/caretaker/types'

export type WidgetWallyPose = 'auto' | 'happy' | 'celebrating' | 'alert' | 'worried'

export interface WidgetPrefs {
  showPortfolio: boolean
  showPnl: boolean
  showTrappedRent: boolean
  showPoolSafety: boolean
  showMarketPulse: boolean
  showWallyMessage: boolean
  wallyPose: WidgetWallyPose
  privacyMode: boolean
}

export interface WidgetData {
  connected: boolean
  mood: WallyMood
  displayName: string
  portfolioUsd: string
  pnlText: string
  pnlPositive: boolean
  trappedRentSol: string
  poolSafetyText: string
  poolSafe: boolean
  fearGreedValue: number | null
  fearGreedLabel: string
  shortMessage?: string
  healthScore?: number
  streakDays?: number
  lastCheckInDateKey?: string | null
  updatedAt: string
}

export const DEFAULT_WIDGET_PREFS: WidgetPrefs = {
  showPortfolio: true,
  showPnl: true,
  showTrappedRent: true,
  showPoolSafety: true,
  showMarketPulse: true,
  showWallyMessage: true,
  wallyPose: 'auto',
  privacyMode: false,
}

export const DEFAULT_WIDGET_DATA: WidgetData = {
  connected: false,
  mood: 'sleeping',
  displayName: 'Wally',
  portfolioUsd: '$0.00',
  pnlText: '+$0.00',
  pnlPositive: true,
  trappedRentSol: '0.000',
  poolSafetyText: '100% Safe',
  poolSafe: true,
  fearGreedValue: null,
  fearGreedLabel: 'F&G',
  shortMessage: 'Tap to wake Wally',
  updatedAt: '',
}

const WIDGET_PREFS_KEY = 'wally:widget:prefs:v1'
const WIDGET_DATA_KEY = 'wally:widget:data:v1'

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw) as Partial<T>
    if (parsed && typeof parsed === 'object') {
      return { ...fallback, ...parsed }
    }
    return fallback
  } catch {
    return fallback
  }
}

export async function getWidgetPrefs(): Promise<WidgetPrefs> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_PREFS_KEY)
    return safeParseJson(raw, DEFAULT_WIDGET_PREFS)
  } catch {
    return { ...DEFAULT_WIDGET_PREFS }
  }
}

export async function setWidgetPrefs(prefs: WidgetPrefs): Promise<WidgetPrefs> {
  const normalized: WidgetPrefs = { ...DEFAULT_WIDGET_PREFS, ...prefs }
  try {
    await AsyncStorage.setItem(WIDGET_PREFS_KEY, JSON.stringify(normalized))
  } catch {
    // Ignore storage write errors in restricted contexts
  }
  return normalized
}

export async function getWidgetData(): Promise<WidgetData> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_DATA_KEY)
    return safeParseJson(raw, DEFAULT_WIDGET_DATA)
  } catch {
    return { ...DEFAULT_WIDGET_DATA }
  }
}

export async function setWidgetData(data: WidgetData): Promise<WidgetData> {
  const normalized: WidgetData = { ...DEFAULT_WIDGET_DATA, ...data }
  try {
    await AsyncStorage.setItem(WIDGET_DATA_KEY, JSON.stringify(normalized))
  } catch {
    // Ignore storage write errors in restricted contexts
  }
  return normalized
}

export async function clearWidgetData(): Promise<WidgetData> {
  const reset: WidgetData = {
    ...DEFAULT_WIDGET_DATA,
    updatedAt: new Date().toISOString(),
  }
  try {
    await AsyncStorage.setItem(WIDGET_DATA_KEY, JSON.stringify(reset))
  } catch {
    // Ignore storage write errors
  }
  return reset
}

export async function getWidgetState(): Promise<{ data: WidgetData; prefs: WidgetPrefs }> {
  const [data, prefs] = await Promise.all([getWidgetData(), getWidgetPrefs()])
  return { data, prefs }
}
