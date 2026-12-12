import { useStore } from '@nanostores/react'
import { useIsFocused } from 'expo-router'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Chip } from 'heroui-native/chip'
import { Spinner } from 'heroui-native/spinner'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useSharedValue } from 'react-native-reanimated'
import * as THREE from 'three'
import { useCSSVariable, useUniwind } from 'uniwind'

import {
  createCrossfadeState,
  splitBodyAndFaceClip,
  stepCrossfadeWeights,
  transitionCrossfadeAction,
  type CrossfadeControllerState,
} from '@/features/caretaker/lib/animation-blending'
import { loadWallyGlbModel, type LoadedWallyModel } from '@/features/caretaker/lib/load-glb-model'
import type { WallyMood } from '@/features/caretaker/types'
import {
  $arcUnlocked,
  $wallySkin,
  getWallySkinOption,
  resolveEffectiveWallySkin,
  type WallyModelVariant,
  type WallySkinId,
  type WallySkinOption,
} from '@/features/caretaker/wally-appearance'
import {
  formatAnimationLabel,
  isPixelClip,
  shouldShowMouth,
  shouldShowTears,
  type WallyAnimationName,
} from '@/features/caretaker/wally-animation'
import { useGyroTilt, type WallyMotionReaction } from '@/hooks/useGyroTilt'

export type FaceFeatureOverride = 'auto' | 'show' | 'hide'

const MOOD_GLOW_COLOR: Record<WallyMood, number> = {
  happy: 0x22c55e,
  alert: 0xf59e0b,
  worried: 0xef4444,
  sleeping: 0x64748b,
  celebrating: 0x38bdf8,
}

const CROSSFADE_SECONDS = 0.38
const TILT_CROSSFADE_SECONDS = 0.28
const SHAKE_CROSSFADE_SECONDS = 0.22
const REACTION_CROSSFADE_SECONDS = 0.25
const WAKE_CROSSFADE_SECONDS = 0.22

interface SkinMaterialTargets {
  eyes: THREE.MeshStandardMaterial[]
  pxEyes: THREE.MeshStandardMaterial[]
  face: THREE.MeshStandardMaterial[]
  shell: THREE.MeshStandardMaterial[]
  trim: THREE.MeshStandardMaterial[]
}

function applyWallySkinToMaterials(skin: WallySkinOption, targets: SkinMaterialTargets) {
  if (skin.modelVariant !== 'default') {
    return
  }

  for (const mat of targets.shell) {
    mat.color.setHex(skin.outerBodyNumber)
    mat.needsUpdate = true
  }

  for (const mat of targets.face) {
    mat.color.setHex(skin.insideFaceNumber)
    mat.needsUpdate = true
  }

  for (const mat of targets.eyes) {
    mat.map = null
    mat.emissiveMap = null
    mat.color.setHex(skin.eyesAndMouthNumber)
    if (skin.eyesGlow) {
      mat.emissive.setHex(skin.eyesAndMouthNumber)
      mat.emissiveIntensity = 0.95
    } else {
      mat.emissive.setHex(0x000000)
      mat.emissiveIntensity = 0
    }
    mat.needsUpdate = true
  }

  for (const mat of targets.pxEyes) {
    mat.color.setHex(skin.eyesAndMouthNumber)
    if (skin.eyesGlow) {
      mat.emissive.setHex(skin.eyesAndMouthNumber)
      mat.emissiveIntensity = 2.4
    } else {
      mat.emissive.setHex(0x000000)
      mat.emissiveIntensity = 0
    }
    mat.needsUpdate = true
  }

  for (const mat of targets.trim) {
    mat.color.setHex(skin.trimGlowNumber)
    mat.emissive.setHex(skin.trimGlowNumber)
    mat.needsUpdate = true
  }
}

function resetPixelLedScaleNodes(loaded: LoadedWallyModel) {
  for (const node of [...loaded.pxEyeNodes, ...loaded.pxMouthNodes, ...loaded.pxTearNodes]) {
    node.scale.set(0, 0, 0)
    node.visible = false
  }
}

function createStudioEnvTexture(): THREE.DataTexture {
  const width = 32
  const height = 16
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1) // 0 = bottom, 1 = top
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1)
      const sky = Math.pow(v, 0.8)
      const hotspot1 = Math.exp(-Math.pow((u - 0.25) * 4, 2) - Math.pow((v - 0.78) * 4, 2))
      const hotspot2 = Math.exp(-Math.pow((u - 0.78) * 4, 2) - Math.pow((v - 0.65) * 4, 2))
      const r = Math.min(255, Math.round(52 + sky * 135 + hotspot1 * 120 + hotspot2 * 70))
      const g = Math.min(255, Math.round(60 + sky * 145 + hotspot1 * 125 + hotspot2 * 95))
      const b = Math.min(255, Math.round(74 + sky * 165 + hotspot1 * 130 + hotspot2 * 125))
      const idx = (y * width + x) * 4
      data[idx] = r
      data[idx + 1] = g
      data[idx + 2] = b
      data[idx + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export interface Wally3DViewProps {
  mood: WallyMood
  animationName: WallyAnimationName
  skinId?: WallySkinId
  allowLockedPreview?: boolean
  enableDragRotate?: boolean
  enableMotionReactions?: boolean
  oneShotTrigger?: { name: WallyAnimationName; nonce: number | string } | null
  questionFace?: boolean
  mouthOverride?: FaceFeatureOverride
  tearsOverride?: FaceFeatureOverride
  transparentBackground?: boolean
  showDebugChips?: boolean
  height?: number
  cameraZ?: number
  onPressWally?: () => void
  onMotionReaction?: (reaction: WallyMotionReaction) => void
}

export function Wally3DView(props: Wally3DViewProps) {
  const isFocused = useIsFocused()
  const savedSkin = useStore($wallySkin)
  const arcUnlocked = useStore($arcUnlocked)
  const requestedSkin = props.skinId ?? savedSkin
  const effectiveSkinId = props.allowLockedPreview
    ? requestedSkin
    : resolveEffectiveWallySkin(requestedSkin, arcUnlocked)
  const activeSkinOption = getWallySkinOption(effectiveSkinId)

  return (
    <Wally3DCanvas
      key={activeSkinOption.modelVariant}
      {...props}
      activeSkinId={activeSkinOption.id}
      isFocused={isFocused}
      modelVariant={activeSkinOption.modelVariant}
    />
  )
}

function Wally3DCanvas({
  activeSkinId,
  isFocused,
  modelVariant,
  mood,
  animationName,
  enableDragRotate = true,
  enableMotionReactions = true,
  oneShotTrigger,
  questionFace = false,
  mouthOverride = 'auto',
  tearsOverride = 'auto',
  transparentBackground = false,
  showDebugChips = true,
  height = 300,
  cameraZ = 4.1,
  onPressWally,
  onMotionReaction,
}: Wally3DViewProps & {
  activeSkinId: WallySkinId
  isFocused: boolean
  modelVariant: WallyModelVariant
}) {
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const tintColor = useCSSVariable('--accent') as string
  const [isModelReady, setIsModelReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeClipLabel, setActiveClipLabel] = useState<string>(() => formatAnimationLabel(animationName))

  const baseAnimationRef = useRef<WallyAnimationName>(animationName)
  const prevBaseAnimationRef = useRef<WallyAnimationName>(animationName)
  const activeClipRef = useRef<WallyAnimationName>(animationName)
  const motionReactionRef = useRef<WallyMotionReaction>(null)
  const isPlayingOneShotRef = useRef<boolean>(false)
  const enableMotionReactionsRef = useRef<boolean>(enableMotionReactions)
  const pendingOneShotRef = useRef<{ name: WallyAnimationName; nonce: number | string } | null>(oneShotTrigger ?? null)
  const lastPlayedNonceRef = useRef<number | string | null>(null)
  const questionFaceRef = useRef<boolean>(questionFace)
  const mouthOverrideRef = useRef<FaceFeatureOverride>(mouthOverride)
  const tearsOverrideRef = useRef<FaceFeatureOverride>(tearsOverride)
  const moodRef = useRef<WallyMood>(mood)
  const isDarkRef = useRef<boolean>(isDark)
  const transparentBgRef = useRef<boolean>(transparentBackground)
  const cameraZRef = useRef<number>(cameraZ)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const loadedModelRef = useRef<LoadedWallyModel | null>(null)
  const mixerRef = useRef<THREE.AnimationMixer | null>(null)
  const faceMixerRef = useRef<THREE.AnimationMixer | null>(null)
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map())
  const faceActionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map())
  const crossfadeStateRef = useRef<CrossfadeControllerState<THREE.AnimationAction>>(createCrossfadeState())
  const currentFaceActionRef = useRef<THREE.AnimationAction | null>(null)
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null)
  const onMotionReactionRef = useRef<Wally3DViewProps['onMotionReaction']>(onMotionReaction)
  const skinTargetsRef = useRef<SkinMaterialTargets>({ eyes: [], pxEyes: [], face: [], shell: [], trim: [] })
  const skinIdRef = useRef<WallySkinId>(activeSkinId)
  const dragYawTarget = useSharedValue(0)
  const dragYawStart = useSharedValue(0)
  const dragVelocity = useSharedValue(0)
  const dragYawCurrentRef = useRef(0)
  const frameIdRef = useRef<number | null>(null)
  const startRenderLoopRef = useRef<(() => void) | null>(null)
  const contextEpochRef = useRef(0)
  const isFocusedRef = useRef(isFocused)
  const mountedRef = useRef(true)

  const canApplyMotionReaction = useCallback(
    (reaction: WallyMotionReaction): reaction is Exclude<WallyMotionReaction, null> => {
      if (!reaction) return false
      if (!enableMotionReactionsRef.current) return false
      if (baseAnimationRef.current === 'Sleep') return false
      if (questionFaceRef.current) return false
      return true
    },
    [],
  )

  const resolveLoopingClip = useCallback((): WallyAnimationName => {
    const reaction = motionReactionRef.current
    if (canApplyMotionReaction(reaction)) {
      return reaction
    }
    return baseAnimationRef.current
  }, [canApplyMotionReaction])

  const playClip = useCallback((name: WallyAnimationName, loopOnce: boolean, fadeSeconds = CROSSFADE_SECONDS) => {
    const actions = actionsRef.current
    const fallbackName: WallyAnimationName | undefined =
      name === 'Wally_Hello' ? 'Wave' : name === 'Wally_Idle' ? 'Idle' : undefined
    const resolvedName: WallyAnimationName | undefined = actions.has(name)
      ? name
      : fallbackName && actions.has(fallbackName)
        ? fallbackName
        : actions.has('Idle')
          ? 'Idle'
          : undefined
    const nextAction = resolvedName ? actions.get(resolvedName) : undefined
    if (!nextAction || !resolvedName) return

    const crossfadeState = crossfadeStateRef.current
    if (crossfadeState.activeAction === nextAction && !loopOnce) {
      return
    }

    if (loopOnce) {
      nextAction.setLoop(THREE.LoopOnce, 1)
      nextAction.clampWhenFinished = true
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity)
      nextAction.clampWhenFinished = false
    }

    transitionCrossfadeAction(crossfadeState, nextAction, loopOnce, fadeSeconds)

    // Swap pixel-LED scale tracks crisply on a separate mixer while body bones cross-fade smoothly
    const prevFaceAction = currentFaceActionRef.current
    if (prevFaceAction) {
      prevFaceAction.stop()
      currentFaceActionRef.current = null
    }
    if (loadedModelRef.current) {
      resetPixelLedScaleNodes(loadedModelRef.current)
    }

    const nextFaceAction = faceActionsRef.current.get(resolvedName)
    if (nextFaceAction) {
      nextFaceAction.enabled = true
      nextFaceAction.paused = false
      nextFaceAction.reset()
      nextFaceAction.setEffectiveTimeScale(1)
      nextFaceAction.setEffectiveWeight(1)
      if (loopOnce) {
        nextFaceAction.setLoop(THREE.LoopOnce, 1)
        nextFaceAction.clampWhenFinished = true
      } else {
        nextFaceAction.setLoop(THREE.LoopRepeat, Infinity)
        nextFaceAction.clampWhenFinished = false
      }
      nextFaceAction.time = nextAction.time
      nextFaceAction.play()
      currentFaceActionRef.current = nextFaceAction
    }

    isPlayingOneShotRef.current = loopOnce
    activeClipRef.current = name
    setActiveClipLabel(formatAnimationLabel(name))
  }, [])

  const handleMotionReactionChange = useCallback(
    (reaction: WallyMotionReaction) => {
      motionReactionRef.current = reaction
      onMotionReactionRef.current?.(canApplyMotionReaction(reaction) ? reaction : null)
      if (actionsRef.current.size === 0) return

      if (reaction === 'Wally_Shake_Mad' && canApplyMotionReaction(reaction)) {
        if (!isPlayingOneShotRef.current || activeClipRef.current !== 'WakeUp') {
          playClip('Wally_Shake_Mad', false, SHAKE_CROSSFADE_SECONDS)
        }
        return
      }

      if (isPlayingOneShotRef.current) {
        return
      }

      const targetClip = resolveLoopingClip()
      const fade =
        targetClip === 'Wally_Tilt_Left' || targetClip === 'Wally_Tilt_Right'
          ? TILT_CROSSFADE_SECONDS
          : CROSSFADE_SECONDS
      playClip(targetClip, false, fade)
    },
    [canApplyMotionReaction, playClip, resolveLoopingClip],
  )

  const { tiltRef } = useGyroTilt({
    maxAngle: 0.4,
    sensitivity: 0.6,
    intervalMs: 16,
    enabled: isFocused,
    onMotionReactionChange: handleMotionReactionChange,
  })

  const interactionGesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(enableDragRotate)
      .activeOffsetX([-8, 8])
      .failOffsetY([-24, 24])
      .maxPointers(1)
      .onStart(() => {
        dragYawStart.set(dragYawTarget.get())
        dragVelocity.set(0)
      })
      .onUpdate((event) => {
        // Horizontal drag rotates around the vertical Y axis only (no up/down pitch)
        dragYawTarget.set(dragYawStart.get() + event.translationX * 0.011)
      })
      .onEnd((event) => {
        dragVelocity.set(Math.max(-0.16, Math.min(0.16, event.velocityX * 0.000045)))
      })

    const tap = Gesture.Tap()
      .runOnJS(true)
      .maxDistance(10)
      .onEnd((_event, success) => {
        if (success) {
          onPressWally?.()
        }
      })

    return Gesture.Exclusive(pan, tap)
  }, [dragVelocity, dragYawStart, dragYawTarget, enableDragRotate, onPressWally])

  useEffect(() => {
    mountedRef.current = true
    if (isFocusedRef.current && rendererRef.current && startRenderLoopRef.current && frameIdRef.current === null) {
      startRenderLoopRef.current()
    }
    return () => {
      mountedRef.current = false
      if (frameIdRef.current !== null) {
        cancelAnimationFrame(frameIdRef.current)
        frameIdRef.current = null
      }
      // Defer disposal so React Fast Refresh (cleanup + immediate re-setup) keeps the GL renderer alive
      setTimeout(() => {
        if (!mountedRef.current) {
          mixerRef.current?.stopAllAction()
          faceMixerRef.current?.stopAllAction()
          try {
            rendererRef.current?.dispose()
          } catch {
            // Ignore errors if native GL surface was already destroyed
          }
          rendererRef.current = null
          startRenderLoopRef.current = null
        }
      }, 0)
    }
  }, [])

  useEffect(() => {
    isFocusedRef.current = isFocused
    if (!isFocused) {
      if (frameIdRef.current !== null) {
        cancelAnimationFrame(frameIdRef.current)
        frameIdRef.current = null
      }
      return
    }
    if (mountedRef.current && rendererRef.current && startRenderLoopRef.current && frameIdRef.current === null) {
      startRenderLoopRef.current()
    }
  }, [isFocused])

  useEffect(() => {
    isDarkRef.current = isDark
    transparentBgRef.current = transparentBackground
    if (rendererRef.current) {
      if (transparentBackground) {
        rendererRef.current.setClearColor(0x000000, 0)
      } else {
        rendererRef.current.setClearColor(isDark ? 0x09090b : 0xf4f4f5, 1)
      }
    }
  }, [isDark, transparentBackground])

  useEffect(() => {
    questionFaceRef.current = questionFace
    if (actionsRef.current.size === 0 || isPlayingOneShotRef.current) return
    playClip(resolveLoopingClip(), false)
  }, [playClip, questionFace, resolveLoopingClip])

  useEffect(() => {
    enableMotionReactionsRef.current = enableMotionReactions
    if (actionsRef.current.size === 0 || isPlayingOneShotRef.current) return
    playClip(resolveLoopingClip(), false)
  }, [enableMotionReactions, playClip, resolveLoopingClip])

  useEffect(() => {
    onMotionReactionRef.current = onMotionReaction
  }, [onMotionReaction])

  useEffect(() => {
    mouthOverrideRef.current = mouthOverride
  }, [mouthOverride])

  useEffect(() => {
    tearsOverrideRef.current = tearsOverride
  }, [tearsOverride])

  // Coordinate target animationName and one-shot reactions without racing Sleep -> WakeUp -> Idle
  useEffect(() => {
    const prevBase = prevBaseAnimationRef.current
    prevBaseAnimationRef.current = animationName
    baseAnimationRef.current = animationName

    const isFreshOneShot =
      oneShotTrigger !== undefined && oneShotTrigger !== null && oneShotTrigger.nonce !== lastPlayedNonceRef.current

    if (oneShotTrigger && isFreshOneShot) {
      pendingOneShotRef.current = oneShotTrigger
    } else if (!oneShotTrigger) {
      pendingOneShotRef.current = null
    }

    if (actionsRef.current.size === 0) return

    if (oneShotTrigger && isFreshOneShot) {
      lastPlayedNonceRef.current = oneShotTrigger.nonce
      pendingOneShotRef.current = null
      if (oneShotTrigger.name === 'Idle') {
        playClip('Idle', false, CROSSFADE_SECONDS)
      } else {
        const fade = oneShotTrigger.name === 'WakeUp' ? WAKE_CROSSFADE_SECONDS : REACTION_CROSSFADE_SECONDS
        playClip(oneShotTrigger.name, true, fade)
      }
      return
    }

    if (prevBase === 'Sleep' && animationName !== 'Sleep' && animationName !== 'WakeUp') {
      playClip('WakeUp', true, WAKE_CROSSFADE_SECONDS)
    } else if (prevBase !== animationName) {
      playClip(resolveLoopingClip(), false, CROSSFADE_SECONDS)
    }
  }, [animationName, oneShotTrigger, playClip, resolveLoopingClip])

  // Update rim light accent color for current mood
  useEffect(() => {
    moodRef.current = mood
    if (rimLightRef.current) {
      rimLightRef.current.color.setHex(MOOD_GLOW_COLOR[mood])
    }
  }, [mood])

  // Apply customized skin colors (Outer Body, Inside Face, Eyes & Mouth, Trim)
  useEffect(() => {
    skinIdRef.current = activeSkinId
    applyWallySkinToMaterials(getWallySkinOption(activeSkinId), skinTargetsRef.current)
  }, [activeSkinId])

  async function handleContextCreate(gl: ExpoWebGLRenderingContext) {
    const contextEpoch = ++contextEpochRef.current
    try {
      if (!mountedRef.current) return
      // Cancel any previous loop/renderer if GLView recreated its native TextureView surface (e.g. on tab switch)
      if (frameIdRef.current !== null) {
        cancelAnimationFrame(frameIdRef.current)
        frameIdRef.current = null
      }
      mixerRef.current?.stopAllAction()
      faceMixerRef.current?.stopAllAction()
      if (rendererRef.current) {
        try {
          rendererRef.current.dispose()
        } catch {
          // Previous EGL context may already be destroyed by Android
        }
        rendererRef.current = null
      }
      startRenderLoopRef.current = null

      const width = Math.max(1, gl.drawingBufferWidth)
      const height = Math.max(1, gl.drawingBufferHeight)
      // Guard against torn-down or uninitialized GL contexts on rapid navigation
      const precision = gl.getShaderPrecisionFormat?.(gl.VERTEX_SHADER, gl.HIGH_FLOAT)
      if (!precision) {
        return
      }

      const renderer = new THREE.WebGLRenderer({
        context: gl as unknown as WebGLRenderingContext,
        canvas: {
          width,
          height,
          style: {},
          addEventListener: () => {},
          removeEventListener: () => {},
          clientHeight: height,
        } as unknown as HTMLCanvasElement,
        antialias: true,
        alpha: true,
      })
      rendererRef.current = renderer
      renderer.setPixelRatio(1)
      renderer.setSize(width, height, false)
      if (transparentBgRef.current) {
        renderer.setClearColor(0x000000, 0)
      } else {
        renderer.setClearColor(isDarkRef.current ? 0x09090b : 0xf4f4f5, 1)
      }
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.15

      const scene = new THREE.Scene()
      if (modelVariant !== 'default') {
        scene.environment = createStudioEnvTexture()
        scene.environmentIntensity = 1.15
      }
      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100)
      camera.position.set(0, 0.1, cameraZRef.current)
      camera.lookAt(0, -0.05, 0)

      const ambientLight = new THREE.AmbientLight(0xffffff, modelVariant !== 'default' ? 1.55 : 1.4)
      scene.add(ambientLight)

      if (modelVariant !== 'default') {
        const hemiLight = new THREE.HemisphereLight(0xe2e8f0, 0x334155, 1.1)
        scene.add(hemiLight)
      }

      const keyLight = new THREE.DirectionalLight(0xffffff, modelVariant !== 'default' ? 2.2 : 2.0)
      keyLight.position.set(2.5, 4, 3.5)
      scene.add(keyLight)

      const fillLight = new THREE.DirectionalLight(0xa5f3fc, 0.9)
      fillLight.position.set(-3, 1.5, 2)
      scene.add(fillLight)

      const rimLight = new THREE.DirectionalLight(MOOD_GLOW_COLOR[moodRef.current], 1.5)
      rimLight.position.set(0, 2.5, -3)
      scene.add(rimLight)
      rimLightRef.current = rimLight

      const loaded = await loadWallyGlbModel(modelVariant)
      if (!mountedRef.current || contextEpochRef.current !== contextEpoch) {
        try {
          renderer.dispose()
        } catch {
          // Ignore if context already disposed
        }
        return
      }

      loadedModelRef.current = loaded
      const tiltGroup = new THREE.Group()
      tiltGroup.add(loaded.pivot)
      scene.add(tiltGroup)

      const shellMats = new Set<THREE.MeshStandardMaterial>()
      const faceMats = new Set<THREE.MeshStandardMaterial>()
      const eyeMats = new Set<THREE.MeshStandardMaterial>()
      const pxEyeMats = new Set<THREE.MeshStandardMaterial>()
      const trimMats = new Set<THREE.MeshStandardMaterial>()

      loaded.gltf.scene.traverse((child) => {
        if (!(child as THREE.Mesh).isMesh) return
        const mesh = child as THREE.Mesh
        const isVisorMesh = mesh.name === 'Bot_Visor_Mesh' || mesh.name === 'Bot_Visor'

        if (isVisorMesh) {
          // Clone visor material so recoloring Inside Face doesn't affect arm/ear trim
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => (m instanceof THREE.MeshStandardMaterial ? m.clone() : m))
          } else if (mesh.material instanceof THREE.MeshStandardMaterial) {
            mesh.material = mesh.material.clone()
          }
        }

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const mat of mats) {
          if (!(mat instanceof THREE.MeshStandardMaterial)) continue
          if (mat.name === 'Mat_Ceramic_White') {
            shellMats.add(mat)
          } else if (isVisorMesh && mat.name === 'Mat_Visor_Black') {
            faceMats.add(mat)
          } else if (mat.name === 'Mat_Glow_Eyes') {
            eyeMats.add(mat)
          } else if (mat.name === 'Mat_Px_LED_Cyan') {
            pxEyeMats.add(mat)
          } else if (mat.name === 'Mat_Glow_Cyan') {
            trimMats.add(mat)
          }
        }
      })

      const targets: SkinMaterialTargets = {
        eyes: Array.from(eyeMats),
        pxEyes: Array.from(pxEyeMats),
        face: Array.from(faceMats),
        shell: Array.from(shellMats),
        trim: Array.from(trimMats),
      }
      applyWallySkinToMaterials(getWallySkinOption(skinIdRef.current), targets)
      skinTargetsRef.current = targets

      const mixer = new THREE.AnimationMixer(loaded.gltf.scene)
      const faceMixer = new THREE.AnimationMixer(loaded.gltf.scene)
      mixerRef.current = mixer
      faceMixerRef.current = faceMixer
      crossfadeStateRef.current = createCrossfadeState()
      currentFaceActionRef.current = null

      const actionMap = new Map<string, THREE.AnimationAction>()
      const faceActionMap = new Map<string, THREE.AnimationAction>()
      for (const [name, clip] of loaded.clipsByName.entries()) {
        const { bodyClip, faceClip } = splitBodyAndFaceClip(clip)
        actionMap.set(name, mixer.clipAction(bodyClip))
        if (faceClip) {
          faceActionMap.set(name, faceMixer.clipAction(faceClip))
        }
      }
      actionsRef.current = actionMap
      faceActionsRef.current = faceActionMap

      mixer.addEventListener('finished', (event: { action?: THREE.AnimationAction }) => {
        if (!mountedRef.current || contextEpochRef.current !== contextEpoch) return
        const activeAction = crossfadeStateRef.current.activeAction
        if (event.action && activeAction && event.action !== activeAction) {
          return
        }
        isPlayingOneShotRef.current = false
        playClip(resolveLoopingClip(), false, CROSSFADE_SECONDS)
      })

      // Start directly in the requested base state (e.g. Sleep when waking on open, or Idle)
      playClip(resolveLoopingClip(), false, 0)
      const queuedOneShot = pendingOneShotRef.current
      if (queuedOneShot && queuedOneShot.nonce !== lastPlayedNonceRef.current && queuedOneShot.name !== 'Idle') {
        setTimeout(() => {
          const latestPending = pendingOneShotRef.current
          if (
            mountedRef.current &&
            latestPending &&
            latestPending.nonce !== lastPlayedNonceRef.current &&
            latestPending.name !== 'Idle'
          ) {
            lastPlayedNonceRef.current = latestPending.nonce
            pendingOneShotRef.current = null
            const fade = latestPending.name === 'WakeUp' ? WAKE_CROSSFADE_SECONDS : CROSSFADE_SECONDS
            playClip(latestPending.name, true, fade)
          }
        }, 250)
      }
      setIsModelReady(true)

      let lastTime = Date.now()
      let elapsed = 0
      let mouthScaleFactor = 0
      let tearScaleFactor = 0
      let questionScaleFactor = 0

      const renderLoop = () => {
        if (!mountedRef.current || !isFocusedRef.current || contextEpochRef.current !== contextEpoch) {
          frameIdRef.current = null
          return
        }

        const now = Date.now()
        const delta = Math.min((now - lastTime) / 1000, 0.1)
        lastTime = now
        elapsed += delta

        stepCrossfadeWeights(crossfadeStateRef.current, delta)
        mixer.update(delta)
        faceMixer.update(delta)

        // Smoothly gate mouth, tears, pixel-LED face, and "?" face based on active animation + overrides
        const activeName = activeClipRef.current
        const usePixelFace = isPixelClip(activeName)
        const wantQuestionFace = questionFaceRef.current
        const fastRate = Math.min(1, delta * 16)
        questionScaleFactor += ((wantQuestionFace ? 1 : 0) - questionScaleFactor) * fastRate

        if (loaded.questionFaceNode) {
          const isQuestionVisible = questionScaleFactor > 0.015
          loaded.questionFaceNode.visible = isQuestionVisible
          if (isQuestionVisible) {
            const pulse = 1 + Math.sin(elapsed * 4.2) * 0.03
            loaded.questionFaceNode.scale.setScalar(questionScaleFactor * pulse)
          } else {
            loaded.questionFaceNode.scale.setScalar(0)
          }
        }

        if (usePixelFace) {
          // Pixel-LED clips drive Px_Eyes_*, Px_Mouth_*, Px_Tears_* via STEP scale keyframes
          if (loaded.pxFaceRootNode) {
            loaded.pxFaceRootNode.visible = !wantQuestionFace
          }
          for (const node of loaded.pxEyeNodes) {
            node.visible = !wantQuestionFace && node.scale.x > 0.5
          }
          for (const node of loaded.pxMouthNodes) {
            node.visible = !wantQuestionFace && mouthOverrideRef.current !== 'hide' && node.scale.x > 0.5
          }
          for (const node of loaded.pxTearNodes) {
            node.visible = !wantQuestionFace && tearsOverrideRef.current !== 'hide' && node.scale.x > 0.5
          }

          // Keep legacy face meshes, battery, and charger hidden during pixel clips
          if (loaded.eyeLeftNode) loaded.eyeLeftNode.visible = false
          if (loaded.eyeRightNode) loaded.eyeRightNode.visible = false
          if (loaded.mouthNode) loaded.mouthNode.visible = false
          if (loaded.tearLeftNode) loaded.tearLeftNode.visible = false
          if (loaded.tearRightNode) loaded.tearRightNode.visible = false
          if (loaded.batteryGroupNode) loaded.batteryGroupNode.visible = false
          for (const barNode of loaded.batteryBarNodes) barNode.visible = false
          if (loaded.chargerRootNode) loaded.chargerRootNode.visible = false
          if (loaded.chargerPlugNode) loaded.chargerPlugNode.visible = false
          if (loaded.cableNode) loaded.cableNode.visible = false
        } else {
          if (loaded.pxFaceRootNode) loaded.pxFaceRootNode.visible = false
          for (const node of loaded.pxEyeNodes) node.visible = false
          for (const node of loaded.pxMouthNodes) node.visible = false
          for (const node of loaded.pxTearNodes) node.visible = false

          const wantMouth = wantQuestionFace
            ? 0
            : mouthOverrideRef.current === 'show'
              ? 1
              : mouthOverrideRef.current === 'hide'
                ? 0
                : shouldShowMouth(activeName)
                  ? 1
                  : 0
          const wantTears = wantQuestionFace
            ? 0
            : tearsOverrideRef.current === 'show'
              ? 1
              : tearsOverrideRef.current === 'hide'
                ? 0
                : shouldShowTears(activeName)
                  ? 1
                  : 0

          const smoothRate = Math.min(1, delta * 10)
          mouthScaleFactor += (wantMouth - mouthScaleFactor) * (wantQuestionFace ? fastRate : smoothRate)
          tearScaleFactor += (wantTears - tearScaleFactor) * (wantQuestionFace ? fastRate : smoothRate)

          if (loaded.mouthNode) {
            loaded.mouthNode.scale.setScalar(mouthScaleFactor)
            loaded.mouthNode.visible = !wantQuestionFace && mouthScaleFactor > 0.015
          }
          if (loaded.tearLeftNode) {
            if (wantTears === 0 || tearScaleFactor < 0.99) {
              loaded.tearLeftNode.scale.set(tearScaleFactor, tearScaleFactor * 0.92, tearScaleFactor)
            }
            loaded.tearLeftNode.visible = !wantQuestionFace && tearScaleFactor > 0.015
          }
          if (loaded.tearRightNode) {
            if (wantTears === 0 || tearScaleFactor < 0.99) {
              loaded.tearRightNode.scale.set(tearScaleFactor, tearScaleFactor * 1.06, tearScaleFactor)
            }
            loaded.tearRightNode.visible = !wantQuestionFace && tearScaleFactor > 0.015
          }

          // Battery charging props remain hidden across all models and animations
          if (loaded.batteryGroupNode) {
            loaded.batteryGroupNode.visible = false
            loaded.batteryGroupNode.scale.setScalar(0)
          }
          for (const barNode of loaded.batteryBarNodes) {
            barNode.visible = false
          }
          if (loaded.chargerRootNode) {
            loaded.chargerRootNode.visible = false
            loaded.chargerRootNode.scale.setScalar(0)
          }
          if (loaded.chargerPlugNode) {
            loaded.chargerPlugNode.visible = false
          }
          if (loaded.cableNode) {
            loaded.cableNode.visible = false
          }
          if (loaded.eyeLeftNode) {
            loaded.eyeLeftNode.visible = !wantQuestionFace
            if (!wantQuestionFace && loaded.eyeLeftNode.scale.x < 0.02) {
              loaded.eyeLeftNode.scale.set(1, 1, 1)
            }
          }
          if (loaded.eyeRightNode) {
            loaded.eyeRightNode.visible = !wantQuestionFace
            if (!wantQuestionFace && loaded.eyeRightNode.scale.x < 0.02) {
              loaded.eyeRightNode.scale.set(1, 1, 1)
            }
          }
        }

        // Smoothly interpolate DeviceMotion tilt on outer tiltGroup (separated from skeletal & drag rotations)
        const targetTiltX = THREE.MathUtils.clamp(tiltRef.current.x, -0.4, 0.4)
        const targetTiltY = THREE.MathUtils.clamp(tiltRef.current.y, -0.4, 0.4)
        const tiltLerp = Math.min(1, delta * 8)
        tiltGroup.rotation.x = THREE.MathUtils.lerp(tiltGroup.rotation.x, targetTiltX, tiltLerp)
        tiltGroup.rotation.y = THREE.MathUtils.lerp(tiltGroup.rotation.y, targetTiltY, tiltLerp)

        // Smoothly interpolate horizontal finger drag rotation (Y-axis only), question-face tilt, & idle float
        const vel = dragVelocity.get()
        if (Math.abs(vel) > 0.0004) {
          dragYawTarget.set(dragYawTarget.get() + vel)
          dragVelocity.set(vel * 0.92)
        }
        dragYawCurrentRef.current += (dragYawTarget.get() - dragYawCurrentRef.current) * 0.18

        const targetTiltZ = wantQuestionFace ? 0.065 : 0
        loaded.pivot.rotation.y = THREE.MathUtils.lerp(loaded.pivot.rotation.y, dragYawCurrentRef.current, 0.14)
        loaded.pivot.rotation.z = THREE.MathUtils.lerp(loaded.pivot.rotation.z, targetTiltZ, 0.12)
        loaded.pivot.position.y = Math.sin(elapsed * 2.0) * 0.04

        renderer.render(scene, camera)
        gl.endFrameEXP()

        frameIdRef.current = requestAnimationFrame(renderLoop)
      }

      const startRenderLoop = () => {
        if (
          !mountedRef.current ||
          !isFocusedRef.current ||
          contextEpochRef.current !== contextEpoch ||
          frameIdRef.current !== null
        ) {
          return
        }
        lastTime = Date.now()
        renderLoop()
      }
      startRenderLoopRef.current = startRenderLoop
      startRenderLoop()
    } catch (error) {
      console.warn('Wally3DView error:', error)
      if (mountedRef.current) {
        setLoadError(error instanceof Error ? error.message : 'Failed to initialize 3D Wally')
      }
    }
  }

  return (
    <GestureDetector gesture={interactionGesture}>
      <View
        accessibilityHint="Drag left or right to rotate Wally, or tap to trigger a reaction"
        accessibilityLabel="Wally 3D companion"
        accessibilityRole="button"
        className={
          transparentBackground
            ? 'relative overflow-hidden'
            : 'relative overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800'
        }
        style={{
          height,
          width: '100%',
          backgroundColor: transparentBackground ? 'transparent' : isDark ? '#09090B' : '#F4F4F5',
        }}
      >
        <GLView
          msaaSamples={4}
          onContextCreate={(gl) => void handleContextCreate(gl)}
          style={{ width: '100%', height, backgroundColor: 'transparent' }}
        />

        {!isModelReady && !loadError ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <Spinner color={tintColor} size="lg" />
            <Text className="font-normal text-xs text-muted">Waking Wally 3D...</Text>
          </View>
        ) : null}

        {loadError ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 24,
            }}
          >
            <Text className="font-normal text-center text-xs text-red-500">{loadError}</Text>
          </View>
        ) : null}

        {showDebugChips ? (
          <>
            <View pointerEvents="none" style={{ position: 'absolute', bottom: 12, left: 12 }}>
              <Chip color="default" size="sm" variant="soft">
                <Chip.Label>{`Anim: ${activeClipLabel}`}</Chip.Label>
              </Chip>
            </View>

            <View pointerEvents="none" style={{ position: 'absolute', bottom: 12, right: 12 }}>
              <Chip color="default" size="sm" variant="soft">
                <Chip.Label>Tap Wally</Chip.Label>
              </Chip>
            </View>
          </>
        ) : null}
      </View>
    </GestureDetector>
  )
}
