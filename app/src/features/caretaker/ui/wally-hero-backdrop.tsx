import { useEffect } from 'react'
import { StyleSheet, Text, type TextStyle, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

export function SkyGradientBackdrop({ isDark }: { isDark: boolean }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg height="100%" width="100%">
        <Defs>
          <LinearGradient id="wallySkyGradient" x1="0%" x2="85%" y1="0%" y2="100%">
            <Stop offset="0%" stopColor={isDark ? '#0F2942' : '#7BC4FA'} stopOpacity="1" />
            <Stop offset="48%" stopColor={isDark ? '#111827' : '#C8EAFA'} stopOpacity="1" />
            <Stop offset="100%" stopColor={isDark ? '#09090B' : '#F4F8FC'} stopOpacity="1" />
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
}: {
  text: string
  delayMs: number
  triggerKey: string
  className?: string
  style?: TextStyle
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
      <Text className={className} style={style}>
        {text}
      </Text>
    </Animated.View>
  )
}
