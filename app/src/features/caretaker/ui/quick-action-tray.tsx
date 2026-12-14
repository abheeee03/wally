import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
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

import { useCSSVariable } from 'uniwind'

import { DuotoneIcon, type DuotoneIconName, DuotoneRemoveIcon } from '@/components/icons/duotone'
import type { BriefSignalSummary } from '@/features/caretaker/brief-me'

const DEFAULT_TRAY_HEIGHT = 148

function PulseDot({ color }: { color: string }) {
  const ringScale = useSharedValue(1)
  const ringOpacity = useSharedValue(0.75)

  useEffect(() => {
    ringScale.value = withRepeat(
      withSequence(
        withTiming(1.9, { duration: 1100, easing: Easing.out(Easing.cubic) }),
        withTiming(1, { duration: 0 }),
      ),
      -1,
      false,
    )
    ringOpacity.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 1100, easing: Easing.out(Easing.cubic) }),
        withTiming(0.75, { duration: 0 }),
      ),
      -1,
      false,
    )
  }, [ringOpacity, ringScale])

  const haloStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }))

  return (
    <View className="items-center justify-center" style={{ width: 14, height: 14 }}>
      <Animated.View
        style={[
          haloStyle,
          {
            position: 'absolute',
            width: 10,
            height: 10,
            borderRadius: 999,
            backgroundColor: color,
          },
        ]}
      />
      <View
        style={{
          width: 8,
          height: 8,
          borderRadius: 999,
          backgroundColor: color,
        }}
      />
    </View>
  )
}

function StaggeredActionButton({
  visible,
  index,
  title,
  subtitle,
  icon,
  accentColor,
  isDark,
  isPrimary,
  isBusy,
  showPulseDot,
  pulseColor,
  badgeText,
  onPress,
}: {
  visible: boolean
  index: number
  title: string
  subtitle: string
  icon: DuotoneIconName
  accentColor: string
  isDark: boolean
  isPrimary?: boolean
  isBusy?: boolean
  showPulseDot?: boolean
  pulseColor?: string
  badgeText?: string
  onPress: () => void
}) {
  const opacity = useSharedValue(0)
  const translateY = useSharedValue(18)
  const scale = useSharedValue(0.9)

  useEffect(() => {
    if (visible) {
      const delayMs = 70 + index * 95
      opacity.value = withDelay(delayMs, withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }))
      translateY.value = withDelay(delayMs, withSpring(0, { damping: 15, stiffness: 185, mass: 0.8 }))
      scale.value = withDelay(delayMs, withSpring(1, { damping: 14, stiffness: 190, mass: 0.78 }))
    } else {
      opacity.value = withTiming(0, { duration: 150 })
      translateY.value = withTiming(12, { duration: 150 })
      scale.value = withTiming(0.92, { duration: 150 })
    }
  }, [visible, index, opacity, translateY, scale])

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }))

  const [primaryColor, defaultBorderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  const bgColor = primaryColor
  const borderColor = isPrimary ? (isDark ? `${accentColor}66` : `${accentColor}55`) : defaultBorderColor

  return (
    <Animated.View className="flex-1" style={animatedStyle}>
      <Pressable
        accessibilityLabel={`${title} quick action`}
        accessibilityRole="button"
        disabled={isBusy}
        onPress={onPress}
        style={({ pressed }) => [
          styles.actionCard,
          {
            backgroundColor: bgColor,
            borderColor,
            borderStyle: isPrimary ? 'solid' : 'dashed',
            opacity: pressed ? 0.82 : 1,
            transform: [{ scale: pressed ? 0.97 : 1 }],
          },
        ]}
      >
        <View className="flex-row items-center justify-between">
          <View
            className="items-center justify-center rounded-xl"
            style={{
              width: 32,
              height: 32,
              backgroundColor: isPrimary ? `${accentColor}1E` : isDark ? '#1F2028' : '#EDF2F7',
            }}
          >
            <DuotoneIcon color={isPrimary ? accentColor : isDark ? '#71717A' : '#94A3B8'} name={icon} size={17} />
          </View>

          {showPulseDot && pulseColor ? (
            <PulseDot color={pulseColor} />
          ) : badgeText ? (
            <View className="rounded-full px-1.5 py-0.5" style={{ backgroundColor: isDark ? '#1F2028' : '#E2E8F0' }}>
              <Text
                className="text-[9px] font-bold uppercase tracking-wider"
                style={{ color: isDark ? '#71717A' : '#64748B' }}
              >
                {badgeText}
              </Text>
            </View>
          ) : null}
        </View>

        <View className="mt-2.5 gap-0.5">
          <Text
            className="text-sm font-bold"
            numberOfLines={1}
            style={{
              color: isPrimary ? (isDark ? '#F8FAFC' : '#0F172A') : isDark ? '#A1A1AA' : '#475569',
            }}
          >
            {isBusy ? 'Scanning...' : title}
          </Text>
          <Text
            className="text-[11px] font-medium"
            numberOfLines={1}
            style={{
              color: isPrimary ? (isDark ? '#94A3B8' : '#64748B') : isDark ? '#52525B' : '#94A3B8',
            }}
          >
            {subtitle}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  )
}

export function QuickActionTray({
  visible,
  isDark,
  isScanning,
  briefSignal,
  emptyCount,
  reclaimableSol,
  fearAndGreedValue,
  onPressBriefMe,
  onPressSweepRent,
  onPressMarketPulse,
  onPressGuard,
  onClose,
}: {
  visible: boolean
  isDark: boolean
  isScanning: boolean
  briefSignal: BriefSignalSummary
  emptyCount: number
  reclaimableSol: number
  fearAndGreedValue: number | null
  onPressBriefMe: () => void
  onPressSweepRent: () => void
  onPressMarketPulse: () => void
  onPressGuard?: () => void
  onClose: () => void
}) {
  const [measuredHeight, setMeasuredHeight] = useState(DEFAULT_TRAY_HEIGHT)
  const containerHeight = useSharedValue(0)
  const containerOpacity = useSharedValue(0)
  const containerTranslateY = useSharedValue(-8)

  useEffect(() => {
    if (visible) {
      containerHeight.value = withSpring(measuredHeight, {
        damping: 18,
        stiffness: 155,
        mass: 0.9,
      })
      containerOpacity.value = withTiming(1, {
        duration: 240,
        easing: Easing.out(Easing.cubic),
      })
      containerTranslateY.value = withSpring(0, {
        damping: 17,
        stiffness: 165,
      })
    } else {
      containerHeight.value = withSpring(0, {
        damping: 20,
        stiffness: 190,
        mass: 0.85,
      })
      containerOpacity.value = withTiming(0, {
        duration: 180,
        easing: Easing.in(Easing.cubic),
      })
      containerTranslateY.value = withTiming(-8, { duration: 180 })
    }
  }, [visible, measuredHeight, containerHeight, containerOpacity, containerTranslateY])

  const trayAnimatedStyle = useAnimatedStyle(() => ({
    height: containerHeight.value,
    opacity: containerOpacity.value,
    transform: [{ translateY: containerTranslateY.value }],
    overflow: 'hidden',
  }))

  const accentColor = useCSSVariable('--accent') as string
  const briefAccent = briefSignal.hasRisk ? '#F59E0B' : accentColor
  const pulseColor = briefSignal.hasRisk ? '#EF4444' : accentColor
  const hasRent = emptyCount > 0

  return (
    <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={trayAnimatedStyle}>
      <View
        className="px-4 pb-3 pt-1"
        onLayout={(e) => {
          const next = Math.ceil(e.nativeEvent.layout.height)
          if (next > 40 && Math.abs(next - measuredHeight) > 2) {
            setMeasuredHeight(next)
          }
        }}
      >
        <View className="mb-2 flex-row items-center justify-between px-0.5">
          <Text className="text-xs font-bold tracking-wide" style={{ color: isDark ? '#94A3B8' : '#475569' }}>
            choose action
          </Text>

          <View className="flex-row items-center gap-2">
            {onPressGuard ? (
              <Pressable
                accessibilityLabel="Open Guard alerts settings"
                accessibilityRole="button"
                className="flex-row items-center gap-1 rounded-full border px-2 py-0.5"
                onPress={onPressGuard}
                style={{
                  borderColor: isDark ? '#27272A' : '#CBD5E1',
                  backgroundColor: isDark ? '#18181B' : '#F8FAFC',
                }}
              >
                <DuotoneIcon color={accentColor} name="alerts" size={12} />
                <Text className="text-[11px] font-semibold" style={{ color: isDark ? '#E4E4E7' : '#334155' }}>
                  Guard
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityLabel="Close quick actions"
              accessibilityRole="button"
              className="rounded-full p-1"
              hitSlop={8}
              onPress={onClose}
            >
              <DuotoneRemoveIcon color={isDark ? '#71717A' : '#64748B'} size={18} />
            </Pressable>
          </View>
        </View>

        <View className="flex-row" style={{ gap: 10 }}>
          <StaggeredActionButton
            accentColor={briefAccent}
            icon={briefSignal.hasRisk ? 'alerts' : 'featured'}
            index={0}
            isBusy={isScanning}
            isDark={isDark}
            isPrimary
            onPress={onPressBriefMe}
            pulseColor={pulseColor}
            showPulseDot={briefSignal.hasFreshInsightOrRisk}
            subtitle={briefSignal.buttonSublabel}
            title={briefSignal.buttonLabel}
            visible={visible}
          />

          <StaggeredActionButton
            accentColor={hasRent ? '#10B981' : accentColor}
            badgeText={hasRent ? `+${reclaimableSol.toFixed(3)}` : 'Check-In'}
            icon="instant"
            index={1}
            isDark={isDark}
            isPrimary={hasRent}
            onPress={onPressSweepRent}
            pulseColor="#10B981"
            showPulseDot={hasRent}
            subtitle={hasRent ? `${emptyCount} empty ATAs` : 'Zero rent stuck'}
            title="Sweep Rent"
            visible={visible}
          />

          <StaggeredActionButton
            accentColor={accentColor}
            badgeText={fearAndGreedValue !== null ? `F&G ${fearAndGreedValue}` : 'Live'}
            icon="compass"
            index={2}
            isDark={isDark}
            isPrimary
            onPress={onPressMarketPulse}
            subtitle="Pulse & vitals"
            title="Overview"
            visible={visible}
          />
        </View>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  actionCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    minHeight: 102,
    justifyContent: 'space-between',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 1,
  },
})
