import type { DialogueChipKind, WallyMood } from '@/features/caretaker/types'
import { WALLY_DIALOGUE } from '@/features/caretaker/wally-dialogue'

export const WALLY_PIXEL_ANIMATION_NAMES = [
  'Wally_Idle',
  'Wally_Hello',
  'Wally_Tilt_Right',
  'Wally_Tilt_Left',
  'Wally_Shake_Mad',
  'Mixamo_Happy_Idle',
  'Mixamo_Acknowledging',
  'Mixamo_Excited',
  'Mixamo_Breakdance_Ready',
  'Mixamo_Silly_Dancing',
  'Mixamo_Twist_Dance',
  'Mixamo_Hook_Punch',
  'Mixamo_Nervously_Look_Around',
  'Mixamo_Sad_Idle',
] as const

export const WALLY_LEGACY_ANIMATION_NAMES = [
  'Idle',
  'Happy',
  'Surprised',
  'Wink',
  'Wave',
  'Walk',
  'Bored',
  'Sad',
  'Angry',
  'Sleep',
  'WakeUp',
  'Blink',
] as const

export const WALLY_ANIMATION_NAMES = [...WALLY_LEGACY_ANIMATION_NAMES, ...WALLY_PIXEL_ANIMATION_NAMES] as const

export type WallyAnimationName = (typeof WALLY_ANIMATION_NAMES)[number]

const PIXEL_CLIP_PREFIXES = ['Mixamo_', 'Wally_'] as const

export function isPixelClip(clipName: string): boolean {
  return PIXEL_CLIP_PREFIXES.some((prefix) => clipName.startsWith(prefix))
}

export function formatAnimationLabel(name: WallyAnimationName): string {
  return name.replace(/^(Mixamo_|Wally_)/, '').replace(/_/g, ' ')
}

export const EXPRESSIONS_WITH_MOUTH = new Set<WallyAnimationName>([
  'Happy',
  'Surprised',
  'Wink',
  'Wave',
  'Sad',
  'Angry',
])

export const EXPRESSIONS_WITH_TEARS = new Set<WallyAnimationName>(['Sad'])

export function shouldShowMouth(animation: WallyAnimationName): boolean {
  return EXPRESSIONS_WITH_MOUTH.has(animation)
}

export function shouldShowTears(animation: WallyAnimationName): boolean {
  return EXPRESSIONS_WITH_TEARS.has(animation)
}

export function shouldShowBattery(_animation: WallyAnimationName): boolean {
  return false
}

export function shouldShowCharger(_animation: WallyAnimationName): boolean {
  return false
}

export function getTapQuip(tapCount: number): { headline: string; message: string } {
  const quips = WALLY_DIALOGUE.petted
  const index = Math.abs(tapCount) % quips.length
  return {
    headline: 'Wally says hi!',
    message: quips[index]!,
  }
}

export function resolveWallyAnimation(options: {
  mood: WallyMood
  healthScore: number
  isScanningOrLoading: boolean
  activeChip: DialogueChipKind | null
  hasRentClaimable?: boolean
  isExtremeFear?: boolean
}): WallyAnimationName {
  const { mood, healthScore, isScanningOrLoading, activeChip, hasRentClaimable, isExtremeFear } = options

  if (mood === 'celebrating') {
    return 'Mixamo_Excited'
  }

  if (isScanningOrLoading) {
    return activeChip === 'scan_rent' ? 'Mixamo_Nervously_Look_Around' : 'Wally_Idle'
  }

  if (activeChip === 'scan_rent') {
    return hasRentClaimable ? 'Mixamo_Excited' : 'Mixamo_Acknowledging'
  }

  if (activeChip === 'market_pulse') {
    return isExtremeFear ? 'Mixamo_Nervously_Look_Around' : 'Wally_Idle'
  }

  if (activeChip === 'check_health') {
    if (healthScore < 40) return 'Mixamo_Hook_Punch'
    if (healthScore < 60) return 'Mixamo_Sad_Idle'
    return 'Mixamo_Happy_Idle'
  }

  switch (mood) {
    case 'worried':
      return healthScore < 40 ? 'Mixamo_Hook_Punch' : 'Mixamo_Sad_Idle'
    case 'alert':
      return 'Mixamo_Nervously_Look_Around'
    case 'sleeping':
      return 'Wally_Idle'
    case 'happy':
      return 'Mixamo_Happy_Idle'
    default:
      return 'Wally_Idle'
  }
}

export function pickReactionAnimation(tapCount: number): WallyAnimationName {
  const reactions: WallyAnimationName[] = ['Wally_Hello', 'Idle']
  return reactions[Math.abs(tapCount) % reactions.length]!
}

const COMPANION_TAP_REACTIONS: readonly WallyAnimationName[] = [
  'Wally_Hello',
  'Mixamo_Acknowledging',
  'Happy',
  'Mixamo_Happy_Idle',
  'Wink',
  'Mixamo_Excited',
]

export function pickCompanionTapReaction(tapCount: number): WallyAnimationName {
  return COMPANION_TAP_REACTIONS[Math.abs(tapCount) % COMPANION_TAP_REACTIONS.length]!
}
