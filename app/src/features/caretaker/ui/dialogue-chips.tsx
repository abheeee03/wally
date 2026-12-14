import { Button } from 'heroui-native/button'
import { View } from 'react-native'

import { DuotoneIcon, type DuotoneIconName } from '@/components/icons/duotone'
import type { DialogueChipKind } from '@/features/caretaker/types'
import { useCSSVariable } from 'uniwind'

const CHIPS: { kind: DialogueChipKind; label: string; icon: DuotoneIconName }[] = [
  { kind: 'check_health', label: 'Check health', icon: 'secure' },
  { kind: 'scan_rent', label: 'Scan rent', icon: 'instant' },
  { kind: 'market_pulse', label: 'Market pulse', icon: 'compass' },
]

export function DialogueChips({
  activeChip,
  onSelect,
}: {
  activeChip: DialogueChipKind | null
  onSelect: (chip: DialogueChipKind) => void
}) {
  const foregroundColor = useCSSVariable('--foreground') as string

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
              <DuotoneIcon color={isActive ? '#FFFFFF' : foregroundColor} name={chip.icon} size={14} />
              <Button.Label>{chip.label}</Button.Label>
            </View>
          </Button>
        )
      })}
    </View>
  )
}
