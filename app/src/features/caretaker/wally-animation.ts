import type { DialogueChipKind, WallyMood } from '@/features/caretaker/types'
import { WALLY_DIALOGUE } from '@/features/caretaker/wally-dialogue'

export const WALLY_ANIMATION_NAMES = [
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

export type WallyAnimationName = (typeof WALLY_ANIMATION_NAMES)[number]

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

export function shouldShowBattery(animation: WallyAnimationName): boolean {
  return animation === 'Sleep' || animation === 'WakeUp'
}

export function shouldShowCharger(animation: WallyAnimationName): boolean {
  return animation === 'Sleep' || animation === 'WakeUp'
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
    return 'Wave'
  }

  if (isScanningOrLoading) {
    return activeChip === 'scan_rent' ? 'Walk' : 'Idle'
  }

  if (activeChip === 'scan_rent') {
    return hasRentClaimable ? 'Surprised' : 'Wink'
  }

  if (activeChip === 'market_pulse') {
    return isExtremeFear ? 'Surprised' : 'Idle'
  }

  if (activeChip === 'check_health') {
    if (healthScore < 40) return 'Angry'
    if (healthScore < 60) return 'Sad'
    return 'Happy'
  }

  switch (mood) {
    case 'worried':
      return healthScore < 40 ? 'Angry' : 'Sad'
    case 'alert':
      return 'Surprised'
    case 'sleeping':
      return 'Sleep'
    case 'happy':
      return 'Happy'
    default:
      return 'Idle'
  }
}

export function pickReactionAnimation(tapCount: number): WallyAnimationName {
  const reactions: WallyAnimationName[] = ['Wink', 'Wave', 'Happy']
  return reactions[Math.abs(tapCount) % reactions.length]!
}
