import { atom } from 'nanostores'

import { HEALTH_THRESHOLDS } from '@/constants/thresholds'

export const $isCelebrating = atom<boolean>(false)

let celebrationTimer: ReturnType<typeof setTimeout> | null = null

export function triggerCelebration(durationMs: number = HEALTH_THRESHOLDS.CELEBRATION_DURATION_MS): void {
  if (celebrationTimer) {
    clearTimeout(celebrationTimer)
  }
  $isCelebrating.set(true)
  celebrationTimer = setTimeout(() => {
    $isCelebrating.set(false)
    celebrationTimer = null
  }, durationMs)
}
