import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useToast } from 'heroui-native/toast'
import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  type ImageSourcePropType,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { useCSSVariable, useUniwind } from 'uniwind'

import arcShot from '@/assets/skins/arc.png'
import arcticBotShot from '@/assets/skins/arctic-bot.png'
import bumblebeePopShot from '@/assets/skins/bumblebee-pop.png'
import cobaltMinimalShot from '@/assets/skins/cobalt-minimal.png'
import greenyShot from '@/assets/skins/greeny.png'
import midnightPandaShot from '@/assets/skins/midnight-panda.png'
import { triggerChipHaptic, triggerTapHaptic, useWallyAudio } from '@/features/caretaker/lib/feedback'
import {
  CAROUSEL_FLING_PROJECTION_S,
  CAROUSEL_ITEM_STRIDE,
  CAROUSEL_PAN_REACH,
  CAROUSEL_PAN_RESIST,
  CAROUSEL_SNAP_SPRING,
  cyclicCarouselDelta,
  groundTintForSkin,
  SKIN_EDITORIAL_SPECS,
  wrapCarouselIndex,
} from '@/features/caretaker/lib/customize-carousel'
import { Wally3DView } from '@/features/caretaker/ui/wally-3d-view'
import { pickReactionAnimation, type WallyAnimationName } from '@/features/caretaker/wally-animation'
import {
  $arcUnlocked,
  $wallySkin,
  DEFAULT_WALLY_SKIN,
  getWallySkinOption,
  isWallySkinUnlocked,
  resolveEffectiveWallySkin,
  setWallySkin,
  WALLY_SKIN_OPTIONS,
  type WallySkinId,
  type WallySkinOption,
} from '@/features/caretaker/wally-appearance'
import {
  $seekerSession,
  verifyWalletSeekerOwnership,
} from '@/features/wallet/seeker-verification'

const PREVIEW_LOOP_ANIMATIONS: readonly WallyAnimationName[] = ['Idle', 'Wave', 'Idle', 'Happy', 'Idle', 'Wink']
const LOOP_STEP_MS = 3400
const ARC_LOCKED_TOAST_ID = 'wally-arc-locked-toast'

const BOX_BASE_SIZE = 54
const BOX_SELECTED_SIZE = 68
const STRIP_STRIDE = 76
const STRIP_REACH = 3.2

const SKIN_SHOTS: Record<WallySkinId, ImageSourcePropType> = {
  'bumblebee-pop': bumblebeePopShot,
  'arctic-bot': arcticBotShot,
  'cobalt-minimal': cobaltMinimalShot,
  'midnight-panda': midnightPandaShot,
  arc: arcShot,
  greeny: greenyShot,
}

export default function CustomizeScreen() {
  const insets = useSafeAreaInsets()
  const { height, width } = useWindowDimensions()
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const [backgroundColor, surfaceColor, borderColor, accentColor, foregroundColor, mutedColor] = useCSSVariable([
    '--background',
    '--surface',
    '--border',
    '--accent',
    '--foreground',
    '--muted',
  ]) as [string, string, string, string, string, string]

  const savedSkinId = useStore($wallySkin)
  const arcUnlocked = useStore($arcUnlocked)
  const seekerSession = useStore($seekerSession)
  const wallet = useMobileWallet()
  const { toast } = useToast()
  const { playCelebrateSound, playTapSound } = useWallyAudio()

  const equippedSkinId = resolveEffectiveWallySkin(savedSkinId, arcUnlocked)
  const connectedAddress = wallet.account ? String(wallet.account.address) : null

  const total = WALLY_SKIN_OPTIONS.length
  const initialSlot = Math.max(
    0,
    WALLY_SKIN_OPTIONS.findIndex((item) => item.id === equippedSkinId),
  )

  const offset = useSharedValue(initialSlot)
  const panStart = useSharedValue(initialSlot)
  const panHome = useSharedValue(initialSlot)
  const panActivated = useSharedValue(0)

  const [previewSlot, setPreviewSlot] = useState(initialSlot)
  const [loopIndex, setLoopIndex] = useState(0)
  const [oneShotTrigger, setOneShotTrigger] = useState<{ name: WallyAnimationName; nonce: number } | null>(null)

  useAnimatedReaction(
    () => wrapCarouselIndex(Math.round(offset.get()), total),
    (index, previous) => {
      if (index !== previous) {
        scheduleOnRN(setPreviewSlot, index)
      }
    },
  )

  const settleOnSlot = useCallback(
    (rawTarget: number) => {
      offset.set(
        withSpring(rawTarget, CAROUSEL_SNAP_SPRING, (finished) => {
          'worklet'
          if (finished) {
            scheduleOnRN(setPreviewSlot, wrapCarouselIndex(rawTarget, total))
          }
        }),
      )
    },
    [offset, total],
  )

  const selectSlot = useCallback(
    (slot: number) => {
      triggerChipHaptic()
      playTapSound()
      cancelAnimation(offset)
      const here = Math.round(offset.get())
      settleOnSlot(here + cyclicCarouselDelta(slot, here, total))
    },
    [offset, playTapSound, settleOnSlot, total],
  )

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-10, 10])
        .failOffsetY([-28, 28])
        .maxPointers(1)
        .onBegin(() => {
          cancelAnimation(offset)
          panActivated.set(0)
          panStart.set(offset.get())
          panHome.set(Math.round(offset.get()))
        })
        .onStart(() => {
          panActivated.set(1)
        })
        .onUpdate((event) => {
          const home = panHome.get()
          const drift = panStart.get() - event.translationX / CAROUSEL_ITEM_STRIDE - home
          const over = Math.abs(drift) - CAROUSEL_PAN_REACH
          offset.set(
            over <= 0
              ? home + drift
              : home + Math.sign(drift) * (CAROUSEL_PAN_REACH + over / (1 + over * CAROUSEL_PAN_RESIST)),
          )
        })
        .onEnd((event) => {
          const slotsPerSecond = -event.velocityX / CAROUSEL_ITEM_STRIDE
          const projected = offset.get() + slotsPerSecond * CAROUSEL_FLING_PROJECTION_S
          const home = panHome.get()
          const target = Math.max(home - CAROUSEL_PAN_REACH, Math.min(home + CAROUSEL_PAN_REACH, projected))
          scheduleOnRN(settleOnSlot, Math.round(target))
        })
        .onFinalize((_event, success) => {
          if (!success && panActivated.get() === 1) {
            scheduleOnRN(settleOnSlot, Math.round(offset.get()))
          }
        }),
    [offset, panActivated, panHome, panStart, settleOnSlot],
  )

  useEffect(() => {
    const timer = setInterval(() => {
      setLoopIndex((prev) => (prev + 1) % PREVIEW_LOOP_ANIMATIONS.length)
    }, LOOP_STEP_MS)

    return () => clearInterval(timer)
  }, [])

  const previewOption = WALLY_SKIN_OPTIONS[previewSlot] ?? getWallySkinOption(DEFAULT_WALLY_SKIN)
  const previewSkinId = previewOption.id
  const isPreviewLocked = !isWallySkinUnlocked(previewSkinId, arcUnlocked)
  const isPreviewEquipped = !isPreviewLocked && previewSkinId === equippedSkinId
  const editorial = SKIN_EDITORIAL_SPECS[previewSkinId]
  const currentLoopAnimation = PREVIEW_LOOP_ANIMATIONS[loopIndex] ?? 'Idle'

  const groundColors = useMemo(
    () =>
      WALLY_SKIN_OPTIONS.map((option) =>
        groundTintForSkin(SKIN_EDITORIAL_SPECS[option.id].auraHex, isDark),
      ),
    [isDark],
  )

  const stageDriftStyle = useAnimatedStyle(() => {
    const snapped = Math.round(offset.get())
    const frac = offset.get() - snapped
    return {
      transform: [
        { translateX: -frac * 34 },
        { scale: 1 - Math.min(0.08, Math.abs(frac) * 0.08) },
      ],
    }
  })

  function triggerReaction(forcedName?: WallyAnimationName) {
    setOneShotTrigger((prev) => {
      const nextNonce = (prev?.nonce ?? 0) + 1
      return {
        name: forcedName ?? pickReactionAnimation(nextNonce),
        nonce: nextNonce,
      }
    })
  }

  function handlePressWally() {
    triggerTapHaptic()
    playTapSound()
    triggerReaction()
  }

  async function handleVerifySeekerAndUnlock() {
    if (!connectedAddress) {
      triggerChipHaptic()
      toast.show({
        id: ARC_LOCKED_TOAST_ID,
        label: 'Seeker Exclusive Skin',
        description: 'Connect a Solana Seeker wallet holding a Seeker Genesis Token to unlock Arc.',
        placement: 'bottom',
        variant: 'warning',
      })
      return
    }

    if (seekerSession.status === 'verifying') {
      return
    }

    triggerChipHaptic()
    const result = await verifyWalletSeekerOwnership({
      address: connectedAddress,
      signIn: wallet.signIn,
      force: true,
    })

    if (result.isSeeker) {
      playCelebrateSound()
      setWallySkin('arc')
      triggerReaction('Happy')
      toast.show({
        id: ARC_LOCKED_TOAST_ID,
        label: 'Seeker Verified · Arc Unlocked',
        description: 'Arc skin is now unlocked and equipped for your Seeker.',
        placement: 'bottom',
        variant: 'success',
      })
      return
    }

    if (result.status === 'not-seeker') {
      toast.show({
        id: ARC_LOCKED_TOAST_ID,
        label: 'Seeker Genesis Token Not Found',
        description: 'Arc is exclusive to verified Solana Seeker devices holding an SGT.',
        placement: 'bottom',
        variant: 'warning',
      })
    } else if (result.errorMessage) {
      toast.show({
        id: ARC_LOCKED_TOAST_ID,
        label: result.status === 'error' ? 'Verification Failed' : 'Sign-In Cancelled',
        description: result.errorMessage,
        placement: 'bottom',
        variant: 'warning',
      })
    }
  }

  function handlePrimaryButtonPress() {
    if (isPreviewLocked) {
      return
    }

    if (isPreviewEquipped) {
      triggerChipHaptic()
      triggerReaction('Wink')
      return
    }

    triggerTapHaptic()
    playCelebrateSound()
    if (setWallySkin(previewSkinId)) {
      triggerReaction('Happy')
    }
  }

  const isVerifying = isPreviewLocked && seekerSession.status === 'verifying'
  const ctaLabel = isPreviewLocked
    ? isVerifying
      ? 'Verifying Seeker...'
      : 'Equip Skin · Seeker Only'
    : isPreviewEquipped
      ? 'Equiped'
      : 'Equip Skin'

  const compact = height < 740
  const wordSize = Math.min(72, width * 0.175) * (compact ? 0.88 : 1)
  const stageHeight = compact ? 370 : 420
  const stageTop = Math.max(insets.top + 38, (height - 185 - stageHeight) / 2 + 6)
  const activeChips: readonly string[] = isPreviewLocked
    ? ['SEEKER ONLY', 'SGT REQUIRED', 'LOCKED']
    : editorial.chips

  return (
    <View className="flex-1 bg-background" style={{ backgroundColor }}>
      {/* Dynamic aura backdrop that interpolates smoothly with carousel offset */}
      <SkinStageBackdrop
        backgroundColor={backgroundColor}
        colors={groundColors}
        isDark={isDark}
        offset={offset}
        total={total}
      />

      <View style={StyleSheet.absoluteFill}>
        {/* Top Header Bar: Eyebrow + Counter (Pokeball layout) */}
        <View
          pointerEvents="box-none"
          style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}
        >
          <View>
            <Text className="text-[10px] font-extrabold tracking-[2px]" style={{ color: accentColor }}>
              YOUR BOT
            </Text>
            <Text className="text-xs font-semibold" style={{ color: mutedColor }}>
              Drag bot to spin · Swipe strip below
            </Text>
          </View>

          <View className="flex-row items-center gap-2.5">
            {equippedSkinId !== DEFAULT_WALLY_SKIN ? (
              <Pressable
                accessibilityLabel="Reset equipped skin"
                accessibilityRole="button"
                className="rounded-full border px-2.5 py-1"
                onPress={() => {
                  triggerChipHaptic()
                  setWallySkin(DEFAULT_WALLY_SKIN)
                  const defaultIdx = WALLY_SKIN_OPTIONS.findIndex((o) => o.id === DEFAULT_WALLY_SKIN)
                  if (defaultIdx >= 0) selectSlot(defaultIdx)
                  triggerReaction('Wave')
                }}
                style={{
                  backgroundColor: isDark ? 'rgba(35,35,37,0.82)' : 'rgba(255,255,255,0.82)',
                  borderColor,
                }}
              >
                <Text className="text-[10px] font-bold" style={{ color: accentColor }}>
                  Reset
                </Text>
              </Pressable>
            ) : null}

            <Text
              className="text-xs font-extrabold"
              style={[styles.countText, { color: mutedColor }]}
            >
              {`${String(previewSlot + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`}
            </Text>
          </View>
        </View>

        {/* Giant 2-Line Editorial Wordmark PRINTED BEHIND the 3D Wally */}
        <View
          pointerEvents="none"
          style={[
            styles.wordmarkSlot,
            { top: stageTop + stageHeight * 0.06 },
          ]}
        >
          <SkinWordmark
            foregroundColor={foregroundColor}
            hero={editorial.heroWord}
            isDark={isDark}
            isLocked={isPreviewLocked}
            size={wordSize}
            tail={editorial.tailWord}
          />
        </View>

        {/* Large Unclipped 3D Stage (drag left/right directly spins Wally around Y axis) */}
        <Animated.View
          style={[
            styles.stageSlot,
            {
              height: stageHeight,
              top: stageTop,
            },
            stageDriftStyle,
          ]}
        >
          <Wally3DView
            allowLockedPreview
            animationName={currentLoopAnimation}
            cameraZ={4.25}
            enableDragRotate
            height={stageHeight}
            mood="celebrating"
            oneShotTrigger={oneShotTrigger}
            onPressWally={handlePressWally}
            showDebugChips={false}
            skinId={previewSkinId}
            transparentBackground
          />

          {isPreviewLocked ? (
            <Pressable
              accessibilityLabel={
                connectedAddress ? 'Verify Seeker Genesis Token' : 'Locked for Seeker devices'
              }
              accessibilityRole="button"
              disabled={isVerifying}
              onPress={() => void handleVerifySeekerAndUnlock()}
              style={[
                styles.stageLockPill,
                {
                  bottom: compact ? 34 : 42,
                  backgroundColor: isDark ? 'rgba(24,24,27,0.92)' : 'rgba(255,255,255,0.94)',
                  borderColor: isDark ? '#3F3F46' : '#CBD5E1',
                },
              ]}
            >
              {isVerifying ? (
                <ActivityIndicator color={isDark ? '#A1A1AA' : '#4B5563'} size="small" />
              ) : (
                <Ionicons color={isDark ? '#A1A1AA' : '#4B5563'} name="lock-closed" size={14} />
              )}
              <Text className="text-xs font-bold" style={{ color: isDark ? '#E4E4E7' : '#374151' }}>
                {isVerifying ? 'Verifying Seeker...' : 'Special Skin for Seeker Users'}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>

        {/* Bottom Dock: swipe horizontally on the strip or tap boxes to switch skins */}
        <GestureDetector gesture={panGesture}>
          <View pointerEvents="box-none" style={styles.foot}>
            {/* Three Fact Chips */}
            <View className="flex-row flex-wrap items-center justify-center gap-2 px-4">
              {activeChips.map((chip) => (
                <View
                  key={`${previewSkinId}-${chip}`}
                  style={[
                    styles.factChip,
                    {
                      backgroundColor: isDark ? 'rgba(35,35,37,0.88)' : surfaceColor,
                      borderColor,
                    },
                  ]}
                >
                  <Text className="text-[10px] font-extrabold tracking-wider" style={{ color: foregroundColor }}>
                    {chip}
                  </Text>
                </View>
              ))}
            </View>

            {/* Robot Skin Boxes Strip ABOVE the Equip Button */}
            <View style={styles.stripSlot}>
              <RobotSkinStrip
                accentColor={accentColor}
                arcUnlocked={arcUnlocked}
                borderColor={borderColor}
                equippedSkinId={equippedSkinId}
                isDark={isDark}
                offset={offset}
                onPick={selectSlot}
                total={total}
              />
            </View>

            {/* Full-Width Padded Primary Button (Accent 1 bg + White text) */}
            <View style={styles.actionRow}>
              <EquipCtaButton
                accentColor={accentColor}
                isDark={isDark}
                isEquipped={isPreviewEquipped}
                isLocked={isPreviewLocked}
                isVerifying={isVerifying}
                label={ctaLabel}
                onPress={handlePrimaryButtonPress}
              />
            </View>
          </View>
        </GestureDetector>
      </View>
    </View>
  )
}

function SkinStageBackdrop({
  backgroundColor,
  colors,
  isDark,
  offset,
  total,
}: {
  backgroundColor: string
  colors: readonly string[]
  isDark: boolean
  offset: SharedValue<number>
  total: number
}) {
  const ramp = useMemo(() => [...colors, colors[0] ?? backgroundColor], [backgroundColor, colors])
  const stops = useMemo(() => ramp.map((_, index) => index), [ramp])

  const tintStyle = useAnimatedStyle(() => {
    const position = total > 0 ? ((offset.get() % total) + total) % total : 0
    return {
      backgroundColor: interpolateColor(position, stops, ramp),
    }
  })

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, tintStyle]} />
      <Svg height="100%" width="100%">
        <Defs>
          <LinearGradient id="customizeFade" x1="0%" x2="0%" y1="0%" y2="100%">
            <Stop offset="0%" stopColor={backgroundColor} stopOpacity={isDark ? '0.45' : '0.35'} />
            <Stop offset="34%" stopColor={backgroundColor} stopOpacity="0.0" />
            <Stop offset="70%" stopColor={backgroundColor} stopOpacity={isDark ? '0.45' : '0.5'} />
            <Stop offset="90%" stopColor={backgroundColor} stopOpacity="1" />
            <Stop offset="100%" stopColor={backgroundColor} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect fill="url(#customizeFade)" height="100%" width="100%" />
      </Svg>
    </View>
  )
}

function SkinWordmark({
  foregroundColor,
  hero,
  isDark,
  isLocked,
  size,
  tail,
}: {
  foregroundColor: string
  hero: string
  isDark: boolean
  isLocked: boolean
  size: number
  tail: string
}) {
  const enter = useSharedValue(0)

  useEffect(() => {
    enter.set(0)
    enter.set(
      withTiming(1, {
        duration: 280,
        easing: Easing.out(Easing.cubic),
      }),
    )
  }, [enter, hero, tail])

  const heroAnimStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: interpolate(enter.value, [0, 1], [10, 0]) }],
  }))

  return (
    <View pointerEvents="none" style={styles.wordmarkHost}>
      <Animated.Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={[
          styles.wordmarkHero,
          heroAnimStyle,
          {
            color: isLocked ? (isDark ? 'rgba(250,250,250,0.45)' : 'rgba(17,24,39,0.45)') : foregroundColor,
            fontSize: size,
            lineHeight: size * 1.06,
          },
        ]}
      >
        {hero}
      </Animated.Text>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={[
          styles.wordmarkTail,
          {
            color: isDark ? 'rgba(250,250,250,0.12)' : 'rgba(17,24,39,0.1)',
            fontSize: size,
            lineHeight: size * 1.02,
            marginTop: -size * 0.28,
          },
        ]}
      >
        {tail}
      </Text>
    </View>
  )
}

function RobotSkinStrip({
  accentColor,
  arcUnlocked,
  borderColor,
  equippedSkinId,
  isDark,
  offset,
  onPick,
  total,
}: {
  accentColor: string
  arcUnlocked: boolean
  borderColor: string
  equippedSkinId: WallySkinId
  isDark: boolean
  offset: SharedValue<number>
  onPick: (slot: number) => void
  total: number
}) {
  return (
    <View pointerEvents="box-none" style={styles.stripHost}>
      {WALLY_SKIN_OPTIONS.map((option, index) => (
        <RobotSkinThumb
          key={option.id}
          accentColor={accentColor}
          borderColor={borderColor}
          index={index}
          isDark={isDark}
          isEquipped={option.id === equippedSkinId && isWallySkinUnlocked(option.id, arcUnlocked)}
          isLocked={!isWallySkinUnlocked(option.id, arcUnlocked)}
          offset={offset}
          onPick={onPick}
          option={option}
          total={total}
        />
      ))}
    </View>
  )
}

const RobotSkinThumb = memo(function RobotSkinThumb({
  accentColor,
  borderColor,
  index,
  isDark,
  isEquipped,
  isLocked,
  offset,
  onPick,
  option,
  total,
}: {
  accentColor: string
  borderColor: string
  index: number
  isDark: boolean
  isEquipped: boolean
  isLocked: boolean
  offset: SharedValue<number>
  onPick: (slot: number) => void
  option: WallySkinOption
  total: number
}) {
  const handlePress = useCallback(() => onPick(index), [index, onPick])
  const editorial = SKIN_EDITORIAL_SPECS[option.id]

  const boxBg = isLocked
    ? isDark
      ? '#1E1E24'
      : '#D4D4D8'
    : isDark
      ? editorial.boxTintDark
      : editorial.boxTintLight

  const slotAnimStyle = useAnimatedStyle(() => {
    const delta = cyclicCarouselDelta(index, offset.get(), total)
    const dist = Math.abs(delta)
    const scale = interpolate(dist, [0, 1], [BOX_SELECTED_SIZE / BOX_BASE_SIZE, 1], 'clamp')
    const opacity = interpolate(dist, [0, 1.2, STRIP_REACH], [1, 0.72, 0], 'clamp')
    return {
      opacity,
      zIndex: dist < 0.5 ? 10 : Math.round(10 - dist),
      transform: [{ translateX: delta * STRIP_STRIDE }, { scale }],
    }
  })

  const ringAnimStyle = useAnimatedStyle(() => {
    const delta = cyclicCarouselDelta(index, offset.get(), total)
    const dist = Math.abs(delta)
    const isFocused = dist < 0.45
    return {
      borderColor: isFocused ? (isLocked ? (isDark ? '#71717A' : '#6B7280') : accentColor) : borderColor,
      borderWidth: isFocused ? 2.2 : 1,
    }
  })

  return (
    <Animated.View style={[styles.thumbSlot, slotAnimStyle]}>
      <Pressable
        accessibilityLabel={isLocked ? `${option.label} skin locked for Seeker` : `${option.label} skin`}
        accessibilityRole="button"
        hitSlop={8}
        onPress={handlePress}
      >
        <Animated.View style={[styles.thumbBox, { backgroundColor: boxBg }, ringAnimStyle]}>
          <Image
            resizeMode="contain"
            source={SKIN_SHOTS[option.id]}
            style={[styles.thumbImage, isLocked ? { opacity: 0.24 } : undefined]}
          />

          {isEquipped ? (
            <View style={[styles.equippedBadge, { backgroundColor: accentColor }]}>
              <Ionicons color="#FFFFFF" name="checkmark" size={9} />
            </View>
          ) : null}

          {isLocked ? (
            <View
              style={[
                styles.thumbLockOverlay,
                {
                  backgroundColor: isDark ? 'rgba(24,24,27,0.9)' : 'rgba(255,255,255,0.9)',
                  borderColor: isDark ? '#3F3F46' : '#CBD5E1',
                },
              ]}
            >
              <Ionicons color={isDark ? '#A1A1AA' : '#4B5563'} name="lock-closed" size={13} />
            </View>
          ) : null}
        </Animated.View>
      </Pressable>
    </Animated.View>
  )
})

function EquipCtaButton({
  accentColor,
  isDark,
  isEquipped,
  isLocked,
  isVerifying,
  label,
  onPress,
}: {
  accentColor: string
  isDark: boolean
  isEquipped: boolean
  isLocked: boolean
  isVerifying: boolean
  label: string
  onPress: () => void
}) {
  const pressScale = useSharedValue(1)

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }))

  const isButtonDisabled = isLocked || isVerifying
  const buttonBg = isLocked ? (isDark ? '#2E2E34' : '#D1D5DB') : accentColor
  const buttonTextColor = isLocked ? (isDark ? '#A1A1AA' : '#6B7280') : '#FFFFFF'

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        accessibilityState={{ disabled: isButtonDisabled }}
        disabled={isButtonDisabled}
        onPress={onPress}
        onPressIn={() => {
          if (!isButtonDisabled) {
            pressScale.set(withTiming(0.97, { duration: 90, easing: Easing.out(Easing.cubic) }))
          }
        }}
        onPressOut={() => {
          pressScale.set(withSpring(1, { damping: 16, stiffness: 280 }))
        }}
        style={[
          styles.ctaButton,
          {
            backgroundColor: buttonBg,
            elevation: isLocked ? 0 : 3,
            opacity: isLocked ? 0.72 : isEquipped ? 0.86 : 1,
            shadowOpacity: isLocked ? 0 : 0.24,
          },
        ]}
      >
        {isVerifying ? (
          <ActivityIndicator color={buttonTextColor} size="small" />
        ) : isLocked ? (
          <Ionicons color={buttonTextColor} name="lock-closed" size={16} />
        ) : isEquipped ? (
          <Ionicons color="#FFFFFF" name="checkmark-circle" size={18} />
        ) : null}
        <Text className="text-[15px] font-extrabold tracking-wide" style={{ color: buttonTextColor }}>
          {label}
        </Text>
        {!isLocked ? <View pointerEvents="none" style={styles.ctaTopHighlight} /> : null}
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  actionRow: {
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  countText: {
    fontVariant: ['tabular-nums'],
    letterSpacing: 1.2,
  },
  ctaButton: {
    alignItems: 'center',
    borderRadius: 17,
    elevation: 3,
    flexDirection: 'row',
    gap: 8,
    height: 54,
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 20,
    shadowColor: '#02A9EF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    width: '100%',
  },
  ctaTopHighlight: {
    backgroundColor: 'rgba(255,255,255,0.28)',
    height: StyleSheet.hairlineWidth,
    left: 14,
    position: 'absolute',
    right: 14,
    top: 0,
  },
  equippedBadge: {
    alignItems: 'center',
    borderRadius: 7,
    height: 14,
    justifyContent: 'center',
    position: 'absolute',
    right: 4,
    top: 4,
    width: 14,
  },
  factChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  foot: {
    bottom: 0,
    left: 0,
    paddingBottom: 14,
    position: 'absolute',
    right: 0,
    zIndex: 20,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 0,
    paddingHorizontal: 18,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 20,
  },
  stageLockPill: {
    alignItems: 'center',
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    bottom: 14,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    position: 'absolute',
  },
  stageSlot: {
    alignSelf: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    zIndex: 10,
  },
  stripHost: {
    alignItems: 'center',
    height: BOX_SELECTED_SIZE + 8,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
  },
  stripSlot: {
    height: BOX_SELECTED_SIZE + 8,
    marginTop: 14,
  },
  thumbBox: {
    alignItems: 'center',
    borderRadius: 16,
    height: BOX_BASE_SIZE,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    width: BOX_BASE_SIZE,
  },
  thumbImage: {
    height: BOX_BASE_SIZE - 6,
    width: BOX_BASE_SIZE - 6,
  },
  thumbLockOverlay: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    height: 24,
    justifyContent: 'center',
    position: 'absolute',
    width: 24,
  },
  thumbSlot: {
    height: BOX_BASE_SIZE,
    position: 'absolute',
    width: BOX_BASE_SIZE,
  },
  wordmarkHero: {
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -2.2,
  },
  wordmarkHost: {
    left: 0,
    paddingHorizontal: 16,
    position: 'absolute',
    right: 0,
  },
  wordmarkSlot: {
    left: 0,
    position: 'absolute',
    right: 0,
    zIndex: 1,
  },
  wordmarkTail: {
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -2,
  },
})
