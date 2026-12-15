import { Stack } from 'expo-router/stack'

import { ShellUiHeaderTitle, useNavigationHeaderOptions } from '@/features/shell/ui/shell-ui-page-header'

export default function SettingsLayout() {
  const { foregroundColor, navigationHeaderOptions, tintColor } = useNavigationHeaderOptions()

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
          title: 'Settings',
        }}
      />
      <Stack.Screen
        name="widget"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="phone"
              tintColor={tintColor}
              title="Widget Settings"
            />
          ),
          title: 'Widget Settings',
        }}
      />
    </Stack>
  )
}
