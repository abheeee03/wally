import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { useCSSVariable } from 'uniwind'

import { DuotoneIcon, type DuotoneIconName } from '@/components/icons/duotone'

export function useNavigationHeaderOptions() {
  const [backgroundColor, foregroundColor, tintColor] = useCSSVariable([
    '--background',
    '--foreground',
    '--accent',
  ]) as [string, string, string]

  return {
    foregroundColor,
    navigationHeaderOptions: {
      headerShadowVisible: false as const,
      headerStyle: { backgroundColor },
      headerTitleAlign: 'left' as const,
      headerTintColor: tintColor,
      headerTitleStyle: { color: foregroundColor, fontFamily: 'Manrope_600SemiBold' },
    },
    tintColor,
  }
}

export function ShellUiPageHeader({
  description = null,
  icon = null,
  title,
}: {
  description?: ReactNode | string
  icon?: ReactNode
  title: string
}) {
  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-3">
        {icon}
        <Text className="flex-1 text-3xl font-semibold text-neutral-900 dark:text-white">{title}</Text>
      </View>
      {typeof description === 'string' ? (
        <Text className="font-normal text-base leading-6 text-neutral-600 dark:text-neutral-300">{description}</Text>
      ) : (
        description
      )}
    </View>
  )
}

export function ShellUiHeaderTitle({
  foregroundColor,
  icon,
  tintColor: _tintColor,
  title,
}: {
  foregroundColor: string
  icon: DuotoneIconName
  tintColor: string
  title: string
}) {
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
      <DuotoneIcon color={foregroundColor} name={icon} size={22} />
      <Text style={{ color: foregroundColor, fontFamily: 'Manrope_600SemiBold', fontSize: 20 }}>{title}</Text>
    </View>
  )
}
