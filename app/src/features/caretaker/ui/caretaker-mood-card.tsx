import Ionicons from '@expo/vector-icons/Ionicons'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { Spinner } from 'heroui-native/spinner'
import type { ComponentProps } from 'react'
import { Pressable, Text, View } from 'react-native'

import { ChipAnimatedNumber } from '@/components/animated-number'
import type { CaretakerMoodResult, WallyMood } from '@/features/caretaker/types'
import { BellIconAlerted, Refresh } from '@/components/icons/other-icons'
import { useCSSVariable } from 'uniwind'

type IoniconName = ComponentProps<typeof Ionicons>['name']

const MOOD_META: Record<
  WallyMood,
  {
    label: string
    icon: IoniconName
    color: 'success' | 'warning' | 'danger' | 'default' | 'accent'
    iconColor: string
  }
> = {
  happy: {
    label: 'Happy',
    icon: 'happy-outline',
    color: 'success',
    iconColor: '#16A34A',
  },
  alert: {
    label: 'Alert',
    icon: 'notifications-outline',
    color: 'warning',
    iconColor: '#D97706',
  },
  worried: {
    label: 'Worried',
    icon: 'warning-outline',
    color: 'danger',
    iconColor: '#DC2626',
  },
  sleeping: {
    label: 'Sleeping',
    icon: 'moon-outline',
    color: 'default',
    iconColor: '#737373',
  },
  celebrating: {
    label: 'Celebrating',
    icon: 'sparkles-outline',
    color: 'accent',
    iconColor: '#208AEF',
  },
}

export function CaretakerMoodCard({
  moodResult,
  healthScore,
  overrideReply,
  isLoading,
  isActionPending,
  onClearOverride,
  onPressCta,
  onRefresh,
}: {
  moodResult: CaretakerMoodResult
  healthScore: number
  overrideReply: { headline: string; message: string } | null
  isLoading: boolean
  isActionPending?: boolean
  onClearOverride?: () => void
  onPressCta?: () => void
  onRefresh?: () => void
}) {
  const tintColor = useCSSVariable('--accent') as string
  const meta = MOOD_META[moodResult.mood]
  const headline = overrideReply?.headline ?? moodResult.headline
  const message = overrideReply?.message ?? moodResult.message

  return (
    <Card className="gap-4 p-5">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          {meta.icon === 'notifications-outline' ? (
            <BellIconAlerted color={meta.iconColor} size={22} />
          ) : (
            <Ionicons color={meta.iconColor} name={meta.icon} size={22} />
          )}
          <Chip color={meta.color} size="sm" variant="soft">
            {`Wally · ${meta.label}`}
          </Chip>
        </View>
        <View className="flex-row items-center gap-2">
          <Chip color={healthScore >= 60 ? 'success' : 'danger'} size="sm" variant="soft">
            <View className="flex-row items-center">
              <Chip.Label>Score </Chip.Label>
              <ChipAnimatedNumber format={{ maximumFractionDigits: 0 }} suffix="/100" value={healthScore} />
            </View>
          </Chip>
          {onRefresh ? (
            <Pressable
              accessibilityLabel="Refresh wallet health"
              accessibilityRole="button"
              className="p-1"
              disabled={isLoading}
              onPress={onRefresh}
            >
              {isLoading ? <Spinner color={tintColor} size="sm" /> : <Refresh color={tintColor} size={18} />}
            </Pressable>
          ) : null}
        </View>
      </View>

      <View className="gap-1.5 rounded-xl bg-neutral-100 p-4 dark:bg-neutral-900">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-base font-bold text-foreground">{headline}</Text>
          {overrideReply && onClearOverride ? (
            <Pressable accessibilityRole="button" onPress={onClearOverride}>
              <Text className="text-xs font-medium text-blue-600 dark:text-blue-400">Reset</Text>
            </Pressable>
          ) : null}
        </View>
        <Text className="font-normal text-sm leading-relaxed text-muted">{message}</Text>
      </View>

      {moodResult.ctaLabel && onPressCta ? (
        <Button isDisabled={isActionPending} onPress={onPressCta}>
          <Button.Label>{isActionPending ? 'Working...' : moodResult.ctaLabel}</Button.Label>
        </Button>
      ) : null}
    </Card>
  )
}
