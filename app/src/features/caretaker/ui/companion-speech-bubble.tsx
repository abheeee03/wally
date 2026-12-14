import { useEffect } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'

import { DuotoneNextIcon, DuotoneRemoveIcon } from '@/components/icons/duotone'

import type { WallyMood } from '@/features/caretaker/types'
import { MOOD_BACKDROP_STOPS } from '@/features/caretaker/ui/wally-hero-backdrop'

const MOOD_DISPLAY_LABEL: Record<WallyMood, string> = {
  happy: 'Happy',
  alert: 'Alert',
  worried: 'Worried',
  sleeping: 'Calm',
  celebrating: 'Celebrating',
}

export interface CompanionSpeechBubbleProps {
  headline: string
  subtext?: string | null
  mood: WallyMood
  healthScore?: number
  tagLabel?: string | null
  actionLabel?: string | null
  onPressAction?: () => void
  canDismiss?: boolean
  onDismiss?: () => void
  onPressBubble?: () => void
  triggerKey: string
  isDark: boolean
}

export function CompanionSpeechBubble({
  headline,
  subtext,
  mood,
  healthScore,
  tagLabel,
  actionLabel,
  onPressAction,
  canDismiss = false,
  onDismiss,
  onPressBubble,
  triggerKey,
  isDark,
}: CompanionSpeechBubbleProps) {
  const palette = MOOD_BACKDROP_STOPS[mood]
  const bubbleBg = isDark ? 'rgba(20, 22, 28, 0.9)' : 'rgba(255, 255, 255, 0.94)'
  const borderColor = isDark ? palette.borderDark : palette.borderLight
  const headlineColor = isDark ? '#F8FAFC' : '#0F172A'
  const subtextColor = isDark ? '#CBD5E1' : '#475569'
  const metaColor = isDark ? '#94A3B8' : '#64748B'

  const opacity = useSharedValue(0.85)
  const translateY = useSharedValue(6)
  const scale = useSharedValue(0.97)

  useEffect(() => {
    opacity.value = 0.72
    translateY.value = 8
    scale.value = 0.96

    opacity.value = withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) })
    translateY.value = withSpring(0, { damping: 16, stiffness: 190, mass: 0.75 })
    scale.value = withSpring(1, { damping: 15, stiffness: 200, mass: 0.75 })
  }, [triggerKey, opacity, scale, translateY])

  const bubbleAnimStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }))

  const content = (
    <View
      style={[
        styles.bubbleCard,
        {
          backgroundColor: bubbleBg,
          borderColor,
        },
      ]}
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-1.5">
          <View style={[styles.moodDot, { backgroundColor: palette.accent }]} />
          <Text className="text-[11px] font-bold uppercase tracking-wider" style={{ color: metaColor }}>
            {`Wally · ${MOOD_DISPLAY_LABEL[mood]}`}
          </Text>
        </View>

        <View className="flex-row items-center gap-1.5">
          {tagLabel ? (
            <View
              className="rounded-full px-2 py-0.5"
              style={{
                backgroundColor: isDark ? `${palette.accent}26` : `${palette.accent}1A`,
              }}
            >
              <Text className="text-[10px] font-bold" style={{ color: palette.accent }}>
                {tagLabel}
              </Text>
            </View>
          ) : typeof healthScore === 'number' ? (
            <View
              className="rounded-full px-2 py-0.5"
              style={{
                backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)',
              }}
            >
              <Text className="text-[10px] font-bold" style={{ color: metaColor }}>
                {`Health ${healthScore}/100`}
              </Text>
            </View>
          ) : null}

          {canDismiss && onDismiss ? (
            <Pressable
              accessibilityLabel="Dismiss Wally reply"
              accessibilityRole="button"
              hitSlop={8}
              onPress={onDismiss}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <DuotoneRemoveIcon color={metaColor} size={16} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <Text
        className="mt-1.5 text-lg font-extrabold leading-snug tracking-tight"
        numberOfLines={2}
        style={{ color: headlineColor }}
      >
        {headline}
      </Text>

      {subtext ? (
        <Text className="mt-1 text-xs font-medium leading-relaxed" numberOfLines={3} style={{ color: subtextColor }}>
          {subtext}
        </Text>
      ) : null}

      {actionLabel && onPressAction ? (
        <View className="mt-2.5 flex-row items-center">
          <Pressable
            accessibilityRole="button"
            className="flex-row items-center gap-1 rounded-full px-3 py-1"
            onPress={onPressAction}
            style={({ pressed }) => ({
              backgroundColor: isDark ? `${palette.accent}24` : `${palette.accent}18`,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Text className="text-xs font-bold" style={{ color: palette.accent }}>
              {actionLabel}
            </Text>
            <DuotoneNextIcon color={palette.accent} size={13} />
          </Pressable>
        </View>
      ) : null}
    </View>
  )

  return (
    <Animated.View className="items-center px-4 pt-2" style={bubbleAnimStyle}>
      {onPressBubble ? (
        <Pressable accessibilityRole="button" className="w-full" onPress={onPressBubble}>
          {content}
        </Pressable>
      ) : (
        <View className="w-full">{content}</View>
      )}
      <View
        pointerEvents="none"
        style={[
          styles.bubbleTail,
          {
            backgroundColor: bubbleBg,
            borderRightColor: borderColor,
            borderBottomColor: borderColor,
          },
        ]}
      />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  bubbleCard: {
    borderRadius: 22,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 2,
  },
  moodDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  bubbleTail: {
    width: 12,
    height: 12,
    marginTop: -7,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderBottomRightRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
})
