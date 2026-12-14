import type { ImageSourcePropType } from 'react-native'

import wallyFaceAlert from '@/assets/widget/wally-face-alert.png'
import wallyFaceCelebrating from '@/assets/widget/wally-face-celebrating.png'
import wallyFaceHappy from '@/assets/widget/wally-face-happy.png'
import wallyFaceWorried from '@/assets/widget/wally-face-worried.png'
import type { WallyMood } from '@/features/caretaker/types'
import type { WidgetData, WidgetWallyPose } from '@/features/widget/widget-storage'

export type ResolvedWidgetPose = Exclude<WidgetWallyPose, 'auto'>

export const WALLY_WIDGET_POSES: {
  id: WidgetWallyPose
  label: string
  image: ImageSourcePropType | null
}[] = [
  { id: 'auto', label: 'Auto Mood', image: null },
  { id: 'happy', label: 'Happy', image: wallyFaceHappy },
  { id: 'celebrating', label: 'Hyped', image: wallyFaceCelebrating },
  { id: 'alert', label: 'Alert', image: wallyFaceAlert },
  { id: 'worried', label: 'Worried', image: wallyFaceWorried },
]

export const WALLY_POSE_IMAGES: Record<ResolvedWidgetPose, ImageSourcePropType> = {
  happy: wallyFaceHappy,
  celebrating: wallyFaceCelebrating,
  alert: wallyFaceAlert,
  worried: wallyFaceWorried,
}

export function resolveWidgetPose(mood: WallyMood, preferredPose: WidgetWallyPose): ResolvedWidgetPose {
  if (preferredPose !== 'auto') {
    return preferredPose
  }
  switch (mood) {
    case 'celebrating':
      return 'celebrating'
    case 'alert':
      return 'alert'
    case 'worried':
      return 'worried'
    case 'sleeping':
    case 'happy':
    default:
      return 'happy'
  }
}

export function resolveWidgetShortMessage(data: WidgetData): string {
  if (!data.connected) {
    return 'Tap to wake Wally'
  }
  const explicit = data.shortMessage?.trim()
  if (explicit) {
    return explicit
  }
  if (data.trappedRentSol !== '—' && Number.parseFloat(data.trappedRentSol) > 0) {
    return `${data.trappedRentSol} SOL free to sweep`
  }
  if (!data.poolSafe) {
    return 'Thin pool detected · Audit bags'
  }
  if (data.mood === 'celebrating') {
    return 'Cleaned up! Easy SOL.'
  }
  if (data.mood === 'worried') {
    return 'Bags taking heat · Stay chill'
  }
  if (data.mood === 'alert') {
    return 'Market pulse shifting rn'
  }
  return 'Bags looking crispy'
}
