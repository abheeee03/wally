import { Stack } from 'expo-router/stack'

import { useNavigationHeaderOptions } from '@/features/shell/ui/shell-ui-page-header'

export default function BattleLayout() {
  const { navigationHeaderOptions } = useNavigationHeaderOptions()

  return (
    <Stack
      screenOptions={{
        gestureEnabled: true,
        ...navigationHeaderOptions,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          headerShown: false,
          title: 'Play',
        }}
      />
    </Stack>
  )
}
