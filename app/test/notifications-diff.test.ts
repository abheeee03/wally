import AsyncStorage from '@react-native-async-storage/async-storage'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createDefaultAlertState,
  DEFAULT_ALERT_PREFS,
  getAlertState,
  setAlertState,
  updateAlertState,
  wipeAlertState,
} from '../src/features/notifications/alert-state'
import {
  ALERT_COOLDOWN_MS,
  buildOpenedSnapshot,
  evaluateAlertDiff,
  isWithinQuietHours,
  MAX_NON_CRITICAL_ALERTS_PER_DAY,
  resolveNotificationRoute,
} from '../src/features/notifications/diff-engine'
import type { CryptoNewsItem, MarketPulseResponse, WalletSummaryResponse } from '../src/services/proxy-client'

vi.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>()
  return {
    default: {
      getItem: vi.fn(async (key: string) => store.get(key) ?? null),
      setItem: vi.fn(async (key: string, val: string) => {
        store.set(key, val)
      }),
      removeItem: vi.fn(async (key: string) => {
        store.delete(key)
      }),
    },
  }
})

vi.mock('expo-notifications', () => ({
  AndroidImportance: { MIN: 3, LOW: 4, DEFAULT: 5, HIGH: 6 },
  AndroidNotificationPriority: { LOW: 'low', DEFAULT: 'default', HIGH: 'high' },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval', DAILY: 'daily', DATE: 'date' },
  setNotificationHandler: vi.fn(),
  setNotificationChannelAsync: vi.fn(),
  setNotificationCategoryAsync: vi.fn(),
  getPermissionsAsync: vi.fn(async () => ({ granted: false })),
  requestPermissionsAsync: vi.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: vi.fn(async () => 'notif-1'),
  cancelScheduledNotificationAsync: vi.fn(),
  cancelAllScheduledNotificationsAsync: vi.fn(),
  dismissNotificationAsync: vi.fn(),
  dismissAllNotificationsAsync: vi.fn(),
}))

const WALLET_ADDR = 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg'
const DAY_NOON_MS = new Date(2026, 11, 8, 14, 0, 0).getTime()
const NIGHT_QUIET_MS = new Date(2026, 11, 9, 1, 30, 0).getTime()

function makeWallet(liquidityUsd = 15_800, unrealizedPnlUsd = 0): WalletSummaryResponse {
  return {
    address: WALLET_ADDR,
    totalValueUsd: 250,
    totalHoldings: 2,
    realizedPnlUsd: 10,
    unrealizedPnlUsd,
    holdings: [
      {
        network: 'solana',
        mint: 'So11111111111111111111111111111111111111112',
        tokenType: 'native',
        name: 'Solana',
        symbol: 'SOL',
        decimals: 9,
        coingeckoCoinId: 'solana',
        balanceRaw: '1000000000',
        balance: 1,
        priceUsd: 200,
        valueUsd: 200,
        priceChange24h: 2.5,
        liquidityUsd: 80_000_000,
      },
      {
        network: 'solana',
        mint: 'SmogMint1111111111111111111111111111111111',
        tokenType: 'spl',
        name: 'SMOG',
        symbol: 'SMOG',
        decimals: 6,
        coingeckoCoinId: 'smog',
        balanceRaw: '50000000',
        balance: 50,
        priceUsd: 1,
        valueUsd: 50,
        priceChange24h: -12,
        liquidityUsd,
      },
    ],
    lastUpdatedAt: '2026-12-08T12:00:00Z',
    attribution: 'Powered by CoinGecko',
  }
}

const SAMPLE_PULSE: MarketPulseResponse = {
  fearAndGreed: { value: 12, label: 'extreme_fear', timestamp: 1796601600000 },
  trendingPools: [],
  updatedAt: '2026-12-08T12:00:00Z',
  attribution: 'Powered by CoinGecko',
}

const SAMPLE_NEWS: CryptoNewsItem[] = [
  {
    title: 'DEX volume spiked 14% across Solana pools',
    url: 'https://coingecko.com/news/sol-dex-spike',
    imageUrl: null,
    author: 'CoinGecko',
    postedAt: '2026-12-08T13:45:00Z',
    type: 'news',
    sourceName: 'CoinGecko News',
    relatedCoinIds: ['solana'],
  },
]

describe('notifications diff-engine & anti-spam', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('triggers caretaker-risk once for a new thin pool and re-triggers only on 50%+ liquidity drop', () => {
    const prevState = createDefaultAlertState(DAY_NOON_MS)
    const first = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState,
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(15_800),
      rentScan: null,
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: DAY_NOON_MS,
    })

    expect(first.emittedAlert?.channelId).toBe('caretaker-risk')
    expect(first.emittedAlert?.title).toContain('SMOG')
    expect(first.emittedAlert?.url).toContain('wally://portfolio?mint=')
    expect(first.nextState.knownRiskMints).toContain('SmogMint1111111111111111111111111111111111')

    // Small wobble after cooldown -> suppressed because already known and >50% of 15.8K remains
    const second = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: first.nextState,
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(12_000),
      rentScan: null,
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: DAY_NOON_MS + ALERT_COOLDOWN_MS.risk + 1_000,
    })
    expect(second.emittedAlert).toBeNull()

    // >50% collapse from 15,800 (down to 7,000) -> fires again
    const third = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: second.nextState,
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(7_000),
      rentScan: null,
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: DAY_NOON_MS + ALERT_COOLDOWN_MS.risk + 2_000,
    })
    expect(third.emittedAlert?.channelId).toBe('caretaker-risk')
  })

  it('prioritizes Risk > Rent > Bag Intel (single alert per wake)', () => {
    const res = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: createDefaultAlertState(DAY_NOON_MS),
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(15_800),
      rentScan: {
        emptyAccounts: [],
        emptyAccountCount: 7,
        reclaimableLamports: 14_000_000,
        reclaimableSol: 0.014,
      },
      marketPulse: SAMPLE_PULSE,
      articles: SAMPLE_NEWS,
      nowMs: DAY_NOON_MS,
    })

    expect(res.emittedAlert?.channelId).toBe('caretaker-risk')
    // News IDs are absorbed so they do not re-trigger blindly next wake unless unseen
    expect(res.nextState.lastSeenInsightIds).toContain('https://coingecko.com/news/sol-dex-spike')
  })

  it('triggers rent-found on new empty accounts and bag-intel on unseen matching CoinGecko news', () => {
    const cleanWallet = makeWallet(100_000)
    const rentRes = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: createDefaultAlertState(DAY_NOON_MS),
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: cleanWallet,
      rentScan: {
        emptyAccounts: [],
        emptyAccountCount: 5,
        reclaimableLamports: 10_000_000,
        reclaimableSol: 0.01,
      },
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: DAY_NOON_MS,
    })

    expect(rentRes.emittedAlert?.channelId).toBe('rent-found')
    expect(rentRes.emittedAlert?.url).toBe('wally://reclaim')

    const newsRes = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: rentRes.nextState,
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: cleanWallet,
      rentScan: {
        emptyAccounts: [],
        emptyAccountCount: 5,
        reclaimableLamports: 10_000_000,
        reclaimableSol: 0.01,
      },
      marketPulse: SAMPLE_PULSE,
      articles: SAMPLE_NEWS,
      nowMs: DAY_NOON_MS + 60_000,
    })

    expect(newsRes.emittedAlert?.channelId).toBe('bag-intel')
    expect(newsRes.emittedAlert?.url).toBe('wally://insights')
  })

  it('enforces Quiet Hours (23:00-08:00) and daily cap of 3 non-critical alerts', () => {
    expect(isWithinQuietHours(NIGHT_QUIET_MS, DEFAULT_ALERT_PREFS)).toBe(true)
    expect(isWithinQuietHours(DAY_NOON_MS, DEFAULT_ALERT_PREFS)).toBe(false)

    const quietRes = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: createDefaultAlertState(NIGHT_QUIET_MS),
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(100_000),
      rentScan: {
        emptyAccounts: [],
        emptyAccountCount: 3,
        reclaimableLamports: 6_000_000,
        reclaimableSol: 0.006,
      },
      marketPulse: SAMPLE_PULSE,
      articles: SAMPLE_NEWS,
      nowMs: NIGHT_QUIET_MS,
    })
    expect(quietRes.emittedAlert).toBeNull()
    expect(quietRes.suppressedReason).toContain('Quiet Hours')

    const cappedState = {
      ...createDefaultAlertState(DAY_NOON_MS),
      nonCriticalDailyCount: MAX_NON_CRITICAL_ALERTS_PER_DAY,
    }
    const cappedRes = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: cappedState,
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(100_000),
      rentScan: null,
      marketPulse: SAMPLE_PULSE,
      articles: SAMPLE_NEWS,
      nowMs: DAY_NOON_MS,
    })
    expect(cappedRes.emittedAlert).toBeNull()
    expect(cappedRes.suppressedReason).toContain('Daily cap reached')
  })

  it('resolves deep-link notification URLs, clears alert state cleanly on disconnect, and tracks streak on open', async () => {
    expect(resolveNotificationRoute('wally://reclaim')).toEqual({ pathname: '/reclaim' })
    expect(resolveNotificationRoute('wally://insights')).toEqual({ pathname: '/insights' })
    expect(resolveNotificationRoute('wally://portfolio?mint=ABC123')).toEqual({
      pathname: '/portfolio',
      params: { inspectMint: 'ABC123' },
    })
    expect(resolveNotificationRoute('wally://')).toEqual({ pathname: '/' })

    const opened = buildOpenedSnapshot({
      address: WALLET_ADDR,
      prevState: createDefaultAlertState(DAY_NOON_MS),
      walletSummary: makeWallet(15_800),
      rentScan: { emptyAccounts: [], emptyAccountCount: 2, reclaimableLamports: 4_000_000, reclaimableSol: 0.004 },
      articles: SAMPLE_NEWS,
      nowMs: DAY_NOON_MS,
    })
    await setAlertState(opened)
    expect((await getAlertState(DAY_NOON_MS)).knownRiskMints).toHaveLength(1)

    await wipeAlertState()
    expect(AsyncStorage.removeItem).toHaveBeenCalled()
    expect((await getAlertState(DAY_NOON_MS)).knownRiskMints).toEqual([])
  })

  it('preserves suppressed thin-pool, drawdown, and rent alerts until Quiet Hours / priority gates lift', () => {
    // Thin pool + new empty accounts appear during Quiet Hours
    const nightRes = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: createDefaultAlertState(NIGHT_QUIET_MS),
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(15_800),
      rentScan: {
        emptyAccounts: [],
        emptyAccountCount: 4,
        reclaimableLamports: 8_000_000,
        reclaimableSol: 0.008,
      },
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: NIGHT_QUIET_MS,
    })

    expect(nightRes.emittedAlert).toBeNull()
    expect(nightRes.suppressedReason).toContain('Quiet Hours')
    // Must NOT mark SMOG as already alerted or 4 accounts as already seen
    expect(nightRes.nextState.knownRiskMints).toEqual([])
    expect(nightRes.nextState.lastEmptyAccountCount).toBe(0)

    // Morning arrives: Risk fires first, Rent still stays pending
    const morningRisk = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: nightRes.nextState,
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(15_800),
      rentScan: {
        emptyAccounts: [],
        emptyAccountCount: 4,
        reclaimableLamports: 8_000_000,
        reclaimableSol: 0.008,
      },
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: DAY_NOON_MS,
    })

    expect(morningRisk.emittedAlert?.channelId).toBe('caretaker-risk')
    expect(morningRisk.nextState.knownRiskMints).toContain('SmogMint1111111111111111111111111111111111')
    expect(morningRisk.nextState.lastEmptyAccountCount).toBe(0)

    // Next wake: Rent fires now that Risk already fired
    const nextWakeRent = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: morningRisk.nextState,
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(15_800),
      rentScan: {
        emptyAccounts: [],
        emptyAccountCount: 4,
        reclaimableLamports: 8_000_000,
        reclaimableSol: 0.008,
      },
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: DAY_NOON_MS + 60_000,
    })

    expect(nextWakeRent.emittedAlert?.channelId).toBe('rent-found')
    expect(nextWakeRent.nextState.lastEmptyAccountCount).toBe(4)
  })

  it('flags drained $0 liquidity pools and omits Audit Token category on portfolio-wide drawdown alerts', () => {
    const drained = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: createDefaultAlertState(DAY_NOON_MS),
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(0),
      rentScan: null,
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: DAY_NOON_MS,
    })
    expect(drained.emittedAlert?.channelId).toBe('caretaker-risk')
    expect(drained.emittedAlert?.categoryId).toBe('caretaker-risk')
    expect(drained.emittedAlert?.body).toContain('$0 (drained)')

    const baseline = {
      ...createDefaultAlertState(DAY_NOON_MS),
      walletAddress: WALLET_ADDR,
      lastPortfolioUsd: 250,
      lastUnrealizedPnlUsd: 0,
    }
    const drawdownQuiet = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: baseline,
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(120_000, -50),
      rentScan: null,
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: NIGHT_QUIET_MS,
    })
    expect(drawdownQuiet.emittedAlert).toBeNull()
    expect(drawdownQuiet.nextState.lastUnrealizedPnlUsd).toBe(0)

    const drawdownMorning = evaluateAlertDiff({
      address: WALLET_ADDR,
      prevState: drawdownQuiet.nextState,
      prefs: DEFAULT_ALERT_PREFS,
      walletSummary: makeWallet(120_000, -50),
      rentScan: null,
      marketPulse: SAMPLE_PULSE,
      articles: [],
      nowMs: DAY_NOON_MS,
    })
    expect(drawdownMorning.emittedAlert?.channelId).toBe('caretaker-risk')
    expect(drawdownMorning.emittedAlert?.categoryId).toBeUndefined()
    expect(drawdownMorning.emittedAlert?.url).toBe('wally://portfolio')
  })

  it('enables Background Guard by default and serializes concurrent updateAlertState calls without clobbering fields', async () => {
    expect(DEFAULT_ALERT_PREFS.backgroundGuardEnabled).toBe(true)
    await wipeAlertState()
    await Promise.all([
      updateAlertState((prev) => ({ ...prev, streakDays: 4 }), DAY_NOON_MS),
      updateAlertState((prev) => ({ ...prev, lastEmptyAccountCount: 9 }), DAY_NOON_MS),
    ])
    const finalState = await getAlertState(DAY_NOON_MS)
    expect(finalState.streakDays).toBe(4)
    expect(finalState.lastEmptyAccountCount).toBe(9)
  })
})
