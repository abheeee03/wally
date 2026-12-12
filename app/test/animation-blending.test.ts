import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import {
  createCrossfadeState,
  isPixelLedScaleTrack,
  splitBodyAndFaceClip,
  stepCrossfadeWeights,
  transitionCrossfadeAction,
  type CrossfadeBlendableAction,
} from '@/features/caretaker/lib/animation-blending'

function createMockAction(): CrossfadeBlendableAction & { stopMock: ReturnType<typeof vi.fn>; weightValue: number } {
  const action = {
    enabled: true,
    paused: false,
    weightValue: 0,
    stopMock: vi.fn(),
    reset() {
      action.paused = false
      action.enabled = true
      return action
    },
    play() {
      return action
    },
    stop() {
      action.stopMock()
      return action
    },
    setEffectiveTimeScale() {
      return action
    },
    setEffectiveWeight(w: number) {
      action.weightValue = w
      return action
    },
    getEffectiveWeight() {
      return action.weightValue
    },
  }
  return action
}

describe('animation-blending', () => {
  it('separates Px_Eyes/Mouth/Tears scale tracks from skeletal body tracks', () => {
    const rootPos = new THREE.VectorKeyframeTrack('Bot_Root.position', [0, 1], [0, 0, 0, 0, 0.1, 0])
    const faceRot = new THREE.QuaternionKeyframeTrack('Px_Face_Root.quaternion', [0, 1], [0, 0, 0, 1, 0, 0.1, 0, 1])
    const eyeScale = new THREE.VectorKeyframeTrack('Px_Eyes_Wide.scale', [0, 1], [1, 1, 1, 1, 1, 1])
    const mouthScale = new THREE.VectorKeyframeTrack('Px_Mouth_OpenO.scale', [0, 1], [0, 0, 0, 1, 1, 1])
    const tearScale = new THREE.VectorKeyframeTrack('Px_Tears_F1.scale', [0, 1], [0, 0, 0, 0, 0, 0])

    const clip = new THREE.AnimationClip('Wally_Tilt_Right', 1, [rootPos, faceRot, eyeScale, mouthScale, tearScale])
    const { bodyClip, faceClip } = splitBodyAndFaceClip(clip)

    expect(isPixelLedScaleTrack('Px_Eyes_Wide.scale')).toBe(true)
    expect(isPixelLedScaleTrack('Px_Face_Root.quaternion')).toBe(false)
    expect(bodyClip.tracks.map((t) => t.name)).toEqual(['Bot_Root.position', 'Px_Face_Root.quaternion'])
    expect(faceClip?.tracks.map((t) => t.name)).toEqual([
      'Px_Eyes_Wide.scale',
      'Px_Mouth_OpenO.scale',
      'Px_Tears_F1.scale',
    ])
  })

  it('smoothly crossfades A -> B -> C and preserves total weight = 1.0 on mid-fade interruptions', () => {
    const state = createCrossfadeState<ReturnType<typeof createMockAction>>()
    const a = createMockAction()
    const b = createMockAction()
    const c = createMockAction()

    // Initial clip starts immediately at weight 1
    transitionCrossfadeAction(state, a, false, 0.4)
    expect(a.getEffectiveWeight()).toBe(1)

    // Transition A -> B over 0.4s; advance 0.1s (25%)
    transitionCrossfadeAction(state, b, false, 0.4)
    stepCrossfadeWeights(state, 0.1)
    expect(a.getEffectiveWeight()).toBeCloseTo(0.75, 5)
    expect(b.getEffectiveWeight()).toBeCloseTo(0.25, 5)

    // Mid-fade interrupt B -> C over 0.4s; advance 0.2s (50%)
    transitionCrossfadeAction(state, c, false, 0.4)
    stepCrossfadeWeights(state, 0.2)
    expect(a.getEffectiveWeight() + b.getEffectiveWeight() + c.getEffectiveWeight()).toBeCloseTo(1, 5)
    expect(a.getEffectiveWeight()).toBeCloseTo(0.375, 5)
    expect(b.getEffectiveWeight()).toBeCloseTo(0.125, 5)
    expect(c.getEffectiveWeight()).toBeCloseTo(0.5, 5)

    // Finish fade
    stepCrossfadeWeights(state, 0.25)
    expect(a.stopMock).toHaveBeenCalledTimes(1)
    expect(b.stopMock).toHaveBeenCalledTimes(1)
    expect(c.getEffectiveWeight()).toBe(1)
  })

  it('resumes A seamlessly without weight jump on A -> B -> A reversal mid-fade', () => {
    const state = createCrossfadeState<ReturnType<typeof createMockAction>>()
    const a = createMockAction()
    const b = createMockAction()

    transitionCrossfadeAction(state, a, false, 0.4)
    transitionCrossfadeAction(state, b, false, 0.4)
    stepCrossfadeWeights(state, 0.1) // A = 0.75, B = 0.25

    transitionCrossfadeAction(state, a, false, 0.4)
    // A keeps its 0.75 weight instead of snapping to 0
    expect(a.getEffectiveWeight()).toBeCloseTo(0.75, 5)
    expect(b.getEffectiveWeight()).toBeCloseTo(0.25, 5)

    stepCrossfadeWeights(state, 0.1)
    expect(b.stopMock).toHaveBeenCalledTimes(1)
    expect(a.getEffectiveWeight()).toBe(1)
  })
})
