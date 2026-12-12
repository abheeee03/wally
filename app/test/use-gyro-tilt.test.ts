import type { DeviceMotionMeasurement } from 'expo-sensors'
import { describe, expect, it, vi } from 'vitest'

vi.mock('expo-sensors', () => ({
  DeviceMotion: {
    isAvailableAsync: vi.fn(),
    setUpdateInterval: vi.fn(),
    addListener: vi.fn(),
  },
}))

vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: vi.fn(() => ({ remove: vi.fn() })),
  },
}))

import {
  computeTiltTarget,
  computeTrueRollAngle,
  createMotionReactionState,
  evaluateMotionSample,
  SHAKE_ACCEL_THRESHOLD,
  SHAKE_HOLD_MS,
  SHAKE_ROTATION_RATE_THRESHOLD,
  TILT_HOLD_SAMPLES,
  TILT_REACTION_ENTER_RAD,
  TILT_REACTION_EXIT_RAD,
} from '@/hooks/useGyroTilt'

function makeMeasurement(
  overrides: {
    beta?: number
    gamma?: number
    ax?: number
    ay?: number
    az?: number
    omitAccel?: boolean
    rotAlpha?: number
    rotBeta?: number
    rotGamma?: number
  } = {},
): DeviceMotionMeasurement {
  return {
    acceleration: overrides.omitAccel
      ? null
      : {
          x: overrides.ax ?? 0,
          y: overrides.ay ?? 0,
          z: overrides.az ?? 0,
          timestamp: 0,
        },
    accelerationIncludingGravity: { x: 0, y: -9.8, z: 0, timestamp: 0 },
    rotation: {
      alpha: 0,
      beta: overrides.beta ?? 0.9,
      gamma: overrides.gamma ?? 0,
      timestamp: 0,
    },
    rotationRate: {
      alpha: overrides.rotAlpha ?? 0,
      beta: overrides.rotBeta ?? 0,
      gamma: overrides.rotGamma ?? 0,
      timestamp: 0,
    },
    interval: 16,
    orientation: 0,
  }
}

describe('useGyroTilt math & motion reaction detector', () => {
  it('computes baseline-relative tilt targets and clamps to +/-maxAngle', () => {
    const baseline = { beta: 1.0, roll: computeTrueRollAngle(1.0, 0.1) }

    const centered = computeTiltTarget(1.0, 0.1, baseline, 0.6, 0.4)
    expect(centered.target.x).toBeCloseTo(0, 6)
    expect(centered.target.y).toBeCloseTo(0, 6)

    const extreme = computeTiltTarget(1.5, -1.2, { beta: 0.2, roll: computeTrueRollAngle(0.2, 0.1) }, 0.6, 0.4)
    expect(extreme.target.x).toBe(0.4)
    expect(extreme.target.y).toBeLessThan(0)

    const extremeRoll = computeTiltTarget(0.2, -1.2, { beta: 0.2, roll: 0.1 }, 0.6, 0.4)
    expect(extremeRoll.target.y).toBe(-0.4)
  })

  it('prevents upright gimbal-lock amplification on gamma when holding phone nearly vertical', () => {
    // At ~87 deg upright (cos(beta) ~= 0.052), Android atan2 roll gamma can read ~0.78 rad (45 deg)
    // for just ~2 deg of actual lateral tilt. True roll projection keeps it near ~0.037 rad!
    const trueRoll = computeTrueRollAngle(1.518, 0.78)
    expect(Math.abs(trueRoll)).toBeLessThan(0.05)

    // Continuous across gamma = PI - 0.3 vs 0.3 at flat beta = 0
    expect(computeTrueRollAngle(0, 0.3)).toBeCloseTo(0.3, 6)
    expect(computeTrueRollAngle(0, Math.PI - 0.3)).toBeCloseTo(0.3, 6)
    expect(computeTrueRollAngle(0, -Math.PI + 0.3)).toBeCloseTo(-0.3, 6)
  })

  it('triggers Wally_Tilt_Right / Wally_Tilt_Left after sustained tilt and uses hysteresis on release', () => {
    const state = createMotionReactionState()
    const calm = makeMeasurement()

    // Fewer than TILT_HOLD_SAMPLES stays neutral
    for (let i = 0; i < TILT_HOLD_SAMPLES - 1; i++) {
      expect(evaluateMotionSample(state, calm, TILT_REACTION_ENTER_RAD + 0.05, i * 16)).toBeNull()
    }

    // Reaches hold count -> triggers Wally_Tilt_Right
    expect(evaluateMotionSample(state, calm, TILT_REACTION_ENTER_RAD + 0.05, 120)).toBe('Wally_Tilt_Right')

    // Stays active inside hysteresis band [EXIT, ENTER]
    expect(evaluateMotionSample(state, calm, TILT_REACTION_EXIT_RAD + 0.02, 136)).toBe('Wally_Tilt_Right')

    // Releases below EXIT threshold
    expect(evaluateMotionSample(state, calm, TILT_REACTION_EXIT_RAD - 0.02, 152)).toBeNull()

    // Tilting left triggers Wally_Tilt_Left
    for (let i = 0; i < TILT_HOLD_SAMPLES; i++) {
      evaluateMotionSample(state, calm, -(TILT_REACTION_ENTER_RAD + 0.05), 200 + i * 16)
    }
    expect(state.currentReaction).toBe('Wally_Tilt_Left')
  })

  it('requires 3 distinct shake impulses above threshold to trigger Wally_Shake_Mad', () => {
    const state = createMotionReactionState()
    const impulsePos = makeMeasurement({ ax: SHAKE_ACCEL_THRESHOLD + 1, ay: 0, az: 0 })
    const impulseNeg = makeMeasurement({ ax: -(SHAKE_ACCEL_THRESHOLD + 2), ay: 2, az: 0 })
    const calm = makeMeasurement()

    // 1 or 2 bumps do not trigger mad shake
    expect(evaluateMotionSample(state, impulsePos, 0, 1000)).toBeNull()
    expect(evaluateMotionSample(state, calm, 0, 1050)).toBeNull()
    expect(evaluateMotionSample(state, impulseNeg, 0, 1100)).toBeNull()

    // 3rd impulse within 600ms (>= 75ms after 2nd) triggers Wally_Shake_Mad
    expect(evaluateMotionSample(state, impulsePos, 0, 1200)).toBe('Wally_Shake_Mad')

    // Remains active while within SHAKE_HOLD_MS even if acceleration settles
    expect(evaluateMotionSample(state, calm, 0, 1200 + SHAKE_HOLD_MS - 100)).toBe('Wally_Shake_Mad')

    // Shake overrides tilt while active
    expect(evaluateMotionSample(state, calm, TILT_REACTION_ENTER_RAD + 0.2, 1200 + SHAKE_HOLD_MS - 50)).toBe(
      'Wally_Shake_Mad',
    )

    // Clears after SHAKE_HOLD_MS
    expect(evaluateMotionSample(state, calm, 0, 1200 + SHAKE_HOLD_MS + 10)).toBeNull()
  })

  it('falls back to rotationRate for shake detection when linear acceleration is unavailable', () => {
    const state = createMotionReactionState()
    const fastTwist = makeMeasurement({ omitAccel: true, rotAlpha: SHAKE_ROTATION_RATE_THRESHOLD + 30 })

    expect(evaluateMotionSample(state, fastTwist, 0, 100)).toBeNull()
    expect(evaluateMotionSample(state, fastTwist, 0, 200)).toBeNull()
    expect(evaluateMotionSample(state, fastTwist, 0, 300)).toBe('Wally_Shake_Mad')
  })
})
