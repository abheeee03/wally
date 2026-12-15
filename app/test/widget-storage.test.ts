import { isValidElement } from 'react'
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

vi.mock('react-native-android-widget', () => ({
  FlexWidget: Object.assign(() => null, { __name__: 'FlexWidget' }),
  ImageWidget: Object.assign(() => null, { __name__: 'ImageWidget' }),
  TextWidget: Object.assign(() => null, { __name__: 'TextWidget' }),
}))

import { resolveWidgetHealthScore, resolveWidgetPose, resolveWidgetShortMessage } from '@/features/widget/widget-poses'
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
import { WallyWidget } from '@/widgets/WallyWidget'

describe('widget-storage', () => {
  beforeEach(() => {
    store.clear()
  })

  it('returns default prefs and data when storage is empty', async () => {
    const state = await getWidgetState()
    expect(state.prefs).toEqual(DEFAULT_WIDGET_PREFS)
    expect(state.data).toEqual(DEFAULT_WIDGET_DATA)
  })

  it('persists prefs, wallyPose, showWallyMessage, and privacyMode updates', async () => {
    await setWidgetPrefs({
      ...DEFAULT_WIDGET_PREFS,
      privacyMode: true,
      showTrappedRent: false,
      showWallyMessage: false,
      wallyPose: 'celebrating',
    })
    const prefs = await getWidgetPrefs()
    expect(prefs.privacyMode).toBe(true)
    expect(prefs.showTrappedRent).toBe(false)
    expect(prefs.showWallyMessage).toBe(false)
    expect(prefs.wallyPose).toBe('celebrating')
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
      shortMessage: 'Found reclaimable rent.',
      updatedAt: '2026-12-08T18:00:00Z',
    })

    const saved = await getWidgetData()
    expect(saved.connected).toBe(true)
    expect(saved.displayName).toBe('trench.skr')
    expect(saved.portfolioUsd).toBe('$129.69')
    expect(saved.shortMessage).toBe('Found reclaimable rent.')

    const cleared = await clearWidgetData()
    expect(cleared.connected).toBe(false)
    expect(cleared.mood).toBe('sleeping')
    expect(cleared.portfolioUsd).toBe('$0.00')
    expect(cleared.shortMessage).toBe(DEFAULT_WIDGET_DATA.shortMessage)
  })

  it('resolves widget pose and short message from mood and overrides', () => {
    expect(resolveWidgetPose('celebrating', 'auto')).toBe('celebrating')
    expect(resolveWidgetPose('worried', 'auto')).toBe('worried')
    expect(resolveWidgetPose('sleeping', 'auto')).toBe('happy')
    expect(resolveWidgetPose('worried', 'alert')).toBe('alert')

    expect(resolveWidgetShortMessage({ ...DEFAULT_WIDGET_DATA, connected: false })).toBe('Tap to wake Wally')
    expect(
      resolveWidgetShortMessage({
        ...DEFAULT_WIDGET_DATA,
        connected: true,
        shortMessage: 'All guards clear.',
      }),
    ).toBe('All guards clear.')
    expect(
      resolveWidgetShortMessage({
        ...DEFAULT_WIDGET_DATA,
        connected: true,
        shortMessage: '',
        trappedRentSol: '0.015',
      }),
    ).toBe('0.015 SOL free to sweep')
  })

  it('renders WallyWidget without React.Fragment nodes', () => {
    const fragmentSymbol = Symbol.for('react.fragment')

    function assertNoFragments(node: unknown) {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) {
        node.forEach(assertNoFragments)
        return
      }
      if (isValidElement(node)) {
        expect(node.type).not.toBe(fragmentSymbol)
        const props = node.props as { children?: unknown }
        assertNoFragments(props.children)
      }
    }

    assertNoFragments(WallyWidget({ data: DEFAULT_WIDGET_DATA, prefs: DEFAULT_WIDGET_PREFS }))
    assertNoFragments(
      WallyWidget({
        data: { ...DEFAULT_WIDGET_DATA, connected: true, mood: 'celebrating', portfolioUsd: '$245.10' },
        prefs: DEFAULT_WIDGET_PREFS,
      }),
    )
  })

  it('computes widget health score from live wallet vitals', () => {
    expect(resolveWidgetHealthScore({ connected: false, poolSafe: true, mood: 'sleeping' })).toBe(28)
    expect(resolveWidgetHealthScore({ connected: true, healthScore: 91, poolSafe: true, mood: 'happy' })).toBe(91)
    expect(resolveWidgetHealthScore({ connected: true, poolSafe: false, mood: 'worried' })).toBe(48)
  })
})
