import type { ImageSourcePropType } from 'react-native'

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
  { id: 'alert', label: 'Alert', image: wallyFaceWorried },
  { id: 'worried', label: 'Worried', image: wallyFaceWorried },
]

export const WALLY_POSE_IMAGES: Record<ResolvedWidgetPose, ImageSourcePropType> = {
  happy: wallyFaceHappy,
  celebrating: wallyFaceCelebrating,
  alert: wallyFaceWorried,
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

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

export interface WeeklyStreakDay {
  label: string
  checked: boolean
  isToday: boolean
}

function formatLocalDateKey(nowMs: number): string {
  const d = new Date(nowMs)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function buildWeeklyStreakDays(
  data: Pick<WidgetData, 'connected' | 'streakDays' | 'lastCheckInDateKey'>,
  nowMs: number = Date.now(),
): WeeklyStreakDay[] {
  const d = new Date(nowMs)
  const todayIdx = (d.getDay() + 6) % 7
  const streak = data.connected ? Math.max(0, Math.floor(data.streakDays ?? 1)) : 0

  if (streak === 0) {
    return WEEKDAY_LABELS.map((label, idx) => ({
      label,
      checked: false,
      isToday: idx === todayIdx,
    }))
  }

  const todayKey = formatLocalDateKey(nowMs)
  const yesterdayKey = formatLocalDateKey(nowMs - 86_400_000)

  let endIdx = todayIdx
  if (data.lastCheckInDateKey === yesterdayKey && data.lastCheckInDateKey !== todayKey) {
    endIdx = todayIdx - 1
  }

  const startIdx = endIdx >= 0 ? Math.max(0, endIdx - streak + 1) : 1

  return WEEKDAY_LABELS.map((label, idx) => ({
    label,
    checked: endIdx >= 0 && idx >= startIdx && idx <= endIdx,
    isToday: idx === todayIdx,
  }))
}

export function resolveWidgetHealthScore(
  data: Pick<WidgetData, 'connected' | 'healthScore' | 'poolSafe' | 'mood'>,
): number {
  if (!data.connected) return 28
  if (typeof data.healthScore === 'number' && Number.isFinite(data.healthScore)) {
    return Math.max(8, Math.min(100, Math.round(data.healthScore)))
  }
  if (!data.poolSafe || data.mood === 'worried') return 48
  if (data.mood === 'alert') return 68
  if (data.mood === 'celebrating') return 94
  return 82
}
