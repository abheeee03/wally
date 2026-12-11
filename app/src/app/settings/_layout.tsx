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
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="settings-outline"
              tintColor={tintColor}
              title="Settings"
            />
          ),
          title: 'Settings',
        }}
      />
      <Stack.Screen
        name="cluster"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="server-outline"
              tintColor={tintColor}
              title="Cluster"
            />
          ),
          title: 'Cluster',
        }}
      />
      <Stack.Screen
        name="widget"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="grid-outline"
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
