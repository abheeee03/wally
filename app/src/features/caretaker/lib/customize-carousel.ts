import type { WallySkinId } from '@/features/caretaker/wally-appearance'

export const CAROUSEL_ITEM_STRIDE = 128
export const CAROUSEL_SNAP_SPRING = { damping: 18, mass: 1, stiffness: 130 } as const
export const CAROUSEL_PAN_REACH = 1
export const CAROUSEL_PAN_RESIST = 6
export const CAROUSEL_FLING_PROJECTION_S = 0.18

export function wrapCarouselIndex(slot: number, total: number): number {
  'worklet'
  if (total <= 0) return 0
  return ((slot % total) + total) % total
}

/**
 * Signed distance from `offset` to `index` in slots wrapped to [-total/2, total/2).
 */
export function cyclicCarouselDelta(index: number, offset: number, total: number): number {
  'worklet'
  if (total <= 0) return 0
  const half = total / 2
  let delta = (((index - offset) % total) + total) % total
  if (delta >= half) delta -= total
  return delta
}

export interface SkinEditorialSpec {
  heroWord: string
  tailWord: string
  chips: readonly [string, string, string]
  auraHex: string
  boxTintLight: string
  boxTintDark: string
}

export const SKIN_EDITORIAL_SPECS: Record<WallySkinId, SkinEditorialSpec> = {
  'bumblebee-pop': {
    heroWord: 'BUMBLE',
    tailWord: 'POP',
    chips: ['CLASSIC', 'WARM GOLD', 'PURE WHITE'],
    auraHex: '#FFD43B',
    boxTintLight: '#FEF6D8',
    boxTintDark: '#292212',
  },
  'arctic-bot': {
    heroWord: 'ARCTIC',
    tailWord: 'BOT',
    chips: ['CLASSIC', 'PEARL SHELL', 'ICE CYAN'],
    auraHex: '#02A9EF',
    boxTintLight: '#E3F5FE',
    boxTintDark: '#132431',
  },
  'cobalt-minimal': {
    heroWord: 'COBALT',
    tailWord: 'MINIMAL',
    chips: ['CLASSIC', 'ROYAL BLUE', 'SNOW VISOR'],
    auraHex: '#2563EB',
    boxTintLight: '#E8F0FE',
    boxTintDark: '#152038',
  },
  'midnight-panda': {
    heroWord: 'MIDNIGHT',
    tailWord: 'PANDA',
    chips: ['CLASSIC', 'DARK SLATE', 'CRISP SNOW'],
    auraHex: '#64748B',
    boxTintLight: '#ECEFF4',
    boxTintDark: '#1C222D',
  },
  arc: {
    heroWord: 'ARC',
    tailWord: 'SEEKER',
    chips: ['SEEKER', 'CARBON ARMOR', 'BRASS & CYAN'],
    auraHex: '#C855FF',
    boxTintLight: '#F2E7FE',
    boxTintDark: '#251833',
  },
  greeny: {
    heroWord: 'GREENY',
    tailWord: 'EDITION',
    chips: ['PREMIUM', 'GOLD CRESTS', 'LIME CORE'],
    auraHex: '#58C43A',
    boxTintLight: '#E9FBE6',
    boxTintDark: '#162A19',
  },
}

/**
 * Tints the host light/dark background subtly with each skin's aura hue
 * so the stage feels lit by the active bot while staying cohesive with Wally's theme.
 */
export function groundTintForSkin(auraHex: string, isDark: boolean): string {
  const clean = auraHex.replace('#', '')
  const value = Number.parseInt(clean, 16)
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255

  const baseR = isDark ? 15 : 236
  const baseG = isDark ? 15 : 236
  const baseB = isDark ? 15 : 236

  const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  const reach = isDark ? 0.24 * (1 - luma * 0.45) : 0.22 * (1 - luma * 0.25)

  const mix = (channel: number, base: number) =>
    Math.round(Math.max(0, Math.min(255, base + (channel - base) * reach)))

  return `#${[mix(r, baseR), mix(g, baseG), mix(b, baseB)]
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`
}
