import { useStore } from '@nanostores/react'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Accelerometer } from 'expo-sensors'
import { Chip } from 'heroui-native/chip'
import { Spinner } from 'heroui-native/spinner'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useSharedValue } from 'react-native-reanimated'
import * as THREE from 'three'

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
  shouldShowBattery,
  shouldShowCharger,
  shouldShowMouth,
  shouldShowTears,
  type WallyAnimationName,
} from '@/features/caretaker/wally-animation'
import { useCSSVariable, useUniwind } from 'uniwind'

export type FaceFeatureOverride = 'auto' | 'show' | 'hide'

const MOOD_GLOW_COLOR: Record<WallyMood, number> = {
  happy: 0x22c55e,
  alert: 0xf59e0b,
  worried: 0xef4444,
  sleeping: 0x64748b,
  celebrating: 0x38bdf8,
}

const CROSSFADE_SECONDS = 0.4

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

function resetFaceForClip(loaded: LoadedWallyModel, clipName: string) {
  const usePixel = isPixelClip(clipName)

  // Always restore Bot_Eyes_Pivot neutral glTF local transform (prevents Sleep drift)
  if (loaded.eyesPivotNode) {
    loaded.eyesPivotNode.position.set(0, 0.252, -0.009)
    loaded.eyesPivotNode.quaternion.identity()
    loaded.eyesPivotNode.scale.set(1, 1, 1)
  }

  if (loaded.pxFaceRootNode) {
    loaded.pxFaceRootNode.quaternion.identity()
    loaded.pxFaceRootNode.scale.set(1, 1, 1)
    loaded.pxFaceRootNode.visible = usePixel
  }

  for (const node of [...loaded.pxEyeNodes, ...loaded.pxMouthNodes, ...loaded.pxTearNodes]) {
    node.scale.set(0, 0, 0)
    node.visible = false
  }

  const legacyScale = usePixel ? 0 : 1
  if (loaded.eyeLeftNode) {
    loaded.eyeLeftNode.scale.setScalar(legacyScale)
    loaded.eyeLeftNode.visible = !usePixel
  }
  if (loaded.eyeRightNode) {
    loaded.eyeRightNode.scale.setScalar(legacyScale)
    loaded.eyeRightNode.visible = !usePixel
  }
  if (usePixel) {
    if (loaded.mouthNode) {
      loaded.mouthNode.scale.set(0, 0, 0)
      loaded.mouthNode.visible = false
    }
    if (loaded.tearLeftNode) {
      loaded.tearLeftNode.scale.set(0, 0, 0)
      loaded.tearLeftNode.visible = false
    }
    if (loaded.tearRightNode) {
      loaded.tearRightNode.scale.set(0, 0, 0)
      loaded.tearRightNode.visible = false
    }
    if (loaded.batteryGroupNode) {
      loaded.batteryGroupNode.scale.set(0, 0, 0)
      loaded.batteryGroupNode.visible = false
    }
    if (loaded.chargerRootNode) {
      loaded.chargerRootNode.scale.set(0, 0, 0)
      loaded.chargerRootNode.visible = false
    }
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
  oneShotTrigger?: { name: WallyAnimationName; nonce: number | string } | null
  questionFace?: boolean
  mouthOverride?: FaceFeatureOverride
  tearsOverride?: FaceFeatureOverride
  transparentBackground?: boolean
  showDebugChips?: boolean
  height?: number
  cameraZ?: number
  onPressWally?: () => void
}

export function Wally3DView(props: Wally3DViewProps) {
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
      modelVariant={activeSkinOption.modelVariant}
    />
  )
}

function Wally3DCanvas({
  activeSkinId,
  modelVariant,
  mood,
  animationName,
  enableDragRotate = true,
  oneShotTrigger,
  questionFace = false,
  mouthOverride = 'auto',
  tearsOverride = 'auto',
  transparentBackground = false,
  showDebugChips = true,
  height = 300,
  cameraZ = 4.1,
  onPressWally,
}: Wally3DViewProps & {
  activeSkinId: WallySkinId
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
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map())
  const currentActionRef = useRef<THREE.AnimationAction | null>(null)
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null)
  const skinTargetsRef = useRef<SkinMaterialTargets>({ eyes: [], pxEyes: [], face: [], shell: [], trim: [] })
  const skinIdRef = useRef<WallySkinId>(activeSkinId)
  const tiltTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const dragYawTarget = useSharedValue(0)
  const dragYawStart = useSharedValue(0)
  const dragVelocity = useSharedValue(0)
  const dragYawCurrentRef = useRef(0)
  const frameIdRef = useRef<number | null>(null)
  const mountedRef = useRef(true)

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
    return () => {
      mountedRef.current = false
      if (frameIdRef.current !== null) {
        cancelAnimationFrame(frameIdRef.current)
        frameIdRef.current = null
      }
    }
  }, [])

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
  }, [questionFace])

  useEffect(() => {
    mouthOverrideRef.current = mouthOverride
  }, [mouthOverride])

  useEffect(() => {
    tearsOverrideRef.current = tearsOverride
  }, [tearsOverride])

  // Subscribe to device accelerometer for subtle tilt parallax
  useEffect(() => {
    let subscription: { remove: () => void } | null = null
    let cancelled = false

    void Accelerometer.isAvailableAsync()
      .then((available) => {
        if (!available || cancelled) return
        Accelerometer.setUpdateInterval(100)
        subscription = Accelerometer.addListener(({ x, y }) => {
          tiltTargetRef.current = {
            x: Math.max(-0.22, Math.min(0.22, (y + 0.5) * 0.25)),
            y: Math.max(-0.3, Math.min(0.3, x * 0.35)),
          }
        })
      })
      .catch(() => {})

    return () => {
      cancelled = true
      subscription?.remove()
    }
  }, [])

  function playClip(name: WallyAnimationName, loopOnce: boolean, fadeSeconds = CROSSFADE_SECONDS) {
    const actions = actionsRef.current
    const fallbackName: WallyAnimationName | undefined =
      name === 'Wally_Hello' ? 'Wave' : name === 'Wally_Idle' ? 'Idle' : undefined
    const nextAction =
      actions.get(name) ?? (fallbackName ? actions.get(fallbackName) : undefined) ?? actions.get('Idle')
    if (!nextAction) return

    const prevAction = currentActionRef.current
    if (prevAction === nextAction && !loopOnce) {
      return
    }

    const switchingPixel = isPixelClip(name) || isPixelClip(activeClipRef.current)
    if (loadedModelRef.current && switchingPixel) {
      resetFaceForClip(loadedModelRef.current, name)
    }

    nextAction.enabled = true
    nextAction.reset()
    nextAction.setEffectiveTimeScale(1)
    nextAction.setEffectiveWeight(1)

    if (loopOnce) {
      nextAction.setLoop(THREE.LoopOnce, 1)
      nextAction.clampWhenFinished = true
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity)
      nextAction.clampWhenFinished = false
    }

    if (switchingPixel) {
      // Avoid cross-fading stepped Px_Eyes_* / Px_Mouth_* scale tracks so LED swaps stay crisp
      if (prevAction && prevAction !== nextAction) {
        prevAction.stop()
      }
      nextAction.play()
    } else if (prevAction && prevAction !== nextAction) {
      nextAction.play()
      prevAction.crossFadeTo(nextAction, fadeSeconds, false)
    } else {
      nextAction.fadeIn(fadeSeconds).play()
    }

    currentActionRef.current = nextAction
    activeClipRef.current = name
    setActiveClipLabel(formatAnimationLabel(name))
  }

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
        playClip('Idle', false, 0.3)
      } else {
        const fade = oneShotTrigger.name === 'WakeUp' ? 0.14 : 0.25
        playClip(oneShotTrigger.name, true, fade)
      }
      return
    }

    if (prevBase === 'Sleep' && animationName !== 'Sleep' && animationName !== 'WakeUp') {
      playClip('WakeUp', true, 0.14)
    } else if (prevBase !== animationName) {
      playClip(animationName, false)
    }
  }, [animationName, oneShotTrigger])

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
    try {
      if (!mountedRef.current) return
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
      if (!mountedRef.current) {
        renderer.dispose()
        return
      }

      loadedModelRef.current = loaded
      scene.add(loaded.pivot)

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
      mixerRef.current = mixer

      const actionMap = new Map<string, THREE.AnimationAction>()
      for (const [name, clip] of loaded.clipsByName.entries()) {
        actionMap.set(name, mixer.clipAction(clip))
      }
      actionsRef.current = actionMap

      mixer.addEventListener('finished', (event: { action?: THREE.AnimationAction }) => {
        if (!mountedRef.current) return
        if (event.action && currentActionRef.current && event.action !== currentActionRef.current) {
          return
        }
        playClip(baseAnimationRef.current, false, CROSSFADE_SECONDS)
      })

      // Start directly in the requested base state (e.g. Sleep when waking on open, or Idle)
      const initialBase = baseAnimationRef.current
      playClip(initialBase, false, 0.12)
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
            const fade = latestPending.name === 'WakeUp' ? 0.14 : CROSSFADE_SECONDS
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
        if (!mountedRef.current) {
          renderer.dispose()
          return
        }

        const now = Date.now()
        const delta = Math.min((now - lastTime) / 1000, 0.1)
        lastTime = now
        elapsed += delta

        mixer.update(delta)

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

          // Gate Sleep/WakeUp battery & charger visibility cleanly so 0.001 keyframes never leave specks
          const showBattery = !wantQuestionFace && shouldShowBattery(activeName)
          const showCharger = !wantQuestionFace && shouldShowCharger(activeName)
          if (loaded.batteryGroupNode) {
            loaded.batteryGroupNode.visible = showBattery && loaded.batteryGroupNode.scale.x > 0.02
            if (!showBattery) {
              loaded.batteryGroupNode.scale.setScalar(0)
            }
          }
          for (const barNode of loaded.batteryBarNodes) {
            barNode.visible = showBattery && barNode.scale.x > 0.02
          }
          if (loaded.chargerRootNode) {
            loaded.chargerRootNode.visible = showCharger && loaded.chargerRootNode.scale.x > 0.02
            if (!showCharger) {
              loaded.chargerRootNode.scale.setScalar(0)
            }
          }
          if (loaded.chargerPlugNode) {
            loaded.chargerPlugNode.visible = showCharger && loaded.chargerPlugNode.scale.x > 0.02
          }
          if (loaded.cableNode) {
            loaded.cableNode.visible = showCharger && loaded.cableNode.scale.x > 0.02
          }
          if (loaded.eyeLeftNode) {
            const hideForSleep = showBattery && loaded.eyeLeftNode.scale.x < 0.02
            loaded.eyeLeftNode.visible = !wantQuestionFace && !hideForSleep
            if (!showBattery && !wantQuestionFace && loaded.eyeLeftNode.scale.x < 0.02) {
              loaded.eyeLeftNode.scale.set(1, 1, 1)
            }
          }
          if (loaded.eyeRightNode) {
            const hideForSleep = showBattery && loaded.eyeRightNode.scale.x < 0.02
            loaded.eyeRightNode.visible = !wantQuestionFace && !hideForSleep
            if (!showBattery && !wantQuestionFace && loaded.eyeRightNode.scale.x < 0.02) {
              loaded.eyeRightNode.scale.set(1, 1, 1)
            }
          }
        }

        // Smoothly interpolate accelerometer tilt, horizontal finger drag rotation (Y-axis only), & idle float
        const vel = dragVelocity.get()
        if (Math.abs(vel) > 0.0004) {
          dragYawTarget.set(dragYawTarget.get() + vel)
          dragVelocity.set(vel * 0.92)
        }
        dragYawCurrentRef.current += (dragYawTarget.get() - dragYawCurrentRef.current) * 0.18

        const targetTiltZ = wantQuestionFace ? 0.065 : 0
        const targetRotationY = tiltTargetRef.current.y + dragYawCurrentRef.current
        loaded.pivot.rotation.y += (targetRotationY - loaded.pivot.rotation.y) * 0.14
        loaded.pivot.rotation.x += (tiltTargetRef.current.x - loaded.pivot.rotation.x) * 0.08
        loaded.pivot.rotation.z += (targetTiltZ - loaded.pivot.rotation.z) * 0.12
        loaded.pivot.position.y = Math.sin(elapsed * 2.0) * 0.04

        renderer.render(scene, camera)
        gl.endFrameEXP()

        frameIdRef.current = requestAnimationFrame(renderLoop)
      }

      renderLoop()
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
