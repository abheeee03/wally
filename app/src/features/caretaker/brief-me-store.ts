import { atom } from 'nanostores'

import type { WallyBriefReadout } from '@/features/caretaker/brief-me'

export const $latestBriefReadout = atom<WallyBriefReadout | null>(null)
export const $briefIndex = atom<number>(0)

export function setLatestBriefReadout(readout: WallyBriefReadout | null): void {
  $latestBriefReadout.set(readout)
}

export function advanceBriefIndex(): number {
  const next = $briefIndex.get() + 1
  $briefIndex.set(next)
  return next
}
