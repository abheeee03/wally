import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { useToast } from 'heroui-native/toast'
import { type ComponentRef, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  type ImageSourcePropType,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCSSVariable, useUniwind } from 'uniwind'

import arcShot from '@/assets/skins/arc.png'
import arcticBotShot from '@/assets/skins/arctic-bot.png'
import bumblebeePopShot from '@/assets/skins/bumblebee-pop.png'
import cobaltMinimalShot from '@/assets/skins/cobalt-minimal.png'
import cyberMintShot from '@/assets/skins/cyber-mint.png'
import greenyShot from '@/assets/skins/greeny.png'
import lemonLimeShot from '@/assets/skins/lemon-lime.png'
import midnightPandaShot from '@/assets/skins/midnight-panda.png'
import { triggerChipHaptic, triggerTapHaptic, useWallyAudio } from '@/features/caretaker/lib/feedback'
import { Wally3DView } from '@/features/caretaker/ui/wally-3d-view'
import { SkyGradientBackdrop } from '@/features/caretaker/ui/wally-hero-backdrop'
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
  type SeekerSessionState,
} from '@/features/wallet/seeker-verification'

const PREVIEW_LOOP_ANIMATIONS: readonly WallyAnimationName[] = ['Idle', 'Wave', 'Idle', 'Happy', 'Idle', 'Wink']
const LOOP_STEP_MS = 3400
const ARC_LOCKED_TOAST_ID = 'wally-arc-locked-toast'
const CAROUSEL_ITEM_WIDTH = 86
const CAROUSEL_GAP = 10

const SKIN_SHOTS: Record<WallySkinId, ImageSourcePropType> = {
  'cyber-mint': cyberMintShot,
  'bumblebee-pop': bumblebeePopShot,
  'arctic-bot': arcticBotShot,
  'lemon-lime': lemonLimeShot,
  'cobalt-minimal': cobaltMinimalShot,
  'midnight-panda': midnightPandaShot,
  arc: arcShot,
  greeny: greenyShot,
}

const SKIN_EDITORIAL_COPY: Record<
  WallySkinId,
  { tier: string; subtitle: string; tags: [string, string]; tintBg: string; tintBgDark: string }
> = {
  'arctic-bot': {
    tier: 'Classic Edition',
    subtitle: 'Crisp pearl ceramic shell with icy cyan optics.',
    tags: ['# Pearl Ceramic', '# Ice Cyan'],
    tintBg: '#EBF8FF',
    tintBgDark: '#172330',
  },
  'cyber-mint': {
    tier: 'Classic Edition',
    subtitle: 'Matte charcoal armor lit with electric mint energy.',
    tags: ['# Neon Mint', '# Stealth Core'],
    tintBg: '#ECFDF5',
    tintBgDark: '#132721',
  },
  'bumblebee-pop': {
    tier: 'Classic Edition',
    subtitle: 'Warm sunlit yellow shell with high-contrast visor.',
    tags: ['# Warm Gold', '# High Energy'],
    tintBg: '#FEF9C3',
    tintBgDark: '#2A2311',
  },
  'lemon-lime': {
    tier: 'Classic Edition',
    subtitle: 'Bright butter yellow paired with emerald glow.',
    tags: ['# Fresh Citrus', '# Emerald Glow'],
    tintBg: '#F0FDF4',
    tintBgDark: '#17261C',
  },
  'cobalt-minimal': {
    tier: 'Classic Edition',
    subtitle: 'Clean royal blue finish with crisp snow visor.',
    tags: ['# Royal Cobalt', '# Clean Minimal'],
    tintBg: '#EFF6FF',
    tintBgDark: '#162136',
  },
  'midnight-panda': {
    tier: 'Classic Edition',
    subtitle: 'Deep slate armor contrasted against snow-white face.',
    tags: ['# Slate & Snow', '# Matte Finish'],
    tintBg: '#F1F5F9',
    tintBgDark: '#1B222C',
  },
  arc: {
    tier: 'Seeker Exclusive',
    subtitle: 'Carbon-fiber gunmetal armor, brass joints & cyan circuit core.',
    tags: ['# Seeker Only', '# Carbon Armor'],
    tintBg: '#F3E8FF',
    tintBgDark: '#23192D',
  },
  greeny: {
    tier: 'Premium 3D Skin',
    subtitle: 'Leaf-green sculpted armor, satin gold crests & lime core.',
    tags: ['# Gold Crests', '# Lime Reactor'],
    tintBg: '#ECFDF5',
    tintBgDark: '#14281B',
  },
}

function getLockedHeroSubtitle({
  connectedAddress,
  seekerSession,
}: {
  connectedAddress: string | null
  seekerSession: SeekerSessionState
}): string {
  if (!connectedAddress) {
    return 'Requires a Solana Seeker wallet with a Seeker Genesis Token.'
  }
  if (seekerSession.status === 'verifying') {
    return 'Checking your Seeker Genesis Token via Sign-In...'
  }
  if (seekerSession.status === 'not-seeker') {
    return 'Seeker Genesis Token not found. Exclusive to Seeker owners.'
  }
  if (seekerSession.status === 'error' && seekerSession.errorMessage) {
    return seekerSession.errorMessage
  }
  return 'Sign in with Solana to verify Seeker ownership and unlock Arc.'
}

export default function CustomizeScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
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

  const [previewSkinId, setPreviewSkinId] = useState<WallySkinId>(equippedSkinId)
  const [loopIndex, setLoopIndex] = useState(0)
  const [oneShotTrigger, setOneShotTrigger] = useState<{ name: WallyAnimationName; nonce: number } | null>(null)

  const carouselRef = useRef<ComponentRef<typeof ScrollView>>(null)

  useEffect(() => {
    const timer = setInterval(() => {
      setLoopIndex((prev) => (prev + 1) % PREVIEW_LOOP_ANIMATIONS.length)
    }, LOOP_STEP_MS)

    return () => clearInterval(timer)
  }, [])

  // Center the carousel on initial mount onto the currently equipped skin
  useEffect(() => {
    const idx = WALLY_SKIN_OPTIONS.findIndex((item) => item.id === equippedSkinId)
    if (idx > 0) {
      const x = Math.max(0, idx * (CAROUSEL_ITEM_WIDTH + CAROUSEL_GAP) - 90)
      const timer = setTimeout(() => {
        carouselRef.current?.scrollTo({ x, animated: false })
      }, 60)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [equippedSkinId])

  const currentLoopAnimation = PREVIEW_LOOP_ANIMATIONS[loopIndex] ?? 'Idle'
  const previewSkinOption = getWallySkinOption(previewSkinId)
  const isPreviewLocked = !isWallySkinUnlocked(previewSkinId, arcUnlocked)
  const isPreviewEquipped = !isPreviewLocked && previewSkinId === equippedSkinId
  const stageSkinId = resolveEffectiveWallySkin(previewSkinId, arcUnlocked)
  const editorial = SKIN_EDITORIAL_COPY[previewSkinId]

  function triggerReaction(forcedName?: WallyAnimationName) {
    setOneShotTrigger((prev) => {
      const nextNonce = (prev?.nonce ?? 0) + 1
      return {
        name: forcedName ?? pickReactionAnimation(nextNonce),
        nonce: nextNonce,
      }
    })
  }

  function handleSelectPreview(skinId: WallySkinId, index: number) {
    triggerChipHaptic()
    playTapSound()
    setPreviewSkinId(skinId)

    const targetX = Math.max(0, index * (CAROUSEL_ITEM_WIDTH + CAROUSEL_GAP) - 110)
    carouselRef.current?.scrollTo({ x: targetX, animated: true })

    if (isWallySkinUnlocked(skinId, arcUnlocked)) {
      triggerReaction()
    }
  }

  function handlePressWally() {
    triggerTapHaptic()
    playTapSound()
    triggerReaction()
  }

  function handleCycleAnimation() {
    triggerChipHaptic()
    setLoopIndex((prev) => (prev + 1) % PREVIEW_LOOP_ANIMATIONS.length)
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
      setPreviewSkinId('arc')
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
      void handleVerifySeekerAndUnlock()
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

  function handleBackPress() {
    triggerChipHaptic()
    if (router.canGoBack()) {
      router.back()
    } else {
      router.replace('/')
    }
  }

  const isVerifying = isPreviewLocked && seekerSession.status === 'verifying'
  const ctaLabel = isPreviewLocked
    ? isVerifying
      ? 'Verifying Seeker...'
      : connectedAddress
        ? seekerSession.status === 'not-seeker'
          ? 'Re-check Seeker'
          : 'Verify Seeker to Unlock'
        : 'Locked · Seeker Only'
    : isPreviewEquipped
      ? 'Equiped'
      : 'Equip Skin'

  return (
    <View className="flex-1 bg-background" style={{ backgroundColor }}>
      {/* Upper Editorial Hero Stage inspired by reference */}
      <View className="relative flex-1 overflow-hidden" style={{ paddingTop: insets.top + 6 }}>
        <SkyGradientBackdrop isDark={isDark} />

        {/* Header Row: Back + Eyebrow + Headline */}
        <View className="z-20 px-5">
          <View className="flex-row items-center justify-between">
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              className="h-9 w-9 items-center justify-center rounded-full"
              onPress={handleBackPress}
              style={{
                backgroundColor: isDark ? 'rgba(35,35,37,0.7)' : 'rgba(255,255,255,0.75)',
              }}
            >
              <Ionicons color={foregroundColor} name="chevron-back" size={20} />
            </Pressable>

            <View className="flex-row items-center gap-2">
              {equippedSkinId !== DEFAULT_WALLY_SKIN ? (
                <Pressable
                  accessibilityLabel="Reset equipped skin to default"
                  accessibilityRole="button"
                  className="rounded-full border px-3 py-1"
                  onPress={() => {
                    triggerChipHaptic()
                    setWallySkin(DEFAULT_WALLY_SKIN)
                    setPreviewSkinId(DEFAULT_WALLY_SKIN)
                    triggerReaction('Wave')
                  }}
                  style={{
                    backgroundColor: isDark ? 'rgba(35,35,37,0.82)' : 'rgba(255,255,255,0.86)',
                    borderColor,
                  }}
                >
                  <Text className="text-[11px] font-semibold" style={{ color: accentColor }}>
                    Reset
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityLabel="Cycle preview pose"
                accessibilityRole="button"
                className="h-9 w-9 items-center justify-center rounded-full border"
                onPress={handleCycleAnimation}
                style={{
                  backgroundColor: isDark ? 'rgba(35,35,37,0.82)' : 'rgba(255,255,255,0.86)',
                  borderColor,
                }}
              >
                <Ionicons color={accentColor} name="sparkles-outline" size={17} />
              </Pressable>
            </View>
          </View>

          <View className="mt-2.5">
            <Text className="text-sm font-medium" style={{ color: mutedColor }}>
              Wally&apos;s Wardrobe
            </Text>
            <Text className="mt-0.5 text-[24px] font-extrabold tracking-tight" style={{ color: foregroundColor }}>
              Choose a skin for Wally
            </Text>
          </View>
        </View>

        {/* Hero Split Stage: Floating Trait Bubbles + Left Identity / Right 3D Wally */}
        <View className="relative flex-1 justify-between px-5 pb-4 pt-3">
          {/* 3D Bot positioned slightly right so editorial copy sits cleanly on the left */}
          <View pointerEvents="box-none" style={styles.heroModelWrapper}>
            <Wally3DView
              animationName={currentLoopAnimation}
              cameraZ={3.65}
              height={264}
              mood="celebrating"
              oneShotTrigger={oneShotTrigger}
              onPressWally={handlePressWally}
              showDebugChips={false}
              skinId={stageSkinId}
              transparentBackground
            />

            {isPreviewLocked ? (
              <View
                style={[
                  styles.stageLockOverlay,
                  {
                    backgroundColor: isDark ? 'rgba(24,24,27,0.9)' : 'rgba(255,255,255,0.92)',
                    borderColor: isDark ? '#3F3F46' : '#CBD5E1',
                  },
                ]}
              >
                <Ionicons color={isDark ? '#A1A1AA' : '#4B5563'} name="lock-closed" size={14} />
                <Text className="text-[11px] font-bold" style={{ color: isDark ? '#D4D4D8' : '#374151' }}>
                  Seeker Locked
                </Text>
              </View>
            ) : null}
          </View>

          {/* Top-left Speech Bubble Tags */}
          <View className="z-10 items-start gap-2" style={{ maxWidth: '54%' }}>
            {editorial.tags.map((tag, idx) => (
              <View
                key={`${previewSkinId}-tag-${idx}`}
                style={[
                  styles.speechBubble,
                  {
                    backgroundColor: isDark ? '#27272A' : '#4B5563',
                    marginLeft: idx === 0 ? 18 : 0,
                  },
                ]}
              >
                <Text className="text-[11px] font-bold text-white">{tag}</Text>
              </View>
            ))}
          </View>

          {/* Bottom-left Selected Skin Details */}
          <View className="z-10" style={{ maxWidth: '54%' }}>
            <View className="flex-row items-center gap-1.5">
              {isPreviewLocked ? (
                <Ionicons color={mutedColor} name="lock-closed" size={11} />
              ) : null}
              <Text
                className="text-xs font-bold uppercase tracking-wide"
                style={{
                  color: isPreviewLocked
                    ? mutedColor
                    : previewSkinOption.isPremium
                      ? accentColor
                      : mutedColor,
                }}
              >
                {isPreviewLocked ? 'Seeker Exclusive · Locked' : editorial.tier}
              </Text>
            </View>

            <Text className="mt-0.5 text-[22px] font-extrabold" style={{ color: foregroundColor }}>
              {previewSkinOption.label}
            </Text>

            <Text className="mt-1 text-xs font-normal leading-snug" style={{ color: mutedColor }} numberOfLines={3}>
              {isPreviewLocked
                ? getLockedHeroSubtitle({ connectedAddress, seekerSession })
                : editorial.subtitle}
            </Text>

            {/* Palette Swatch Dots */}
            <View className="mt-2 flex-row items-center gap-1.5">
              {(isPreviewLocked
                ? ['#52525B', '#71717A', '#9CA3AF']
                : [
                    previewSkinOption.outerBody,
                    previewSkinOption.insideFace,
                    previewSkinOption.eyesAndMouth,
                  ]
              ).map((swatch, idx) => (
                <View
                  key={`${previewSkinId}-hero-swatch-${idx}`}
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: swatch,
                    borderColor,
                    borderWidth: 1,
                  }}
                />
              ))}
            </View>
          </View>
        </View>
      </View>

      {/* Bottom Sheet Area: Horizontal Carousel of Real Bot Shots + Full-Width Accent 1 CTA */}
      <View
        className="border-t pt-4"
        style={{
          backgroundColor: surfaceColor,
          borderTopColor: borderColor,
          paddingBottom: 14,
        }}
      >
        <ScrollView
          ref={carouselRef}
          contentContainerStyle={{
            paddingHorizontal: 18,
            gap: CAROUSEL_GAP,
            paddingVertical: 4,
          }}
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {WALLY_SKIN_OPTIONS.map((option, index) => {
            const isLocked = !isWallySkinUnlocked(option.id, arcUnlocked)
            const isSelected = option.id === previewSkinId
            const isEquipped = !isLocked && option.id === equippedSkinId
            return (
              <SkinCarouselBox
                key={option.id}
                accentColor={accentColor}
                borderColor={borderColor}
                foregroundColor={foregroundColor}
                isDark={isDark}
                isEquipped={isEquipped}
                isLocked={isLocked}
                isSelected={isSelected}
                mutedColor={mutedColor}
                onPress={() => handleSelectPreview(option.id, index)}
                option={option}
              />
            )
          })}
        </ScrollView>

        <Text className="mt-3 text-center text-xs font-medium" style={{ color: mutedColor }}>
          {isPreviewLocked
            ? 'Verified Seeker Genesis Token unlocks Arc'
            : 'You can change Wally’s skin anytime'}
        </Text>

        {/* Full-Width Primary CTA Button with horizontal padding */}
        <View className="mt-2.5 px-5">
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
    </View>
  )
}

function SkinCarouselBox({
  accentColor,
  borderColor,
  foregroundColor,
  isDark,
  isEquipped,
  isLocked,
  isSelected,
  mutedColor,
  onPress,
  option,
}: {
  accentColor: string
  borderColor: string
  foregroundColor: string
  isDark: boolean
  isEquipped: boolean
  isLocked: boolean
  isSelected: boolean
  mutedColor: string
  onPress: () => void
  option: WallySkinOption
}) {
  const pressScale = useSharedValue(1)

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }))

  const copy = SKIN_EDITORIAL_COPY[option.id]
  const boxBackground = isLocked
    ? isDark
      ? '#1E1E24'
      : '#E5E7EB'
    : isDark
      ? copy.tintBgDark
      : copy.tintBg

  const boxBorderColor = isSelected
    ? isLocked
      ? isDark
        ? '#71717A'
        : '#6B7280'
      : accentColor
    : isLocked
      ? isDark
        ? '#2E2E36'
        : '#D1D5DB'
      : borderColor

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityLabel={isLocked ? `${option.label} skin locked for Seeker` : `${option.label} skin`}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        onPress={onPress}
        onPressIn={() => {
          pressScale.set(withTiming(0.94, { duration: 85 }))
        }}
        onPressOut={() => {
          pressScale.set(withSpring(1, { damping: 15, stiffness: 260 }))
        }}
        style={{ width: CAROUSEL_ITEM_WIDTH, alignItems: 'center' }}
      >
        <View
          style={[
            styles.carouselBox,
            {
              backgroundColor: boxBackground,
              borderColor: boxBorderColor,
              borderWidth: isSelected ? 2.5 : 1,
            },
          ]}
        >
          <Image
            resizeMode="contain"
            source={SKIN_SHOTS[option.id]}
            style={[styles.carouselImage, isLocked ? { opacity: 0.26 } : undefined]}
          />

          {/* Equipped check badge */}
          {isEquipped ? (
            <View style={[styles.equippedDot, { backgroundColor: accentColor }]}>
              <Ionicons color="#FFFFFF" name="checkmark" size={10} />
            </View>
          ) : null}

          {/* Locked overlay badge for non-Seeker Arc */}
          {isLocked ? (
            <View
              style={[
                styles.carouselLockBadge,
                {
                  backgroundColor: isDark ? 'rgba(24,24,27,0.9)' : 'rgba(255,255,255,0.92)',
                  borderColor: isDark ? '#3F3F46' : '#CBD5E1',
                },
              ]}
            >
              <Ionicons color={isDark ? '#A1A1AA' : '#4B5563'} name="lock-closed" size={15} />
            </View>
          ) : null}
        </View>

        <Text
          className="mt-1.5 text-center text-[11px] font-bold"
          numberOfLines={1}
          style={{
            color: isLocked ? mutedColor : isSelected ? foregroundColor : mutedColor,
          }}
        >
          {option.label}
        </Text>
      </Pressable>
    </Animated.View>
  )
}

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

  const buttonBg = isLocked ? (isDark ? '#3F3F46' : '#9CA3AF') : accentColor

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        accessibilityState={{ disabled: isVerifying }}
        disabled={isVerifying}
        onPress={onPress}
        onPressIn={() => {
          pressScale.set(withTiming(0.98, { duration: 80 }))
        }}
        onPressOut={() => {
          pressScale.set(withSpring(1, { damping: 16, stiffness: 280 }))
        }}
        style={[
          styles.ctaButton,
          {
            backgroundColor: buttonBg,
            opacity: isEquipped ? 0.85 : 1,
          },
        ]}
      >
        {isVerifying ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : isLocked ? (
          <Ionicons color="#FFFFFF" name="lock-closed" size={16} />
        ) : isEquipped ? (
          <Ionicons color="#FFFFFF" name="checkmark-circle" size={18} />
        ) : null}
        <Text className="text-base font-extrabold text-white">{label}</Text>
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  carouselBox: {
    alignItems: 'center',
    borderRadius: 20,
    height: CAROUSEL_ITEM_WIDTH,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    width: CAROUSEL_ITEM_WIDTH,
  },
  carouselImage: {
    height: 76,
    width: 76,
  },
  carouselLockBadge: {
    alignItems: 'center',
    borderRadius: 15,
    borderWidth: 1,
    height: 30,
    justifyContent: 'center',
    position: 'absolute',
    width: 30,
  },
  ctaButton: {
    alignItems: 'center',
    borderRadius: 16,
    elevation: 3,
    flexDirection: 'row',
    gap: 8,
    height: 54,
    justifyContent: 'center',
    paddingHorizontal: 20,
    shadowColor: '#02A9EF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    width: '100%',
  },
  equippedDot: {
    alignItems: 'center',
    borderRadius: 9,
    height: 18,
    justifyContent: 'center',
    position: 'absolute',
    right: 6,
    top: 6,
    width: 18,
  },
  heroModelWrapper: {
    bottom: 0,
    justifyContent: 'center',
    position: 'absolute',
    right: -24,
    top: 0,
    width: '72%',
  },
  speechBubble: {
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 12,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    elevation: 2,
    paddingHorizontal: 10,
    paddingVertical: 5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 5,
  },
  stageLockOverlay: {
    alignItems: 'center',
    alignSelf: 'center',
    borderRadius: 16,
    borderWidth: 1,
    bottom: 14,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    position: 'absolute',
  },
})
