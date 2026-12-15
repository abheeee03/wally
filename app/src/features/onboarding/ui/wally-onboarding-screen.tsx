import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import * as Haptics from 'expo-haptics'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as THREE from 'three'

import wallyAppIcon from '@/assets/icon/icon.png'
import { setDemoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { triggerChipHaptic, triggerMoodHaptic, useWallyAudio } from '@/features/caretaker/lib/feedback'
import { createStudioEnvTexture } from '@/features/caretaker/lib/load-glb-model'
import { loadOnboardingGlbScene } from '@/features/onboarding/lib/load-onboarding-scene'
import {
  BASE_CAMERA_SHIFT_RATIO,
  computeOnboardingCameraFov,
  ONBOARDING_ACT_TIMINGS,
  resolveCameraShiftRatio,
  resolveOnboardingAct,
  resolveOnboardingStage,
  resolveOnboardingTimelineTime,
  type OnboardingAct,
  type OnboardingStage,
} from '@/features/onboarding/lib/onboarding-timeline'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'

const OFF_WHITE_BG = '#F7F8FA'
const SPLASH_BG = '#208AEF'

export function WallyOnboardingScreen() {
  const wallet = useMobileWallet()
  const insets = useSafeAreaInsets()
  const { playCelebrateSound, playTapSound } = useWallyAudio()

  const [isSceneReady, setIsSceneReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [stage, setStage] = useState<OnboardingStage>('intro')

  const mountedRef = useRef(true)
  const contextEpochRef = useRef(0)
  const frameIdRef = useRef<number | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const mixerRef = useRef<THREE.AnimationMixer | null>(null)
  const elapsedRef = useRef(0)
  const currentActRef = useRef<OnboardingAct>(1)
  const stageRef = useRef<OnboardingStage>('intro')

  const cardOpacity = useSharedValue(0)
  const cardTranslateY = useSharedValue(340)
  const demoPressScale = useSharedValue(1)

  const showConnectModal = stage === 'connect' || loadError !== null

  useEffect(() => {
    if (!showConnectModal) {
      cardOpacity.set(0)
      cardTranslateY.set(340)
      return
    }

    cardOpacity.set(
      withTiming(1, {
        duration: 360,
        easing: Easing.out(Easing.cubic),
      }),
    )
    cardTranslateY.set(
      withSpring(0, {
        damping: 20,
        stiffness: 155,
        mass: 0.9,
      }),
    )
  }, [showConnectModal, cardOpacity, cardTranslateY])

  const cardAnimStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.get(),
    transform: [{ translateY: cardTranslateY.get() }],
  }))

  const demoButtonAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: demoPressScale.get() }],
  }))

  useEffect(() => {
    if (isSceneReady || loadError) {
      void SplashScreen.hideAsync()
    }
  }, [isSceneReady, loadError])

  useEffect(() => {
    const safetyTimer = setTimeout(() => {
      void SplashScreen.hideAsync()
    }, 6000)
    return () => clearTimeout(safetyTimer)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (frameIdRef.current !== null) {
        cancelAnimationFrame(frameIdRef.current)
        frameIdRef.current = null
      }
      setTimeout(() => {
        if (!mountedRef.current) {
          mixerRef.current?.stopAllAction()
          try {
            rendererRef.current?.dispose()
          } catch {
            // Ignore disposal errors when native GL context is already torn down
          }
          rendererRef.current = null
        }
      }, 0)
    }
  }, [])

  const handleSkipToConnect = useCallback(() => {
    triggerChipHaptic()
    playTapSound()
    if (elapsedRef.current < ONBOARDING_ACT_TIMINGS.connectPromptStart) {
      elapsedRef.current = ONBOARDING_ACT_TIMINGS.connectPromptStart
      currentActRef.current = 4
      stageRef.current = 'connect'
      setStage('connect')
    }
  }, [playTapSound])

  const handleContinueDemo = useCallback(() => {
    triggerChipHaptic()
    playCelebrateSound()
    setDemoWalletEnabled(true)
  }, [playCelebrateSound])

  async function handleContextCreate(gl: ExpoWebGLRenderingContext) {
    const contextEpoch = ++contextEpochRef.current
    try {
      if (!mountedRef.current) return
      if (frameIdRef.current !== null) {
        cancelAnimationFrame(frameIdRef.current)
        frameIdRef.current = null
      }
      mixerRef.current?.stopAllAction()
      if (rendererRef.current) {
        try {
          rendererRef.current.dispose()
        } catch {
          // Ignore stale Android EGL disposal errors
        }
        rendererRef.current = null
      }

      const width = Math.max(1, gl.drawingBufferWidth)
      const height = Math.max(1, gl.drawingBufferHeight)
      const precision = gl.getShaderPrecisionFormat?.(gl.VERTEX_SHADER, gl.HIGH_FLOAT)
      if (!precision) return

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
      renderer.setClearColor(0x000000, 0)
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.15

      const loaded = await loadOnboardingGlbScene()
      if (!mountedRef.current || contextEpochRef.current !== contextEpoch) {
        try {
          renderer.dispose()
        } catch {
          // Ignore stale disposal
        }
        return
      }

      const scene = new THREE.Scene()
      scene.environment = createStudioEnvTexture()
      scene.environmentIntensity = 1.15

      scene.add(new THREE.AmbientLight(0xffffff, 1.4))
      scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.05))

      const keyLight = new THREE.DirectionalLight(0xffffff, 2.15)
      keyLight.position.set(2.5, 4, 3.5)
      scene.add(keyLight)

      const fillLight = new THREE.DirectionalLight(0x7dd3fc, 1.05)
      fillLight.position.set(-3, 1.5, 2.5)
      scene.add(fillLight)

      const chamberLight = new THREE.PointLight(0x22d3ee, 2.0, 6.5)
      chamberLight.position.set(0, 0.85, 0.1)
      scene.add(chamberLight)

      scene.add(loaded.gltf.scene)

      const camera =
        loaded.camera ??
        (() => {
          const fallback = new THREE.PerspectiveCamera(46.4, width / height, 0.1, 100)
          fallback.position.set(0, 0.85, 3.6)
          fallback.lookAt(0, 0.65, 0)
          return fallback
        })()

      const aspect = width / height
      const baseFov = camera.fov || 46.4
      camera.fov = computeOnboardingCameraFov(baseFov, aspect)
      camera.aspect = aspect
      const initialOffsetY = Math.round(height * BASE_CAMERA_SHIFT_RATIO)
      camera.setViewOffset(width, height, 0, initialOffsetY, width, height)
      camera.updateProjectionMatrix()

      const mixer = new THREE.AnimationMixer(loaded.gltf.scene)
      mixerRef.current = mixer
      for (const clip of loaded.gltf.animations) {
        const action = mixer.clipAction(clip)
        action.setLoop(THREE.LoopRepeat, Infinity)
        action.play()
      }

      mixer.setTime(resolveOnboardingTimelineTime(elapsedRef.current))
      loaded.gltf.scene.updateMatrixWorld(true)
      renderer.render(scene, camera)
      gl.endFrameEXP()

      setIsSceneReady(true)

      let lastTime = Date.now()
      let lastAppliedOffsetY = initialOffsetY

      const renderLoop = () => {
        if (!mountedRef.current || contextEpochRef.current !== contextEpoch) {
          frameIdRef.current = null
          return
        }

        const now = Date.now()
        const delta = Math.min(Math.max(0, (now - lastTime) / 1000), 0.05)
        lastTime = now

        elapsedRef.current += delta
        const elapsed = elapsedRef.current

        const nextAct = resolveOnboardingAct(elapsed)
        if (nextAct !== currentActRef.current) {
          currentActRef.current = nextAct
          if (nextAct === 2) {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {})
          } else if (nextAct === 4) {
            triggerMoodHaptic('celebrating')
          }
        }

        const nextStage = resolveOnboardingStage(elapsed)
        if (nextStage !== stageRef.current) {
          stageRef.current = nextStage
          setStage(nextStage)
        }

        const timelineTime = resolveOnboardingTimelineTime(elapsed)
        mixer.setTime(timelineTime)

        if (elapsed < ONBOARDING_ACT_TIMINGS.shatterStart) {
          chamberLight.intensity = 1.6 + Math.sin(elapsed * 14) * 0.4
        } else if (elapsed < ONBOARDING_ACT_TIMINGS.shatterStart + 0.45) {
          const burst = 1 - (elapsed - ONBOARDING_ACT_TIMINGS.shatterStart) / 0.45
          chamberLight.intensity = 1.0 + burst * 4.0
        } else {
          chamberLight.intensity = 1.0
        }

        const targetOffsetY = Math.round(height * resolveCameraShiftRatio(elapsed))
        if (targetOffsetY !== lastAppliedOffsetY) {
          lastAppliedOffsetY = targetOffsetY
          camera.setViewOffset(width, height, 0, targetOffsetY, width, height)
          camera.updateProjectionMatrix()
        }

        renderer.render(scene, camera)
        gl.endFrameEXP()

        frameIdRef.current = requestAnimationFrame(renderLoop)
      }

      frameIdRef.current = requestAnimationFrame(renderLoop)
    } catch (error) {
      if (mountedRef.current && contextEpochRef.current === contextEpoch) {
        setLoadError(error instanceof Error ? error.message : 'Could not load 3D onboarding scene')
      }
    }
  }

  const showSplashOverlay = !isSceneReady && !loadError

  return (
    <View className="flex-1" style={{ backgroundColor: OFF_WHITE_BG }}>
      <StatusBar style={showSplashOverlay ? 'light' : 'dark'} />

      {/* Transparent 3D stage containing only Chamber + Wally */}
      {!loadError ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.canvasLayer]}>
          <GLView
            msaaSamples={4}
            onContextCreate={(gl) => void handleContextCreate(gl)}
            style={[StyleSheet.absoluteFill, styles.transparentGl]}
          />
        </View>
      ) : null}

      {/* Full splash screen with app logo while the 3D model loads (instead of a spinner) */}
      {showSplashOverlay ? (
        <Animated.View exiting={FadeOut.duration(220)} style={[StyleSheet.absoluteFill, styles.splashOverlay]}>
          <Image resizeMode="contain" source={wallyAppIcon} style={styles.splashLogo} />
        </Animated.View>
      ) : null}

      {/* Skip button only (no top act/charged text) */}
      {!showSplashOverlay && !showConnectModal ? (
        <Animated.View
          entering={FadeIn.duration(220)}
          exiting={FadeOut.duration(200)}
          pointerEvents="box-none"
          style={[styles.utilityRow, { paddingTop: insets.top + 10 }]}
        >
          <Pressable
            accessibilityLabel="Skip intro animation"
            accessibilityRole="button"
            hitSlop={10}
            onPress={handleSkipToConnect}
            style={({ pressed }) => [styles.skipPill, pressed ? { opacity: 0.68 } : undefined]}
          >
            <Text style={styles.skipPillText}>Skip</Text>
          </Pressable>
        </Animated.View>
      ) : null}

      {/* Upper changing headline: appears when Wally starts waving Hi, then changes to Connect prompt */}
      <View pointerEvents="none" style={[styles.upperHeader, { top: insets.top + 48 }]}>
        {stage === 'hi' ? (
          <Animated.View
            key="hi-headline"
            entering={FadeInDown.duration(360).springify()}
            exiting={FadeOutUp.duration(240)}
          >
            <Text style={styles.headlineText}>Hey, I&apos;m Wally</Text>
          </Animated.View>
        ) : null}

        {showConnectModal ? (
          <Animated.View
            key="connect-headline"
            entering={FadeInDown.duration(380).springify()}
            exiting={FadeOutUp.duration(200)}
          >
            <Text style={styles.headlineText}>Connect wallet to continue</Text>
          </Animated.View>
        ) : null}
      </View>

      {/* Bottom white modal card pushed up smoothly after Wally waves */}
      {showConnectModal ? (
        <Animated.View
          style={[
            styles.bottomCard,
            {
              paddingBottom: Math.max(insets.bottom, 16) + 20,
            },
            cardAnimStyle,
          ]}
        >
          <View className="items-center">
            <View style={styles.cardHandle} />
          </View>

          <Text style={styles.modalTitle}>Get Started</Text>

          <View style={styles.buttonStack}>
            <WalletUiConnectButton
              className="h-14 rounded-full px-6"
              connect={wallet.connect}
              onConnected={() => setDemoWalletEnabled(false)}
              size="lg"
            >
              Connect Your Wallet
            </WalletUiConnectButton>

            <Animated.View style={demoButtonAnimStyle}>
              <Pressable
                accessibilityLabel="Continue with Demo Wallet"
                accessibilityRole="button"
                onPress={handleContinueDemo}
                onPressIn={() => {
                  demoPressScale.set(withTiming(0.97, { duration: 90, easing: Easing.out(Easing.cubic) }))
                }}
                onPressOut={() => {
                  demoPressScale.set(withSpring(1, { damping: 16, stiffness: 280 }))
                }}
                style={styles.demoButton}
              >
                <Text style={styles.demoButtonText}>Continue with Demo Wallet</Text>
              </Pressable>
            </Animated.View>
          </View>
        </Animated.View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  bottomCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    bottom: 0,
    elevation: 24,
    left: 0,
    paddingHorizontal: 24,
    paddingTop: 14,
    position: 'absolute',
    right: 0,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    zIndex: 30,
  },
  buttonStack: {
    gap: 14,
  },
  canvasLayer: {
    zIndex: 1,
  },
  cardHandle: {
    backgroundColor: '#CBD5E1',
    borderRadius: 999,
    height: 4,
    marginBottom: 16,
    width: 42,
  },
  demoButton: {
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
    borderRadius: 999,
    borderWidth: 1.5,
    justifyContent: 'center',
    minHeight: 54,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  demoButtonText: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
    fontSize: 16,
  },
  headlineText: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 28,
    letterSpacing: -0.6,
    lineHeight: 34,
    textAlign: 'center',
  },
  modalTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 22,
    letterSpacing: -0.4,
    marginBottom: 20,
    textAlign: 'center',
  },
  skipPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.08)',
    borderColor: 'rgba(15, 23, 42, 0.14)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 15,
    paddingVertical: 7,
  },
  skipPillText: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
  },
  splashLogo: {
    borderRadius: 36,
    height: 180,
    width: 180,
  },
  splashOverlay: {
    alignItems: 'center',
    backgroundColor: SPLASH_BG,
    elevation: 50,
    justifyContent: 'center',
    zIndex: 50,
  },
  transparentGl: {
    backgroundColor: 'transparent',
  },
  upperHeader: {
    alignItems: 'center',
    elevation: 20,
    left: 0,
    paddingHorizontal: 24,
    position: 'absolute',
    right: 0,
    zIndex: 20,
  },
  utilityRow: {
    elevation: 25,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    left: 0,
    paddingHorizontal: 20,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 25,
  },
})
