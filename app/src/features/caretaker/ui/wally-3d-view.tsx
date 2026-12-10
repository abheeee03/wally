import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Accelerometer } from 'expo-sensors'
import { Chip } from 'heroui-native/chip'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import * as THREE from 'three'

import { loadWallyGlbModel } from '@/features/caretaker/lib/load-glb-model'
import type { WallyMood } from '@/features/caretaker/types'
import {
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

export function Wally3DView({
  mood,
  animationName,
  oneShotTrigger,
  questionFace = false,
  mouthOverride = 'auto',
  tearsOverride = 'auto',
  transparentBackground = false,
  showDebugChips = true,
  height = 260,
  cameraZ = 4.1,
  onPressWally,
}: {
  mood: WallyMood
  animationName: WallyAnimationName
  oneShotTrigger?: { name: WallyAnimationName; nonce: number | string } | null
  questionFace?: boolean
  mouthOverride?: FaceFeatureOverride
  tearsOverride?: FaceFeatureOverride
  transparentBackground?: boolean
  showDebugChips?: boolean
  height?: number
  cameraZ?: number
  onPressWally?: () => void
}) {
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const tintColor = useCSSVariable('--accent') as string
  const [isModelReady, setIsModelReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeClipLabel, setActiveClipLabel] = useState<string>(animationName)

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
  const mixerRef = useRef<THREE.AnimationMixer | null>(null)
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map())
  const currentActionRef = useRef<THREE.AnimationAction | null>(null)
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null)
  const tiltTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const frameIdRef = useRef<number | null>(null)
  const mountedRef = useRef(true)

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
    const nextAction = actions.get(name) ?? actions.get('Idle')
    if (!nextAction) return

    const prevAction = currentActionRef.current
    if (prevAction === nextAction && !loopOnce) {
      return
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

    if (prevAction && prevAction !== nextAction) {
      nextAction.play()
      prevAction.crossFadeTo(nextAction, fadeSeconds, false)
    } else {
      nextAction.fadeIn(fadeSeconds).play()
    }

    currentActionRef.current = nextAction
    activeClipRef.current = name
    setActiveClipLabel(name)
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
      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100)
      camera.position.set(0, 0.1, cameraZRef.current)
      camera.lookAt(0, -0.05, 0)

      const ambientLight = new THREE.AmbientLight(0xffffff, 1.4)
      scene.add(ambientLight)

      const keyLight = new THREE.DirectionalLight(0xffffff, 2.0)
      keyLight.position.set(2.5, 4, 3.5)
      scene.add(keyLight)

      const fillLight = new THREE.DirectionalLight(0xa5f3fc, 0.9)
      fillLight.position.set(-3, 1.5, 2)
      scene.add(fillLight)

      const rimLight = new THREE.DirectionalLight(MOOD_GLOW_COLOR[moodRef.current], 1.5)
      rimLight.position.set(0, 2.5, -3)
      scene.add(rimLight)
      rimLightRef.current = rimLight

      const loaded = await loadWallyGlbModel()
      if (!mountedRef.current) {
        renderer.dispose()
        return
      }

      scene.add(loaded.pivot)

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

        // Smoothly gate mouth, tears, and pixelated "?" face based on active animation + overrides
        const activeName = activeClipRef.current
        const wantQuestionFace = questionFaceRef.current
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
        const fastRate = Math.min(1, delta * 16)
        mouthScaleFactor += (wantMouth - mouthScaleFactor) * (wantQuestionFace ? fastRate : smoothRate)
        tearScaleFactor += (wantTears - tearScaleFactor) * (wantQuestionFace ? fastRate : smoothRate)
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

        // Smoothly interpolate accelerometer tilt, curious "?" head tilt, and idle breathing float
        const targetTiltZ = wantQuestionFace ? 0.065 : 0
        loaded.pivot.rotation.y += (tiltTargetRef.current.y - loaded.pivot.rotation.y) * 0.08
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
    <Pressable
      accessibilityHint="Tap Wally to trigger a reaction"
      accessibilityLabel="Wally 3D companion"
      accessibilityRole="button"
      className={
        transparentBackground
          ? 'relative overflow-hidden'
          : 'relative overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800'
      }
      onPress={onPressWally}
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
          <ActivityIndicator color={tintColor} size="large" />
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
    </Pressable>
  )
}
