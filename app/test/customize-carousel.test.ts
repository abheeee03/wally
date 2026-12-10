import { describe, expect, it, vi } from 'vitest'

vi.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: () => undefined,
    set: () => {},
  }),
}))

import {
  cyclicCarouselDelta,
  groundTintForSkin,
  SKIN_EDITORIAL_SPECS,
  wrapCarouselIndex,
} from '@/features/caretaker/lib/customize-carousel'
import { WALLY_SKIN_OPTIONS } from '@/features/caretaker/wally-appearance'

describe('customize-carousel', () => {
  it('wraps negative and overflow carousel indices cleanly', () => {
    expect(wrapCarouselIndex(0, 8)).toBe(0)
    expect(wrapCarouselIndex(8, 8)).toBe(0)
    expect(wrapCarouselIndex(-1, 8)).toBe(7)
    expect(wrapCarouselIndex(11, 8)).toBe(3)
    expect(wrapCarouselIndex(3, 0)).toBe(0)
  })

  it('computes shortest-arc signed cyclic delta across loop boundary', () => {
    expect(cyclicCarouselDelta(7, 0, 8)).toBe(-1)
    expect(cyclicCarouselDelta(0, 7, 8)).toBe(1)
    expect(cyclicCarouselDelta(3, 1, 8)).toBe(2)
    expect(cyclicCarouselDelta(4, 0, 8)).toBe(-4)
  })

  it('provides editorial specs and subtle light/dark ground tints for every skin', () => {
    for (const option of WALLY_SKIN_OPTIONS) {
      const spec = SKIN_EDITORIAL_SPECS[option.id]
      expect(spec).toBeDefined()
      expect(spec.chips).toHaveLength(3)
      expect(groundTintForSkin(spec.auraHex, false)).toMatch(/^#[0-9a-f]{6}$/)
      expect(groundTintForSkin(spec.auraHex, true)).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})
