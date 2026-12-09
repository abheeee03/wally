import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      store.set(key, value)
    }),
  },
}))

import {
  clearWidgetData,
  DEFAULT_WIDGET_DATA,
  DEFAULT_WIDGET_PREFS,
  getWidgetData,
  getWidgetPrefs,
  getWidgetState,
  setWidgetData,
  setWidgetPrefs,
} from '@/features/widget/widget-storage'

describe('widget-storage', () => {
  beforeEach(() => {
    store.clear()
  })

  it('returns default prefs and data when storage is empty', async () => {
    const state = await getWidgetState()
    expect(state.prefs).toEqual(DEFAULT_WIDGET_PREFS)
    expect(state.data).toEqual(DEFAULT_WIDGET_DATA)
  })

  it('persists prefs and privacyMode updates', async () => {
    await setWidgetPrefs({ ...DEFAULT_WIDGET_PREFS, privacyMode: true, showTrappedRent: false })
    const prefs = await getWidgetPrefs()
    expect(prefs.privacyMode).toBe(true)
    expect(prefs.showTrappedRent).toBe(false)
    expect(prefs.showPortfolio).toBe(true)
  })

  it('persists live widget data and resets cleanly on disconnect', async () => {
    await setWidgetData({
      connected: true,
      mood: 'worried',
      displayName: 'trench.skr',
      portfolioUsd: '$129.69',
      pnlText: '+$12.40',
      pnlPositive: true,
      trappedRentSol: '0.012',
      poolSafetyText: '78% Risk',
      poolSafe: false,
      fearGreedValue: 21,
      fearGreedLabel: 'Fear',
      updatedAt: '2026-12-08T18:00:00Z',
    })

    const saved = await getWidgetData()
    expect(saved.connected).toBe(true)
    expect(saved.displayName).toBe('trench.skr')
    expect(saved.portfolioUsd).toBe('$129.69')

    const cleared = await clearWidgetData()
    expect(cleared.connected).toBe(false)
    expect(cleared.mood).toBe('sleeping')
    expect(cleared.portfolioUsd).toBe('$0.00')
  })
})
