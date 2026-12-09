import { useAudioPlayer } from 'expo-audio'
import * as Haptics from 'expo-haptics'
import { useCallback } from 'react'

import celebrateSound from '@/assets/sounds/celebrate.wav'
import chirpSound from '@/assets/sounds/chirp.wav'
import tapSound from '@/assets/sounds/tap.wav'
import type { WallyMood } from '@/features/caretaker/types'

export function triggerTapHaptic(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
}

export function triggerChipHaptic(): void {
  void Haptics.selectionAsync().catch(() => {})
}

export function triggerMoodHaptic(mood: WallyMood): void {
  if (mood === 'celebrating') {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
  } else if (mood === 'worried') {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
  } else if (mood === 'alert') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
  }
}

export function useWallyAudio() {
  const tapPlayer = useAudioPlayer(tapSound)
  const celebratePlayer = useAudioPlayer(celebrateSound)
  const chirpPlayer = useAudioPlayer(chirpSound)

  const playTapSound = useCallback(() => {
    try {
      void tapPlayer
        .seekTo(0)
        .then(() => tapPlayer.play())
        .catch(() => {})
    } catch {
      // Ignore audio errors on headless/muted devices
    }
  }, [tapPlayer])

  const playCelebrateSound = useCallback(() => {
    try {
      void celebratePlayer
        .seekTo(0)
        .then(() => celebratePlayer.play())
        .catch(() => {})
    } catch {
      // Ignore audio errors on headless/muted devices
    }
  }, [celebratePlayer])

  const playChirpSound = useCallback(() => {
    try {
      void chirpPlayer
        .seekTo(0)
        .then(() => chirpPlayer.play())
        .catch(() => {})
    } catch {
      // Ignore audio errors on headless/muted devices
    }
  }, [chirpPlayer])

  return { playTapSound, playCelebrateSound, playChirpSound }
}
