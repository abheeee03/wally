import { useEffect, useRef } from 'react'
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'

import { useCSSVariable } from 'uniwind'

import { DuotoneIcon, type DuotoneIconName, DuotoneRemoveIcon } from '@/components/icons/duotone'
import type { BriefSignalSummary } from '@/features/caretaker/brief-me'

const DEFAULT_TRAY_HEIGHT = 148
const OPEN_EASING = Easing.bezier(0.22, 1, 0.36, 1)
const CLOSE_EASING = Easing.inOut(Easing.cubic)

function PulseDot({ active, color }: { active: boolean; color: string }) {
  const ringScale = useSharedValue(1)
  const ringOpacity = useSharedValue(0.75)

  useEffect(() => {
    if (!active) {
      cancelAnimation(ringScale)
      cancelAnimation(ringOpacity)
      ringScale.value = 1
      ringOpacity.value = 0.75
      return
    }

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
  }, [active, ringOpacity, ringScale])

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

function ActionCard({
  progress,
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
  progress: SharedValue<number>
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
  const pressScale = useSharedValue(1)

  const cardAnimStyle = useAnimatedStyle(() => {
    const start = index * 0.08
    const end = Math.min(1, start + 0.72)
    const reveal = interpolate(progress.value, [start, end], [0, 1], Extrapolation.CLAMP)

    return {
      opacity: reveal,
      transform: [{ translateY: (1 - reveal) * 12 }, { scale: (0.95 + 0.05 * reveal) * pressScale.value }],
    }
  })

  const [primaryColor, defaultBorderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  const borderColor = isPrimary ? (isDark ? `${accentColor}66` : `${accentColor}55`) : defaultBorderColor

  return (
    <Animated.View className="flex-1" style={cardAnimStyle}>
      <Pressable
        accessibilityLabel={`${title} quick action`}
        accessibilityRole="button"
        disabled={isBusy}
        onPress={onPress}
        onPressIn={() => {
          pressScale.value = withTiming(0.96, { duration: 90, easing: Easing.out(Easing.cubic) })
        }}
        onPressOut={() => {
          pressScale.value = withTiming(1, { duration: 150, easing: Easing.out(Easing.cubic) })
        }}
        style={({ pressed }) => [
          styles.actionCard,
          {
            backgroundColor: primaryColor,
            borderColor,
            borderStyle: isPrimary ? 'solid' : 'dashed',
            opacity: pressed ? 0.88 : 1,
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
            <PulseDot active={visible} color={pulseColor} />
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
  recentTradeCount = 0,
  fearAndGreedValue,
  onPressBriefMe,
  onPressMyTrades,
  onPressMarketPulse,
  onClose,
}: {
  visible: boolean
  isDark: boolean
  isScanning: boolean
  briefSignal: BriefSignalSummary
  recentTradeCount?: number
  fearAndGreedValue: number | null
  onPressBriefMe: () => void
  onPressMyTrades: () => void
  onPressMarketPulse: () => void
  onClose: () => void
}) {
  const measuredHeight = useSharedValue(DEFAULT_TRAY_HEIGHT)
  const progress = useSharedValue(visible ? 1 : 0)
  const prevVisibleRef = useRef(visible)

  useEffect(() => {
    if (prevVisibleRef.current === visible) return
    prevVisibleRef.current = visible

    cancelAnimation(progress)
    if (visible) {
      progress.value = withTiming(1, { duration: 280, easing: OPEN_EASING })
    } else {
      progress.value = withTiming(0, { duration: 200, easing: CLOSE_EASING })
    }
  }, [visible, progress])

  function handleContentLayout(e: LayoutChangeEvent) {
    const next = Math.ceil(e.nativeEvent.layout.height)
    if (next > 40) {
      measuredHeight.value = next
    }
  }

  const trayAnimatedStyle = useAnimatedStyle(() => ({
    height: Math.max(0, measuredHeight.value * progress.value),
    opacity: interpolate(progress.value, [0, 0.25, 1], [0, 1, 1], Extrapolation.CLAMP),
    overflow: 'hidden',
  }))

  const headerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.1, 0.65], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(progress.value, [0, 0.65], [-4, 0], Extrapolation.CLAMP) }],
  }))

  const accentColor = useCSSVariable('--accent') as string
  const briefAccent = briefSignal.hasRisk ? '#F59E0B' : accentColor
  const pulseColor = briefSignal.hasRisk ? '#EF4444' : accentColor
  const hasTrades = recentTradeCount > 0

  return (
    <Animated.View
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'yes' : 'no-hide-descendants'}
      pointerEvents={visible ? 'auto' : 'none'}
      style={trayAnimatedStyle}
    >
      <View className="px-4 pb-3 pt-1" onLayout={handleContentLayout} style={styles.innerContent}>
        <Animated.View className="mb-2 flex-row items-center justify-between px-0.5" style={headerAnimatedStyle}>
          <Text className="text-xs font-bold tracking-wide" style={{ color: isDark ? '#94A3B8' : '#475569' }}>
            choose action
          </Text>

          <Pressable
            accessibilityLabel="Close quick actions"
            accessibilityRole="button"
            className="rounded-full p-1"
            hitSlop={8}
            onPress={onClose}
          >
            <DuotoneRemoveIcon color={isDark ? '#71717A' : '#64748B'} size={18} />
          </Pressable>
        </Animated.View>

        <View className="flex-row" style={{ gap: 10 }}>
          <ActionCard
            accentColor={briefAccent}
            icon={briefSignal.hasRisk ? 'alerts' : 'featured'}
            index={0}
            isBusy={isScanning}
            isDark={isDark}
            isPrimary
            onPress={onPressBriefMe}
            progress={progress}
            pulseColor={pulseColor}
            showPulseDot={briefSignal.hasFreshInsightOrRisk}
            subtitle={briefSignal.buttonSublabel}
            title={briefSignal.buttonLabel}
            visible={visible}
          />

          <ActionCard
            accentColor={accentColor}
            badgeText={hasTrades ? `${recentTradeCount} swaps` : 'Desk'}
            icon="wallet"
            index={1}
            isDark={isDark}
            isPrimary
            onPress={onPressMyTrades}
            progress={progress}
            pulseColor={accentColor}
            showPulseDot={hasTrades}
            subtitle="Swaps & PnL"
            title="My Trades"
            visible={visible}
          />

          <ActionCard
            accentColor={accentColor}
            badgeText={fearAndGreedValue !== null ? `F&G ${fearAndGreedValue}` : 'Live'}
            icon="compass"
            index={2}
            isDark={isDark}
            isPrimary
            onPress={onPressMarketPulse}
            progress={progress}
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
  innerContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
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
