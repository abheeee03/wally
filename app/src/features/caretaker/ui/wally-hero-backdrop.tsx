import { useEffect } from 'react'
import { StyleSheet, Text, type TextStyle, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { useCSSVariable } from 'uniwind'

import type { WallyMood } from '@/features/caretaker/types'

export interface MoodBackdropPalette {
  light: [string, string]
  dark: [string, string]
  glowLight: string
  glowDark: string
  accent: string
  borderLight: string
  borderDark: string
}

export const MOOD_BACKDROP_STOPS: Record<WallyMood, MoodBackdropPalette> = {
  happy: {
    light: ['#7DE7DC', '#D4F7F1'],
    dark: ['#0A3436', '#101C20'],
    glowLight: '#22C55E',
    glowDark: '#14B8A6',
    accent: '#10B981',
    borderLight: '#A7F3D0',
    borderDark: '#134E4A',
  },
  alert: {
    light: ['#FCD68A', '#FEF1D2'],
    dark: ['#3E2507', '#1B150E'],
    glowLight: '#F59E0B',
    glowDark: '#F59E0B',
    accent: '#F59E0B',
    borderLight: '#FDE68A',
    borderDark: '#78350F',
  },
  worried: {
    light: ['#FCA5A5', '#FCE4E6'],
    dark: ['#3D1118', '#1A1014'],
    glowLight: '#EF4444',
    glowDark: '#EF4444',
    accent: '#EF4444',
    borderLight: '#FECACA',
    borderDark: '#7F1D1D',
  },
  celebrating: {
    light: ['#6ECEFF', '#D2EEFC'],
    dark: ['#0A314C', '#101B27'],
    glowLight: '#38BDF8',
    glowDark: '#38BDF8',
    accent: '#0EA5E9',
    borderLight: '#BAE6FD',
    borderDark: '#0C4A6E',
  },
  sleeping: {
    light: ['#CBD5E1', '#E6EDF5'],
    dark: ['#171F2C', '#10141C'],
    glowLight: '#64748B',
    glowDark: '#64748B',
    accent: '#64748B',
    borderLight: '#CBD5E1',
    borderDark: '#334155',
  },
}

export function SkyGradientBackdrop({ isDark, mood = 'happy' }: { isDark: boolean; mood?: WallyMood }) {
  const backgroundColor = useCSSVariable('--background') as string
  const palette = MOOD_BACKDROP_STOPS[mood]
  const [topStop, midStop] = isDark ? palette.dark : palette.light
  const glowColor = isDark ? palette.glowDark : palette.glowLight

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg height="100%" width="100%">
        <Defs>
          <LinearGradient id="wallySkyGradient" x1="0%" x2="80%" y1="0%" y2="100%">
            <Stop offset="0%" stopColor={topStop} stopOpacity="1" />
            <Stop offset="24%" stopColor={midStop} stopOpacity="1" />
            <Stop offset="54%" stopColor={backgroundColor} stopOpacity="1" />
          </LinearGradient>
          <RadialGradient cx="50%" cy="28%" id="wallyMoodAura" rx="44%" ry="24%">
            <Stop offset="0%" stopColor={glowColor} stopOpacity={isDark ? '0.26' : '0.2'} />
            <Stop offset="65%" stopColor={glowColor} stopOpacity={isDark ? '0.07' : '0.05'} />
            <Stop offset="100%" stopColor={glowColor} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect fill="url(#wallySkyGradient)" height="100%" width="100%" />
        <Ellipse cx="50%" cy="28%" fill="url(#wallyMoodAura)" rx="46%" ry="24%" />
      </Svg>
    </View>
  )
}

export function StaggeredTopLine({
  text,
  delayMs,
  triggerKey,
  className,
  style,
  numberOfLines,
}: {
  text: string
  delayMs: number
  triggerKey: string
  className?: string
  style?: TextStyle
  numberOfLines?: number
}) {
  const opacity = useSharedValue(0)
  const translateY = useSharedValue(18)
  const scale = useSharedValue(0.93)

  useEffect(() => {
    opacity.value = 0
    translateY.value = 18
    scale.value = 0.93

    opacity.value = withDelay(
      delayMs,
      withTiming(1, {
        duration: 420,
        easing: Easing.out(Easing.cubic),
      }),
    )
    translateY.value = withDelay(
      delayMs,
      withSpring(0, {
        damping: 16,
        stiffness: 150,
        mass: 0.85,
      }),
    )
    scale.value = withDelay(
      delayMs,
      withSpring(1, {
        damping: 14,
        stiffness: 160,
        mass: 0.8,
      }),
    )
  }, [delayMs, triggerKey, opacity, translateY, scale])

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }))

  return (
    <Animated.View style={animatedStyle}>
      <Text className={className} numberOfLines={numberOfLines} style={style}>
        {text}
      </Text>
    </Animated.View>
  )
}

const ZZZ_GLYPHS = ['z', 'z', 'z', 'z', 'z', 'z', 'z'] as const

function FloatingZGlyph({ char, index, color }: { char: string; index: number; color: string }) {
  const floatY = useSharedValue(0)
  const opacity = useSharedValue(0.35)
  const scale = useSharedValue(0.88)

  useEffect(() => {
    const delayMs = index * 110
    floatY.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(-7, { duration: 680, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 680, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    )
    opacity.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 680, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.28, { duration: 680, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        false,
      ),
    )
    scale.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(1.16, { duration: 680, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.86, { duration: 680, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        false,
      ),
    )
  }, [index, floatY, opacity, scale])

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: floatY.value }, { scale: scale.value }],
  }))

  const fontSize = 18 + Math.min(index, 4) * 2.5

  return (
    <Animated.View style={animStyle}>
      <Text className="font-extrabold tracking-wide" style={{ color, fontSize, lineHeight: fontSize + 6 }}>
        {char}
      </Text>
    </Animated.View>
  )
}

export function AnimatedZzzText({ isDark }: { isDark: boolean }) {
  const glyphColor = isDark ? '#7DD3FC' : '#0284C7'
  const subColor = isDark ? '#94A3B8' : '#475569'

  return (
    <View className="items-center justify-center px-6 pt-4" style={{ minHeight: 92 }}>
      <View className="flex-row items-end gap-1 py-1">
        {ZZZ_GLYPHS.map((char, index) => (
          <FloatingZGlyph key={index} char={char} color={glyphColor} index={index} />
        ))}
      </View>
      <Text className="mt-1 text-center text-xs font-medium" style={{ color: subColor }}>
        Charging up · syncing live Solana &amp; market data...
      </Text>
    </View>
  )
}
