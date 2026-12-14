import { cn } from 'heroui-native/utils'
import { Pressable, Text, View } from 'react-native'
import { Uniwind, useCSSVariable, useUniwind } from 'uniwind'

import { DuotoneIcon, type DuotoneIconName } from '@/components/icons/duotone'

type Theme = 'dark' | 'light' | 'system'

const themes: { label: string; name: Theme }[] = [
  { label: 'Dark', name: 'dark' },
  { label: 'Light', name: 'light' },
  { label: 'System', name: 'system' },
]

const themeIcons: Record<Theme, DuotoneIconName> = {
  dark: 'moon',
  light: 'sun',
  system: 'phone',
}

export function ShellUiThemeSwitcher() {
  const { hasAdaptiveThemes, theme } = useUniwind()
  const activeTheme: Theme = hasAdaptiveThemes ? 'system' : theme

  return (
    <View className="flex-row rounded-2xl border border-border bg-background p-1">
      {themes.map((option) => {
        const isSelected = activeTheme === option.name

        return (
          <ThemeSwitcherItem
            icon={themeIcons[option.name]}
            isSelected={isSelected}
            key={option.name}
            label={option.label}
            onPress={() => Uniwind.setTheme(option.name)}
          />
        )
      })}
    </View>
  )
}

function ThemeSwitcherItem({
  icon,
  isSelected,
  label,
  onPress,
}: {
  icon: DuotoneIconName
  isSelected: boolean
  label: string
  onPress(): void
}) {
  const [accentColor, mutedColor] = useCSSVariable(['--accent', '--muted']) as [string, string]
  const color = isSelected ? accentColor : mutedColor

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      className={cn(
        'min-h-16 flex-1 items-center justify-center gap-1 rounded-xl px-2 py-2',
        isSelected ? 'bg-surface' : 'bg-transparent',
      )}
      onPress={onPress}
    >
      <DuotoneIcon color={color} name={icon} size={22} />
      <Text className={cn('text-sm font-semibold', isSelected ? 'text-accent' : 'text-muted')}>{label}</Text>
    </Pressable>
  )
}
