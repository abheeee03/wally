import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      store.set(key, value)
    }),
    removeItem: vi.fn(async (key: string) => {
      store.delete(key)
    }),
  },
}))

import {
  clearDialogueMemory,
  fmtSol,
  fmtSymbol,
  fmtTimeShort,
  fmtUsdCompact,
  getWallyMessagePool,
  getWallyProactiveMessage,
  getWallyReactionMessage,
  resetDialogueMemoryCache,
  type WallyDialogueContext,
} from '@/features/caretaker/wally-dialogue'

function baseContext(overrides: Partial<WallyDialogueContext> = {}): WallyDialogueContext {
  return {
    healthScore: 80,
    hotTrendingCount: 0,
    deadDustCount: 0,
    salvageDustCount: 0,
    reclaimableSol: 0,
    reclaimableCount: 0,
    fearGreed: 50,
    checkedInToday: true,
    hourOfDay: 14,
    opensLast10Min: 1,
    isSeekerVerified: false,
    isDemoMode: false,
    ...overrides,
  }
}

describe('wally-dialogue engine', () => {
  beforeEach(async () => {
    store.clear()
    resetDialogueMemoryCache()
    await clearDialogueMemory()
  })

  it('formats human-shorthand helpers cleanly', () => {
    expect(fmtUsdCompact(850)).toBe('$850')
    expect(fmtUsdCompact(14_283.49)).toBe('$14K')
    expect(fmtUsdCompact(1_200_000)).toBe('$1.2M')
    expect(fmtSol(0.024)).toBe('0.024')
    expect(fmtSol(0.5)).toBe('0.5')
    expect(fmtTimeShort(0)).toBe('midnight')
    expect(fmtTimeShort(3)).toBe('3am')
    expect(fmtSymbol('$XYZ')).toBe('$XYZ')
    expect(fmtSymbol('TWO')).toBe('$TWO')
  })

  it('1. healthScore: 95 (clean) returns hype flex text containing 95/100', () => {
    const msg = getWallyProactiveMessage(baseContext({ healthScore: 95 }))
    const text = msg.lines.join(' ')
    expect(text).toContain('95/100')
    expect(msg.expression).toBe('hyped')
  })

  it('2. healthScore: 28 + thin pool $XYZ ($12K liq) returns 2-beat cooked text with XYZ and $12K', () => {
    const msg = getWallyProactiveMessage(
      baseContext({
        healthScore: 28,
        worstThinPool: { symbol: '$XYZ', liquidityUsd: 12_000 },
      }),
    )
    const text = msg.lines.join(' ')
    expect(msg.lines.length).toBe(2)
    expect(text).toContain('XYZ')
    expect(text).toContain('$12K')
    expect(['roast', 'concerned']).toContain(msg.expression)
  })

  it('3. topTrending TWO +42% returns mover text containing TWO and +42%', () => {
    const msg = getWallyProactiveMessage(
      baseContext({
        healthScore: 70,
        topTrending: { symbol: 'TWO', change24h: 42, liquidityUsd: 80_000 },
      }),
    )
    const text = msg.lines.join(' ')
    expect(text).toContain('TWO')
    expect(text).toContain('+42%')
  })

  it('4. fearGreed: 12 returns Extreme Fear text and never mentions Greed', () => {
    const pool = getWallyMessagePool(
      baseContext({
        healthScore: 70,
        reclaimableCount: 1,
        fearGreed: 12,
      }),
      12,
    )
    const fgMsg = pool.find((m) => m.ruleId.startsWith('fg_'))
    expect(fgMsg).toBeDefined()
    const text = fgMsg!.lines.join(' ')
    expect(text).toContain('12')
    expect(text.toLowerCase()).toMatch(/fear|panic/)
    expect(text.toLowerCase()).not.toContain('extreme greed')
    expect(text.toLowerCase()).not.toContain('greedy')
  })

  it('5. fearGreed: 82 returns Extreme Greed text', () => {
    const pool = getWallyMessagePool(
      baseContext({
        healthScore: 70,
        reclaimableCount: 1,
        fearGreed: 82,
      }),
      12,
    )
    const fgMsg = pool.find((m) => m.ruleId === 'fg_extreme_greed')
    expect(fgMsg).toBeDefined()
    expect(fgMsg!.lines.join(' ')).toContain('82')
  })

  it('6. reclaimableSol: 0.032, reclaimableCount: 5 returns rent callout with 0.032 SOL and 5', () => {
    const msg = getWallyProactiveMessage(
      baseContext({
        healthScore: 75,
        reclaimableSol: 0.032,
        reclaimableCount: 5,
      }),
    )
    const text = msg.lines.join(' ')
    expect(text).toContain('0.032 SOL')
    expect(text).toContain('5')
  })

  it('7. 5 consecutive getWallyProactiveMessage calls with identical context produce varied ruleIds', () => {
    const ctx = baseContext({
      healthScore: 78,
      reclaimableSol: 0.025,
      reclaimableCount: 3,
      fearGreed: 20,
      checkedInToday: false,
      deadDustCount: 5,
    })
    const ruleIds = Array.from({ length: 5 }, () => getWallyProactiveMessage(ctx).ruleId)
    expect(new Set(ruleIds).size).toBeGreaterThan(1)
  })

  it('8. tap_spam, shake, and sweep_done triggers return matching reaction text and sfx', () => {
    const tapSpam = getWallyReactionMessage('tap_spam')
    expect(tapSpam.ruleId).toBe('reaction_tap_spam')
    expect(tapSpam.sfx).toBe('alert')
    expect(tapSpam.lines[0]?.length).toBeGreaterThan(0)

    const shake = getWallyReactionMessage('shake')
    expect(shake.ruleId).toBe('reaction_shake')
    expect(shake.sfx).toBe('alert')

    const sweep = getWallyReactionMessage('sweep_done', { reclaimableSol: 0.032, reclaimableCount: 5 })
    expect(sweep.ruleId).toBe('reaction_sweep_done')
    expect(sweep.sfx).toBe('celebrate')
    expect(sweep.lines.join(' ')).toContain('0.032 SOL')
  })
})
