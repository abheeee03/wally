import Ionicons from '@expo/vector-icons/Ionicons'
import { cn } from 'heroui-native/utils'
import type { ComponentProps } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Uniwind, useCSSVariable, useUniwind } from 'uniwind'

type Theme = 'dark' | 'light' | 'system'
type ThemeIcon = ComponentProps<typeof Ionicons>['name']

const themes: { label: string; name: Theme }[] = [
  { label: 'Dark', name: 'dark' },
  { label: 'Light', name: 'light' },
  { label: 'System', name: 'system' },
]

const themeIcons: Record<Theme, ThemeIcon> = {
  dark: 'moon-outline',
  light: 'sunny-outline',
  system: 'phone-portrait-outline',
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
  icon: ThemeIcon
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
      <Ionicons color={color} name={icon} size={22} />
      <Text className={cn('text-sm font-semibold', isSelected ? 'text-accent' : 'text-muted')}>{label}</Text>
    </Pressable>
  )
}
