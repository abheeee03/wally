import type { Tabs } from 'expo-router/js-tabs'
import type { ComponentProps, ComponentType } from 'react'
import { useEffect, useState } from 'react'
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native'
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'

import { useCSSVariable, useUniwind } from 'uniwind'

import { BattleIcon, BattleIconActive } from '@/components/icons/battle'
import { CustomizeIcon, CustomizeIconActive } from '@/components/icons/customize'
import { HomeIcon, HomeIconActive, type TabIconProps } from '@/components/icons/home'
import { InsightsIcon, InsightsIconActive } from '@/components/icons/insights'
import { SettingsIcon, SettingsIconActive } from '@/components/icons/settings'

interface TabIconPair {
  active: ComponentType<TabIconProps>
  inactive: ComponentType<TabIconProps>
}

const TAB_ICONS: Record<string, TabIconPair> = {
  '(wallet)': { active: HomeIconActive, inactive: HomeIcon },
  battle: { active: BattleIconActive, inactive: BattleIcon },
  customize: { active: CustomizeIconActive, inactive: CustomizeIcon },
  insights: { active: InsightsIconActive, inactive: InsightsIcon },
  settings: { active: SettingsIconActive, inactive: SettingsIcon },
}

const TRANSITION_DURATION_MS = 220

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0]

export function AnimatedTabBar({ descriptors, emitter, insets, navigateToTab, state }: TabBarProps) {
  const { theme } = useUniwind()
  const [backgroundColor, foregroundColor] = useCSSVariable(['--background', '--foreground']) as [string, string]
  const isDark = theme === 'dark'
  const [keyboardVisible, setKeyboardVisible] = useState(false)

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'

    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true))
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false))

    return () => {
      showSub.remove()
      hideSub.remove()
    }
  }, [])

  if (keyboardVisible) {
    return null
  }

  const activeColor = foregroundColor
  const inactiveColor = isDark ? '#737373' : '#9CA3AF'

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor,
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const iconPair = TAB_ICONS[route.name]
        if (!iconPair) {
          return null
        }

        const { options } = descriptors[route.key]
        const label =
          typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel
            : options.title !== undefined
              ? options.title
              : route.name
        const isFocused = state.index === index

        const onPress = () => {
          const event = emitter.emit({
            canPreventDefault: true,
            target: route.key,
            type: 'tabPress',
          })

          if (!isFocused && !event.defaultPrevented) {
            navigateToTab(route.key)
          }
        }

        const onLongPress = () => {
          emitter.emit({
            target: route.key,
            type: 'tabLongPress',
          })
        }

        return (
          <AnimatedTabItem
            key={route.key}
            accessibilityLabel={options.tabBarAccessibilityLabel}
            activeColor={activeColor}
            iconPair={iconPair}
            inactiveColor={inactiveColor}
            isFocused={isFocused}
            label={label}
            onLongPress={onLongPress}
            onPress={onPress}
            testID={options.tabBarButtonTestID}
          />
        )
      })}
    </View>
  )
}

interface AnimatedTabItemProps {
  accessibilityLabel?: string
  activeColor: string
  iconPair: TabIconPair
  inactiveColor: string
  isFocused: boolean
  label: string
  onLongPress: () => void
  onPress: () => void
  testID?: string
}

function AnimatedTabItem({
  accessibilityLabel,
  activeColor,
  iconPair,
  inactiveColor,
  isFocused,
  label,
  onLongPress,
  onPress,
  testID,
}: AnimatedTabItemProps) {
  const progress = useSharedValue(isFocused ? 1 : 0)
  const pressScale = useSharedValue(1)

  useEffect(() => {
    progress.value = withTiming(isFocused ? 1 : 0, { duration: TRANSITION_DURATION_MS })
  }, [isFocused, progress])

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }))

  const activeIconStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.88, 1]) }],
  }))

  const inactiveIconStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [{ scale: interpolate(progress.value, [0, 1], [1, 0.88]) }],
  }))

  const labelStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, [0, 1], [inactiveColor, activeColor]),
  }))

  const ActiveIcon = iconPair.active
  const InactiveIcon = iconPair.inactive

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="tab"
      accessibilityState={isFocused ? { selected: true } : {}}
      onLongPress={onLongPress}
      onPress={onPress}
      onPressIn={() => {
        pressScale.set(withTiming(0.92, { duration: 90 }))
      }}
      onPressOut={() => {
        pressScale.set(withSpring(1, { damping: 16, stiffness: 260 }))
      }}
      style={styles.tabButton}
      testID={testID}
    >
      <Animated.View style={[styles.tabContent, containerStyle]}>
        <View style={styles.iconWrapper}>
          <Animated.View style={[styles.iconLayer, inactiveIconStyle]}>
            <InactiveIcon color={inactiveColor} size={24} />
          </Animated.View>
          <Animated.View style={[styles.iconLayer, activeIconStyle]}>
            <ActiveIcon color={activeColor} size={24} />
          </Animated.View>
        </View>
        <Animated.Text numberOfLines={1} style={[styles.label, labelStyle]}>
          {label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 0,
    elevation: 0,
    flexDirection: 'row',
    paddingTop: 10,
    shadowOpacity: 0,
  },
  iconLayer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
  },
  iconWrapper: {
    alignItems: 'center',
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
  label: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    letterSpacing: 0.1,
  },
  tabButton: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  tabContent: {
    alignItems: 'center',
    gap: 4,
    justifyContent: 'center',
  },
})
