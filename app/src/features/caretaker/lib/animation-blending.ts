import * as THREE from 'three'

export function isPixelLedScaleTrack(trackName: string): boolean {
  return (
    (trackName.startsWith('Px_Eyes_') || trackName.startsWith('Px_Mouth_') || trackName.startsWith('Px_Tears_')) &&
    trackName.endsWith('.scale')
  )
}

/**
 * Separates stepped pixel-LED scale tracks (`Px_Eyes_*`, `Px_Mouth_*`, `Px_Tears_*`)
 * from skeletal/transform tracks so body poses can cross-fade smoothly across all clips
 * while LED expressions swap crisply at full scale.
 */
export function splitBodyAndFaceClip(clip: THREE.AnimationClip): {
  bodyClip: THREE.AnimationClip
  faceClip: THREE.AnimationClip | null
} {
  const bodyTracks: THREE.KeyframeTrack[] = []
  const faceTracks: THREE.KeyframeTrack[] = []

  for (const track of clip.tracks) {
    if (isPixelLedScaleTrack(track.name)) {
      faceTracks.push(track)
    } else {
      bodyTracks.push(track)
    }
  }

  const bodyClip = new THREE.AnimationClip(clip.name, clip.duration, bodyTracks, clip.blendMode)
  const faceClip =
    faceTracks.length > 0
      ? new THREE.AnimationClip(`${clip.name}__face`, clip.duration, faceTracks, clip.blendMode)
      : null

  return { bodyClip, faceClip }
}

export interface CrossfadeBlendableAction {
  enabled: boolean
  paused: boolean
  reset(): CrossfadeBlendableAction
  play(): CrossfadeBlendableAction
  stop(): CrossfadeBlendableAction
  setEffectiveTimeScale(timeScale: number): CrossfadeBlendableAction
  setEffectiveWeight(weight: number): CrossfadeBlendableAction
  getEffectiveWeight(): number
}

export interface CrossfadeControllerState<T extends CrossfadeBlendableAction = THREE.AnimationAction> {
  activeAction: T | null
  fadingOutActions: Set<T>
  fadeDurationSeconds: number
}

export function createCrossfadeState<
  T extends CrossfadeBlendableAction = THREE.AnimationAction,
>(): CrossfadeControllerState<T> {
  return {
    activeAction: null,
    fadingOutActions: new Set<T>(),
    fadeDurationSeconds: 0.38,
  }
}

/**
 * Smoothly transitions to `nextAction` without resetting weights on mid-fade interruptions,
 * keeping total blend weight invariant at 1.0 across arbitrary rapid state switches.
 */
export function transitionCrossfadeAction<T extends CrossfadeBlendableAction>(
  state: CrossfadeControllerState<T>,
  nextAction: T,
  loopOnce: boolean,
  fadeSeconds: number,
): void {
  const prevAction = state.activeAction

  if (prevAction === nextAction) {
    if (!loopOnce) return
    nextAction.enabled = true
    nextAction.paused = false
    nextAction.reset()
    nextAction.setEffectiveTimeScale(1)
    nextAction.setEffectiveWeight(1)
    nextAction.play()
    for (const action of state.fadingOutActions) {
      action.setEffectiveWeight(0)
      action.stop()
    }
    state.fadingOutActions.clear()
    return
  }

  if (prevAction === null) {
    nextAction.enabled = true
    nextAction.paused = false
    nextAction.reset()
    nextAction.setEffectiveTimeScale(1)
    nextAction.setEffectiveWeight(1)
    nextAction.play()
    state.activeAction = nextAction
    return
  }

  state.fadingOutActions.add(prevAction)

  if (state.fadingOutActions.has(nextAction)) {
    state.fadingOutActions.delete(nextAction)
    // Resume looping clips seamlessly from their current time & weight; restart one-shots from frame 0
    if (loopOnce) {
      const currentWeight = nextAction.getEffectiveWeight()
      nextAction.reset()
      nextAction.setEffectiveTimeScale(1)
      nextAction.setEffectiveWeight(currentWeight)
    }
    nextAction.enabled = true
    nextAction.paused = false
    nextAction.play()
  } else {
    nextAction.enabled = true
    nextAction.paused = false
    nextAction.reset()
    nextAction.setEffectiveTimeScale(1)
    nextAction.setEffectiveWeight(0)
    nextAction.play()
  }

  state.activeAction = nextAction
  state.fadeDurationSeconds = Math.max(0.05, fadeSeconds)
}

/**
 * Advances active/fading-out weights by `delta` seconds before calling `mixer.update(delta)`.
 */
export function stepCrossfadeWeights<T extends CrossfadeBlendableAction>(
  state: CrossfadeControllerState<T>,
  delta: number,
): void {
  const activeAction = state.activeAction
  if (!activeAction) return

  const fadingOut = state.fadingOutActions
  if (fadingOut.size === 0) {
    if (activeAction.getEffectiveWeight() !== 1) {
      activeAction.setEffectiveWeight(1)
    }
    return
  }

  let totalFadeOutWeight = 0
  for (const action of fadingOut) {
    totalFadeOutWeight += action.getEffectiveWeight()
  }

  const fadeDuration = Math.max(0.05, state.fadeDurationSeconds)
  const step = Math.max(0, delta) / fadeDuration
  const nextTotalFadeOutWeight = Math.max(0, totalFadeOutWeight - step)

  if (nextTotalFadeOutWeight <= 0.0001 || totalFadeOutWeight <= 0.0001) {
    for (const action of fadingOut) {
      action.setEffectiveWeight(0)
      action.stop()
    }
    fadingOut.clear()
    activeAction.setEffectiveWeight(1)
    return
  }

  const scale = nextTotalFadeOutWeight / totalFadeOutWeight
  for (const action of fadingOut) {
    const nextWeight = action.getEffectiveWeight() * scale
    if (nextWeight <= 0.0001) {
      action.setEffectiveWeight(0)
      action.stop()
      fadingOut.delete(action)
    } else {
      action.setEffectiveWeight(nextWeight)
    }
  }

  activeAction.setEffectiveWeight(1 - nextTotalFadeOutWeight)
}
