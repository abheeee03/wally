import { DeviceMotion, type DeviceMotionMeasurement } from 'expo-sensors'
import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import * as THREE from 'three'

export interface TiltTarget {
  x: number // pitch (up/down) in radians
  y: number // yaw/roll (left/right) in radians
}

export type WallyTiltAnimation = 'Wally_Tilt_Left' | 'Wally_Tilt_Right'
export type WallyMotionReaction = WallyTiltAnimation | 'Wally_Shake_Mad' | null

export interface UseGyroTiltOptions {
  maxAngle?: number // clamp limit in radians (default ~23 deg)
  sensitivity?: number // multiplier for tilt response
  intervalMs?: number // 16ms ≈ 60Hz
  enabled?: boolean // pause sensor subscription when false (e.g. screen blurred)
  onMotionReactionChange?: (reaction: WallyMotionReaction) => void
}

export const DEFAULT_TILT_MAX_ANGLE = 0.4
export const DEFAULT_TILT_SENSITIVITY = 0.6
export const DEFAULT_SENSOR_INTERVAL_MS = 16

export const BASELINE_SETTLE_MS = 120
export const SENSOR_WARMUP_MS = 450

export const TILT_REACTION_ENTER_RAD = 0.42 // ~24 deg true lateral roll from baseline
export const TILT_REACTION_EXIT_RAD = 0.24 // ~14 deg hysteresis release
export const TILT_HOLD_SAMPLES = 6 // ~96ms at 60Hz

export const SHAKE_ACCEL_THRESHOLD = 14.5 // m/s^2 linear acceleration (~1.48g)
export const SHAKE_ROTATION_RATE_THRESHOLD = 400 // deg/s fallback if acceleration unavailable
export const SHAKE_REQUIRED_IMPULSES = 3
export const SHAKE_MIN_PEAK_GAP_MS = 75
export const SHAKE_WINDOW_MS = 600
export const SHAKE_HOLD_MS = 1800

export interface MotionReactionState {
  activeTilt: WallyTiltAnimation | null
  leftStreak: number
  rightStreak: number
  firstImpulseAtMs: number
  lastImpulseAtMs: number
  impulseCount: number
  shakeUntilMs: number
  currentReaction: WallyMotionReaction
}

export function createMotionReactionState(): MotionReactionState {
  return {
    activeTilt: null,
    leftStreak: 0,
    rightStreak: 0,
    firstImpulseAtMs: 0,
    lastImpulseAtMs: 0,
    impulseCount: 0,
    shakeUntilMs: 0,
    currentReaction: null,
  }
}

/**
 * Projects Android/iOS Euler orientation `(beta, gamma)` onto true lateral roll
 * (`arcsin(cos(beta) * sin(gamma))`). Unlike raw `gamma = atan2(-R[6], R[8])`,
 * this does not amplify small hand tremors by 1/cos(pitch) when holding the phone upright.
 */
export function computeTrueRollAngle(beta: number, gamma: number): number {
  const lateralSin = THREE.MathUtils.clamp(Math.cos(beta) * Math.sin(gamma), -1, 1)
  return Math.asin(lateralSin)
}

export function computeTiltTarget(
  beta: number,
  gamma: number,
  baseline: { beta: number; roll: number },
  sensitivity: number,
  maxAngle: number,
): { target: TiltTarget; rawPitchDelta: number; rawRollDelta: number } {
  const rawPitchDelta = beta - baseline.beta
  const rawRollDelta = computeTrueRollAngle(beta, gamma) - baseline.roll
  const deltaPitch = rawPitchDelta * sensitivity
  const deltaRoll = rawRollDelta * sensitivity

  return {
    target: {
      x: THREE.MathUtils.clamp(deltaPitch, -maxAngle, maxAngle),
      y: THREE.MathUtils.clamp(deltaRoll, -maxAngle, maxAngle),
    },
    rawPitchDelta,
    rawRollDelta,
  }
}

function isShakeImpulse(data: DeviceMotionMeasurement): boolean {
  if (data.acceleration) {
    const { x, y, z } = data.acceleration
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false
    return Math.hypot(x, y, z) >= SHAKE_ACCEL_THRESHOLD
  }
  if (data.rotationRate) {
    const { alpha, beta, gamma } = data.rotationRate
    if (!Number.isFinite(alpha) || !Number.isFinite(beta) || !Number.isFinite(gamma)) return false
    return Math.hypot(alpha, beta, gamma) >= SHAKE_ROTATION_RATE_THRESHOLD
  }
  return false
}

/**
 * Advances tilt + shake reaction state for one DeviceMotion sample.
 * Shake takes priority over tilt; tilt uses hysteresis + brief hold to prevent jitter.
 */
export function evaluateMotionSample(
  state: MotionReactionState,
  data: DeviceMotionMeasurement,
  rawRollDelta: number,
  nowMs: number,
): WallyMotionReaction {
  if (isShakeImpulse(data)) {
    if (nowMs - state.lastImpulseAtMs >= SHAKE_MIN_PEAK_GAP_MS) {
      if (state.impulseCount >= 1 && nowMs - state.firstImpulseAtMs <= SHAKE_WINDOW_MS) {
        state.impulseCount += 1
        if (state.impulseCount >= SHAKE_REQUIRED_IMPULSES) {
          state.shakeUntilMs = nowMs + SHAKE_HOLD_MS
        }
      } else {
        state.firstImpulseAtMs = nowMs
        state.impulseCount = 1
      }
      state.lastImpulseAtMs = nowMs
    } else if (nowMs < state.shakeUntilMs) {
      state.shakeUntilMs = nowMs + SHAKE_HOLD_MS
    }
  }

  const isShaking = nowMs < state.shakeUntilMs

  if (state.activeTilt === 'Wally_Tilt_Right') {
    if (rawRollDelta <= -TILT_REACTION_ENTER_RAD) {
      state.activeTilt = null
      state.leftStreak = 1
      state.rightStreak = 0
    } else if (rawRollDelta < TILT_REACTION_EXIT_RAD) {
      state.activeTilt = null
      state.rightStreak = 0
    }
  } else if (state.activeTilt === 'Wally_Tilt_Left') {
    if (rawRollDelta >= TILT_REACTION_ENTER_RAD) {
      state.activeTilt = null
      state.rightStreak = 1
      state.leftStreak = 0
    } else if (rawRollDelta > -TILT_REACTION_EXIT_RAD) {
      state.activeTilt = null
      state.leftStreak = 0
    }
  } else if (!isShaking) {
    if (rawRollDelta >= TILT_REACTION_ENTER_RAD) {
      state.rightStreak += 1
      state.leftStreak = 0
      if (state.rightStreak >= TILT_HOLD_SAMPLES) {
        state.activeTilt = 'Wally_Tilt_Right'
      }
    } else if (rawRollDelta <= -TILT_REACTION_ENTER_RAD) {
      state.leftStreak += 1
      state.rightStreak = 0
      if (state.leftStreak >= TILT_HOLD_SAMPLES) {
        state.activeTilt = 'Wally_Tilt_Left'
      }
    } else {
      state.leftStreak = 0
      state.rightStreak = 0
    }
  }

  const nextReaction: WallyMotionReaction = isShaking ? 'Wally_Shake_Mad' : state.activeTilt
  state.currentReaction = nextReaction
  return nextReaction
}

export function useGyroTilt({
  maxAngle = DEFAULT_TILT_MAX_ANGLE,
  sensitivity = DEFAULT_TILT_SENSITIVITY,
  intervalMs = DEFAULT_SENSOR_INTERVAL_MS,
  enabled = true,
  onMotionReactionChange,
}: UseGyroTiltOptions = {}) {
  const targetRef = useRef<TiltTarget>({ x: 0, y: 0 })
  const baselineRef = useRef<{ beta: number; roll: number } | null>(null)
  const startedAtMsRef = useRef<number>(0)
  const reactionStateRef = useRef<MotionReactionState>(createMotionReactionState())
  const onReactionRef = useRef<UseGyroTiltOptions['onMotionReactionChange']>(onMotionReactionChange)

  useEffect(() => {
    onReactionRef.current = onMotionReactionChange
  }, [onMotionReactionChange])

  const resetReaction = useCallback(() => {
    const prev = reactionStateRef.current.currentReaction
    reactionStateRef.current = createMotionReactionState()
    if (prev !== null) {
      onReactionRef.current?.(null)
    }
  }, [])

  const recenter = useCallback(() => {
    baselineRef.current = null
    startedAtMsRef.current = Date.now()
    targetRef.current.x = 0
    targetRef.current.y = 0
    resetReaction()
  }, [resetReaction])

  useEffect(() => {
    let sub: ReturnType<typeof DeviceMotion.addListener> | null = null
    let isActiveSession = false

    const start = async () => {
      if (!enabled || isActiveSession) return
      isActiveSession = true

      try {
        const available = await DeviceMotion.isAvailableAsync()
        if (!available || !isActiveSession) return

        startedAtMsRef.current = Date.now()
        DeviceMotion.setUpdateInterval(intervalMs)
        sub = DeviceMotion.addListener((data: DeviceMotionMeasurement) => {
          if (!data.rotation) return
          const { beta, gamma } = data.rotation
          if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return

          const nowMs = Date.now()
          const elapsedSinceStart = nowMs - startedAtMsRef.current

          // Wait briefly for Android fused sensor startup transients to settle before locking baseline
          if (elapsedSinceStart < BASELINE_SETTLE_MS) {
            return
          }

          if (!baselineRef.current) {
            baselineRef.current = { beta, roll: computeTrueRollAngle(beta, gamma) }
          }

          const { target, rawRollDelta } = computeTiltTarget(beta, gamma, baselineRef.current, sensitivity, maxAngle)
          targetRef.current.x = target.x
          targetRef.current.y = target.y

          // Ignore startup sensor noise / skin-swipe motion during initial warmup window
          if (elapsedSinceStart < SENSOR_WARMUP_MS) {
            return
          }

          const prevReaction = reactionStateRef.current.currentReaction
          const nextReaction = evaluateMotionSample(reactionStateRef.current, data, rawRollDelta, nowMs)
          if (nextReaction !== prevReaction) {
            onReactionRef.current?.(nextReaction)
          }
        })
      } catch {
        isActiveSession = false
      }
    }

    const stop = () => {
      isActiveSession = false
      sub?.remove()
      sub = null
      targetRef.current.x = 0
      targetRef.current.y = 0
      resetReaction()
    }

    if (enabled && AppState.currentState === 'active') {
      recenter()
      void start()
    } else {
      stop()
    }

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && enabled) {
        recenter()
        void start()
      } else {
        stop()
      }
    })

    return () => {
      stop()
      appStateSub.remove()
    }
  }, [enabled, intervalMs, maxAngle, recenter, resetReaction, sensitivity])

  return { tiltRef: targetRef, recenter }
}
