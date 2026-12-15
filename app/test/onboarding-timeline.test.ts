import { describe, expect, it } from 'vitest'

import {
  BASE_CAMERA_SHIFT_RATIO,
  computeOnboardingCameraFov,
  FINAL_CAMERA_SHIFT_RATIO,
  ONBOARDING_ACT_TIMINGS,
  resolveCameraShiftRatio,
  resolveOnboardingAct,
  resolveOnboardingStage,
  resolveOnboardingTimelineTime,
} from '@/features/onboarding/lib/onboarding-timeline'

describe('onboarding-timeline', () => {
  it('clamps non-positive or invalid elapsed times to 0', () => {
    expect(resolveOnboardingTimelineTime(-1)).toBe(0)
    expect(resolveOnboardingTimelineTime(0)).toBe(0)
    expect(resolveOnboardingTimelineTime(Number.NaN)).toBe(0)
  })

  it('plays linearly through Acts 1-4 until loopEnd and then loops frames 244-289 seamlessly', () => {
    const { loopStart, loopEnd } = ONBOARDING_ACT_TIMINGS
    const loopLength = loopEnd - loopStart

    expect(resolveOnboardingTimelineTime(1.5)).toBe(1.5)
    expect(resolveOnboardingTimelineTime(7.4)).toBe(7.4)
    expect(resolveOnboardingTimelineTime(loopEnd - 0.01)).toBeCloseTo(loopEnd - 0.01, 5)
    expect(resolveOnboardingTimelineTime(loopEnd)).toBeCloseTo(loopStart, 5)
    expect(resolveOnboardingTimelineTime(loopEnd + 0.5)).toBeCloseTo(loopStart + 0.5, 5)
    expect(resolveOnboardingTimelineTime(loopEnd + loopLength + 0.25)).toBeCloseTo(loopStart + 0.25, 5)
  })

  it('resolves the 4 onboarding acts at the documented frame boundaries', () => {
    expect(resolveOnboardingAct(0)).toBe(1)
    expect(resolveOnboardingAct(3.36)).toBe(1)
    expect(resolveOnboardingAct(3.4)).toBe(2)
    expect(resolveOnboardingAct(5.59)).toBe(2)
    expect(resolveOnboardingAct(5.6)).toBe(3)
    expect(resolveOnboardingAct(7.39)).toBe(3)
    expect(resolveOnboardingAct(7.4)).toBe(4)
    expect(resolveOnboardingAct(20)).toBe(4)
  })

  it('reveals Hi text only after Wally begins waving and transitions to Connect prompt afterwards', () => {
    expect(resolveOnboardingStage(0)).toBe('intro')
    expect(resolveOnboardingStage(ONBOARDING_ACT_TIMINGS.waveHiStart - 0.05)).toBe('intro')
    expect(resolveOnboardingStage(ONBOARDING_ACT_TIMINGS.waveHiStart)).toBe('hi')
    expect(resolveOnboardingStage(ONBOARDING_ACT_TIMINGS.connectPromptStart - 0.05)).toBe('hi')
    expect(resolveOnboardingStage(ONBOARDING_ACT_TIMINGS.connectPromptStart)).toBe('connect')
  })

  it('smoothly shifts camera framing downward between intro and final Act 4 pose', () => {
    expect(resolveCameraShiftRatio(0)).toBe(BASE_CAMERA_SHIFT_RATIO)
    expect(resolveCameraShiftRatio(ONBOARDING_ACT_TIMINGS.signInStart)).toBe(BASE_CAMERA_SHIFT_RATIO)
    const mid = resolveCameraShiftRatio(ONBOARDING_ACT_TIMINGS.signInStart + 0.425)
    expect(mid).toBeLessThan(BASE_CAMERA_SHIFT_RATIO)
    expect(mid).toBeGreaterThan(FINAL_CAMERA_SHIFT_RATIO)
    expect(resolveCameraShiftRatio(ONBOARDING_ACT_TIMINGS.signInStart + 1.2)).toBe(FINAL_CAMERA_SHIFT_RATIO)
  })

  it('widens vertical FOV on narrower screens while preserving authored 9:16 and wider aspects', () => {
    expect(computeOnboardingCameraFov(46.4, 9 / 16)).toBeCloseTo(46.4, 3)
    expect(computeOnboardingCameraFov(46.4, 0.75)).toBeCloseTo(46.4, 3)
    expect(computeOnboardingCameraFov(46.4, 0.45)).toBeGreaterThan(55)
  })
})
