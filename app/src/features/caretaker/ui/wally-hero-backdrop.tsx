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
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useCSSVariable } from 'uniwind'

export function SkyGradientBackdrop({ isDark }: { isDark: boolean }) {
  const backgroundColor = useCSSVariable('--background') as string
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg height="100%" width="100%">
        <Defs>
          <LinearGradient id="wallySkyGradient" x1="0%" x2="85%" y1="0%" y2="100%">
            <Stop offset="0%" stopColor={isDark ? '#0C2D3D' : '#8CD8FA'} stopOpacity="1" />
            <Stop offset="48%" stopColor={isDark ? '#111920' : '#D0EEFB'} stopOpacity="1" />
            <Stop offset="100%" stopColor={backgroundColor} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect fill="url(#wallySkyGradient)" height="100%" width="100%" />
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
