import '../global.css'

import {
  Manrope_200ExtraLight,
  Manrope_300Light,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope'
import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Stack } from 'expo-router/stack'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useCSSVariable } from 'uniwind'

import { $demoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { AppProviders } from '@/features/core/data-access/app-providers'

void SplashScreen.preventAutoHideAsync()

export default function Layout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_200ExtraLight,
    Manrope_300Light,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  })

  if (!fontsLoaded && !fontError) {
    return null
  }

  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  )
}

function RootNavigator() {
  const wallet = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const backgroundColor = useCSSVariable('--background') as string
  const [isWalletHydrated, setIsWalletHydrated] = useState(() => Boolean(wallet.account))

  useEffect(() => {
    let active = true
    const safetyTimer = setTimeout(() => {
      if (active) setIsWalletHydrated(true)
    }, 1500)

    wallet.store
      .fetch()
      .catch(() => {})
      .finally(() => {
        clearTimeout(safetyTimer)
        if (active) setIsWalletHydrated(true)
      })

    return () => {
      active = false
      clearTimeout(safetyTimer)
    }
  }, [wallet.store])

  const ready = isWalletHydrated || Boolean(wallet.account) || isDemoEnabled
  const hasAccess = Boolean(wallet.account) || isDemoEnabled

  useEffect(() => {
    // When entering onboarding, WallyOnboardingScreen hides the splash screen once the 3D model is ready.
    if (ready && hasAccess) {
      void SplashScreen.hideAsync()
    }
  }, [ready, hasAccess])

  if (!ready) {
    return <View className="flex-1" style={{ backgroundColor }} />
  }

  return (
    <Stack
      screenOptions={{
        animation: 'fade',
        contentStyle: { backgroundColor },
        headerShown: false,
      }}
    >
      <Stack.Protected guard={!hasAccess}>
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={hasAccess}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="play/drone-defense"
          options={{
            animation: 'fade',
            gestureEnabled: false,
            headerShown: false,
          }}
        />
      </Stack.Protected>
    </Stack>
  )
}
