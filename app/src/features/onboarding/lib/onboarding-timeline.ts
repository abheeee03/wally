export const ONBOARDING_FPS = 30
export const ONBOARDING_TOTAL_FRAMES = 290

export const ONBOARDING_ACT_TIMINGS = {
  chargingEnd: 101 / ONBOARDING_FPS,
  shatterStart: 102 / ONBOARDING_FPS,
  heroStart: 168 / ONBOARDING_FPS,
  signInStart: 222 / ONBOARDING_FPS,
  /** Frame 232 (7.73s): Px_Eyes_Happy turns on and Wally begins the Hi wave. */
  waveHiStart: 232 / ONBOARDING_FPS,
  /** After waving "Hey, I'm Wally", transition to "Connect wallet to continue" and push up the modal. */
  connectPromptStart: 9.05,
  loopStart: 244 / ONBOARDING_FPS,
  loopEnd: 289 / ONBOARDING_FPS,
  totalDuration: ONBOARDING_TOTAL_FRAMES / ONBOARDING_FPS,
} as const

export type OnboardingAct = 1 | 2 | 3 | 4
export type OnboardingStage = 'intro' | 'hi' | 'connect'

/** Negative viewOffsetY shifts the 3D scene slightly down so upper headlines never overlap the chamber. */
export const BASE_CAMERA_SHIFT_RATIO = -0.025
export const FINAL_CAMERA_SHIFT_RATIO = -0.05

/**
 * Maps monotonically increasing playback elapsed time (seconds) into the GLB clip timeline,
 * playing Acts 1-4 sequentially and then looping seamlessly across frames 244-289 (8.13s-9.63s).
 */
export function resolveOnboardingTimelineTime(elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) {
    return 0
  }

  const { loopStart, loopEnd } = ONBOARDING_ACT_TIMINGS
  if (elapsedSeconds < loopEnd) {
    return elapsedSeconds
  }

  const loopDuration = loopEnd - loopStart
  return loopStart + ((elapsedSeconds - loopStart) % loopDuration)
}

export function resolveOnboardingAct(elapsedSeconds: number): OnboardingAct {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < ONBOARDING_ACT_TIMINGS.shatterStart) {
    return 1
  }
  if (elapsedSeconds < ONBOARDING_ACT_TIMINGS.heroStart) {
    return 2
  }
  if (elapsedSeconds < ONBOARDING_ACT_TIMINGS.signInStart) {
    return 3
  }
  return 4
}

export function resolveOnboardingStage(elapsedSeconds: number): OnboardingStage {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < ONBOARDING_ACT_TIMINGS.waveHiStart) {
    return 'intro'
  }
  if (elapsedSeconds < ONBOARDING_ACT_TIMINGS.connectPromptStart) {
    return 'hi'
  }
  return 'connect'
}

/**
 * Computes a smooth camera vertical view-offset ratio so the chamber & Wally sit cleanly below
 * the upper headline ("Hey, I'm Wally" -> "Connect wallet to continue") and above the bottom card.
 */
export function resolveCameraShiftRatio(elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= ONBOARDING_ACT_TIMINGS.signInStart) {
    return BASE_CAMERA_SHIFT_RATIO
  }
  const shiftDuration = 0.85
  const t = Math.min(1, (elapsedSeconds - ONBOARDING_ACT_TIMINGS.signInStart) / shiftDuration)
  const smooth = t * t * (3 - 2 * t)
  return BASE_CAMERA_SHIFT_RATIO + (FINAL_CAMERA_SHIFT_RATIO - BASE_CAMERA_SHIFT_RATIO) * smooth
}

/**
 * Keeps horizontal FOV at least as wide as the authored 9:16 Blender camera on narrower screens
 * while preserving the vertical FOV on wider screens.
 */
export function computeOnboardingCameraFov(baseVerticalFovDeg: number, aspect: number): number {
  const authoredAspect = 9 / 16
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= authoredAspect) {
    return baseVerticalFovDeg
  }
  const halfFovRad = (baseVerticalFovDeg * Math.PI) / 360
  const adjustedHalfTan = Math.tan(halfFovRad) * (authoredAspect / aspect)
  return (Math.atan(adjustedHalfTan) * 360) / Math.PI
}
