import { Stack } from 'expo-router/stack'

import { ShellUiHeaderTitle, useNavigationHeaderOptions } from '@/features/shell/ui/shell-ui-page-header'

export default function WalletLayout() {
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
          title: 'Home',
        }}
      />
      <Stack.Screen
        name="brief-me"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="featured"
              tintColor={tintColor}
              title="Wally Brief"
            />
          ),
          title: 'Wally Brief',
        }}
      />
      <Stack.Screen
        name="portfolio"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="secure"
              tintColor={tintColor}
              title="Portfolio Health"
            />
          ),
          title: 'Portfolio Health',
        }}
      />
      <Stack.Screen
        name="reclaim"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="instant"
              tintColor={tintColor}
              title="Reclaim Rent"
            />
          ),
          title: 'Reclaim Rent',
        }}
      />
      <Stack.Screen
        name="activity"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="compass"
              tintColor={tintColor}
              title="Activity"
            />
          ),
          title: 'Activity',
        }}
      />
    </Stack>
  )
}
