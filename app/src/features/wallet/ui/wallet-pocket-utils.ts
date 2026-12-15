import { ellipsify } from '@/features/wallet/util/ellipsify'

export type WalletPocketCurrency = 'USD' | 'SOL'

const DEFAULT_ACCENT_HEX = '#02a9ef'

function normalizeHex(hex: string): string | null {
  const cleaned = hex.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned
  }
  return null
}

/**
 * Blends two 6-digit or 3-digit hex colors by `ratio` in [0, 1] (0 = hexA, 1 = hexB).
 */
export function mixHex(hexA: string, hexB: string, ratio: number): string {
  const normA = normalizeHex(hexA) ?? normalizeHex(DEFAULT_ACCENT_HEX)!
  const normB = normalizeHex(hexB) ?? normalizeHex(DEFAULT_ACCENT_HEX)!
  const t = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0))

  const rA = Number.parseInt(normA.slice(0, 2), 16)
  const gA = Number.parseInt(normA.slice(2, 4), 16)
  const bA = Number.parseInt(normA.slice(4, 6), 16)

  const rB = Number.parseInt(normB.slice(0, 2), 16)
  const gB = Number.parseInt(normB.slice(2, 4), 16)
  const bB = Number.parseInt(normB.slice(4, 6), 16)

  const r = Math.round(rA + (rB - rA) * t)
  const g = Math.round(gA + (gB - gA) * t)
  const b = Math.round(bA + (bB - bA) * t)

  const toHex = (v: number) => v.toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export interface WalletPocketPalette {
  backCardTop: string
  backCardBottom: string
  frontCardTop: string
  frontCardMid: string
  frontCardBottom: string
  pocketRim: string
  pocketTop: string
  pocketMid: string
  pocketBottom: string
  shadowColor: string
}

export function deriveWalletPocketPalette(accentHex: string): WalletPocketPalette {
  const base = normalizeHex(accentHex) ? `#${normalizeHex(accentHex)}` : DEFAULT_ACCENT_HEX

  return {
    backCardTop: mixHex(base, '#0A2540', 0.35),
    backCardBottom: mixHex(base, '#0A2540', 0.52),
    frontCardTop: mixHex(base, '#FFFFFF', 0.24),
    frontCardMid: mixHex(base, '#FFFFFF', 0.08),
    frontCardBottom: mixHex(base, '#023E66', 0.16),
    pocketRim: base,
    pocketTop: mixHex(base, '#022B4A', 0.44),
    pocketMid: mixHex(base, '#022B4A', 0.2),
    pocketBottom: base,
    shadowColor: mixHex(base, '#022B4A', 0.35),
  }
}

export function formatPocketPubkey(address: string | null, isHidden: boolean): string {
  if (isHidden) return '••••...••••'
  if (!address) return 'No Wallet'
  return ellipsify(address, 4)
}

export function formatCardDigits(address: string | null, isHidden: boolean): string {
  if (isHidden) return '•••• •••• •••• ••••'
  if (!address) return '•••• •••• •••• ----'
  const last4 = address.slice(-4)
  return `•••• •••• •••• ${last4}`
}

export function formatPocketBalance(options: {
  amount: number | null
  currency: WalletPocketCurrency
  hasAddress: boolean
  isHidden: boolean
  isLoading: boolean
}): string {
  const { amount, currency, hasAddress, isHidden, isLoading } = options
  if (isHidden) return '••••••'
  if (!hasAddress) return '0.00'
  if (isLoading && amount === null) return '--.--'

  const safe = amount !== null && Number.isFinite(amount) ? Math.max(0, amount) : 0
  if (currency === 'SOL') {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(safe)
  }

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe)
}
