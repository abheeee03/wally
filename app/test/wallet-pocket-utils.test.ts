import { describe, expect, it } from 'vitest'

import {
  deriveWalletPocketPalette,
  formatCardDigits,
  formatPocketBalance,
  formatPocketPubkey,
  mixHex,
} from '@/features/wallet/ui/wallet-pocket-utils'

describe('wallet-pocket-utils', () => {
  it('blends hex colors accurately and handles invalid inputs safely', () => {
    expect(mixHex('#02a9ef', '#ffffff', 0)).toBe('#02a9ef')
    expect(mixHex('#02a9ef', '#ffffff', 1)).toBe('#ffffff')
    expect(mixHex('#000', '#fff', 0.5)).toBe('#808080')
    expect(mixHex('invalid', '#ffffff', 0)).toBe('#02a9ef')
  })

  it('derives an accent-based palette anchored on --accent', () => {
    const palette = deriveWalletPocketPalette('#02a9ef')
    expect(palette.pocketRim).toBe('#02a9ef')
    expect(palette.pocketBottom).toBe('#02a9ef')
    expect(palette.frontCardTop).not.toBe(palette.pocketTop)
  })

  it('formats pubkey and card digits for visible, hidden, and disconnected states', () => {
    const address = 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg'
    expect(formatPocketPubkey(address, false)).toBe('vine...KPTg')
    expect(formatPocketPubkey(address, true)).toBe('••••...••••')
    expect(formatPocketPubkey(null, false)).toBe('No Wallet')

    expect(formatCardDigits(address, false)).toBe('•••• •••• •••• KPTg')
    expect(formatCardDigits(address, true)).toBe('•••• •••• •••• ••••')
    expect(formatCardDigits(null, false)).toBe('•••• •••• •••• ----')
  })

  it('formats USD and SOL balances for visible, loading, hidden, and disconnected states', () => {
    expect(
      formatPocketBalance({
        amount: 25867.4,
        currency: 'USD',
        hasAddress: true,
        isHidden: false,
        isLoading: false,
      }),
    ).toBe('25,867.40')

    expect(
      formatPocketBalance({
        amount: 12.34567,
        currency: 'SOL',
        hasAddress: true,
        isHidden: false,
        isLoading: false,
      }),
    ).toBe('12.3457')

    expect(
      formatPocketBalance({
        amount: 25867.4,
        currency: 'USD',
        hasAddress: true,
        isHidden: true,
        isLoading: false,
      }),
    ).toBe('••••••')

    expect(
      formatPocketBalance({
        amount: null,
        currency: 'USD',
        hasAddress: true,
        isHidden: false,
        isLoading: true,
      }),
    ).toBe('--.--')

    expect(
      formatPocketBalance({
        amount: null,
        currency: 'USD',
        hasAddress: false,
        isHidden: false,
        isLoading: false,
      }),
    ).toBe('0.00')
  })
})
