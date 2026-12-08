import Ionicons from '@expo/vector-icons/Ionicons'
import { Button } from 'heroui-native/button'
import type { ComponentProps } from 'react'
import { View } from 'react-native'

import type { DialogueChipKind } from '@/features/caretaker/types'
import { useTheme } from '@/features/shell/data-access/use-theme'

type IoniconName = ComponentProps<typeof Ionicons>['name']

const CHIPS: { kind: DialogueChipKind; label: string; icon: IoniconName }[] = [
  { kind: 'check_health', label: 'Check health', icon: 'shield-checkmark-outline' },
  { kind: 'scan_rent', label: 'Scan rent', icon: 'flame-outline' },
  { kind: 'market_pulse', label: 'Market pulse', icon: 'pulse-outline' },
]

export function DialogueChips({
  activeChip,
  onSelect,
}: {
  activeChip: DialogueChipKind | null
  onSelect: (chip: DialogueChipKind) => void
}) {
  const { tintColor } = useTheme()

  return (
    <View className="flex-row flex-wrap gap-2">
      {CHIPS.map((chip) => {
        const isActive = activeChip === chip.kind
        return (
          <Button
            className="flex-1"
            key={chip.kind}
            onPress={() => onSelect(chip.kind)}
            size="sm"
            variant={isActive ? 'primary' : 'outline'}
          >
            <View className="flex-row items-center gap-1.5">
              <Ionicons color={isActive ? '#FFFFFF' : tintColor} name={chip.icon} size={14} />
              <Button.Label>{chip.label}</Button.Label>
            </View>
          </Button>
        )
      })}
    </View>
  )
}
