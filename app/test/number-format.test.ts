import { describe, expect, it } from 'vitest'

import {
  resolveCompactUsdFlowProps,
  resolveLamportsSolFlowProps,
  resolvePercentFlowProps,
  resolveRelativeTimeParts,
  resolveSolFlowProps,
  resolveTokenPriceFlowProps,
  resolveUsdFlowProps,
  sanitizeFiniteNumber,
} from '@/lib/number-format'

describe('number-format', () => {
  it('sanitizes non-finite and negative zero numbers', () => {
    expect(sanitizeFiniteNumber(Number.NaN)).toBe(0)
    expect(sanitizeFiniteNumber(Number.POSITIVE_INFINITY)).toBe(0)
    expect(Object.is(sanitizeFiniteNumber(-0), 0)).toBe(true)
    expect(sanitizeFiniteNumber(42.5)).toBe(42.5)
  })

  it('resolves compact USD props for millions, thousands, and small amounts', () => {
    const million = resolveCompactUsdFlowProps(2_450_000)
    expect(million.value).toBeCloseTo(2.45)
    expect(million.suffix).toBe('M')
    expect(million.format).toMatchObject({ style: 'currency', currency: 'USD', minimumFractionDigits: 2 })

    const thousand = resolveCompactUsdFlowProps(-15_400, { signed: true })
    expect(thousand.value).toBeCloseTo(-15.4)
    expect(thousand.suffix).toBe('K')
    expect(thousand.format).toMatchObject({
      style: 'currency',
      currency: 'USD',
      signDisplay: 'always',
      minimumFractionDigits: 1,
    })

    const belowThresholdK = resolveCompactUsdFlowProps(5_200, { thresholdK: 10_000 })
    expect(belowThresholdK.value).toBe(5200)
    expect(belowThresholdK.suffix).toBe('')
  })

  it('resolves standard USD, token prices, percentages, and SOL amounts', () => {
    const usd = resolveUsdFlowProps(123.456, { signed: true })
    expect(usd.format).toMatchObject({
      style: 'currency',
      currency: 'USD',
      signDisplay: 'always',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })

    expect(resolveTokenPriceFlowProps(2.5).format.minimumFractionDigits).toBe(2)
    expect(resolveTokenPriceFlowProps(0.1234).format.minimumFractionDigits).toBe(4)
    expect(resolveTokenPriceFlowProps(0.000123).format.minimumFractionDigits).toBe(6)

    const pct = resolvePercentFlowProps(12.34, { decimals: 1, signed: true, suffix: '% (24h)' })
    expect(pct.value).toBe(12.34)
    expect(pct.suffix).toBe('% (24h)')
    expect(pct.format.signDisplay).toBe('always')

    const sol = resolveSolFlowProps(0.002039, { decimals: 4 })
    expect(sol.value).toBe(0.002039)
    expect(sol.suffix).toBe(' SOL')
    expect(sol.format.minimumFractionDigits).toBe(4)
  })

  it('resolves lamports to trimmed SOL decimals', () => {
    const whole = resolveLamportsSolFlowProps(3_000_000_000n)
    expect(whole.value).toBe(3)
    expect(whole.format.minimumFractionDigits).toBe(0)
    expect(whole.suffix).toBe(' SOL')

    const frac = resolveLamportsSolFlowProps(1_250_000_000n)
    expect(frac.value).toBe(1.25)
    expect(frac.format.minimumFractionDigits).toBe(2)
    expect(frac.suffix).toBe(' SOL')
  })

  it('resolves relative timestamps into animated numeric parts', () => {
    const now = 1_800_000_000_000
    expect(resolveRelativeTimeParts('invalid', now)).toEqual({ kind: 'label', text: 'Recent' })
    expect(resolveRelativeTimeParts(new Date(now - 20_000).toISOString(), now)).toEqual({
      kind: 'label',
      text: 'Just now',
    })
    expect(resolveRelativeTimeParts(new Date(now - 15 * 60_000).toISOString(), now)).toEqual({
      kind: 'animated',
      value: 15,
      suffix: 'm ago',
    })
    expect(resolveRelativeTimeParts(new Date(now - 5 * 3_600_000).toISOString(), now)).toEqual({
      kind: 'animated',
      value: 5,
      suffix: 'h ago',
    })
    expect(resolveRelativeTimeParts(new Date(now - 3 * 86_400_000).toISOString(), now)).toEqual({
      kind: 'animated',
      value: 3,
      suffix: 'd ago',
    })
  })
})
