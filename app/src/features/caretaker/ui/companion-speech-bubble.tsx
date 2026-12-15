import { useEffect } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useCSSVariable } from 'uniwind'

import type { WallyMood } from '@/features/caretaker/types'

export interface CompanionSpeechBubbleProps {
  headline: string
  subtext?: string | null
  isTypingSubtext?: boolean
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
  actionLabel,
  onPressAction,
  onPressBubble,
  triggerKey,
  isDark,
}: CompanionSpeechBubbleProps) {
  const [primaryColor, foregroundColor] = useCSSVariable(['--surface', '--foreground']) as [string, string]
  const topHighlightColor = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.95)'

  const textOpacity = useSharedValue(1)

  useEffect(() => {
    cancelAnimation(textOpacity)
    textOpacity.value = 0
    textOpacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) })
  }, [triggerKey, textOpacity])

  const textAnimStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
  }))

  const content = (
    <View
      style={[
        styles.bubbleCard,
        {
          backgroundColor: primaryColor,
          borderTopColor: topHighlightColor,
          shadowOpacity: isDark ? 0.24 : 0.06,
        },
      ]}
    >
      <Animated.View style={textAnimStyle}>
        <Text
          className="text-[17px] font-bold leading-snug tracking-tight"
          numberOfLines={3}
          style={{ color: foregroundColor }}
        >
          {headline}
        </Text>

        {actionLabel && onPressAction ? (
          <Pressable
            accessibilityRole="button"
            className="mt-1.5 self-start"
            hitSlop={8}
            onPress={onPressAction}
            style={({ pressed }) => ({ opacity: pressed ? 0.45 : 0.62 })}
          >
            <Text className="text-xs font-semibold" style={{ color: foregroundColor }}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  )

  return (
    <View className="items-center px-6 pt-2">
      {onPressBubble ? (
        <Pressable accessibilityRole="button" style={styles.bubbleWrapper} onPress={onPressBubble}>
          {content}
        </Pressable>
      ) : (
        <View style={styles.bubbleWrapper}>{content}</View>
      )}
      <View
        pointerEvents="none"
        style={[
          styles.bubbleTail,
          {
            backgroundColor: primaryColor,
          },
        ]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  bubbleWrapper: {
    alignSelf: 'center',
    maxWidth: '100%',
  },
  bubbleCard: {
    borderRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingVertical: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
    elevation: 2,
  },
  bubbleTail: {
    width: 12,
    height: 12,
    marginTop: -6,
    borderBottomRightRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
})
