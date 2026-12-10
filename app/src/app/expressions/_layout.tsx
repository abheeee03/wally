import { Stack } from 'expo-router/stack'

import { ShellUiHeaderTitle, useNavigationHeaderOptions } from '@/features/shell/ui/shell-ui-page-header'

export default function ExpressionsLayout() {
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
              icon="happy-outline"
              tintColor={tintColor}
              title="Expression Lab"
            />
          ),
          title: 'Expression Lab',
        }}
      />
    </Stack>
  )
}
