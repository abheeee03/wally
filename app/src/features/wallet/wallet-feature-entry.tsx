import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { DuotoneFeaturedIcon } from '@/components/icons/duotone'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { $demoWalletEnabled, setDemoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { triggerTapHaptic, useWallyAudio } from '@/features/caretaker/lib/feedback'
import { CompanionDashboard } from '@/features/caretaker/ui/companion-dashboard'
import { Wally3DView } from '@/features/caretaker/ui/wally-3d-view'
import { SkyGradientBackdrop, StaggeredTopLine } from '@/features/caretaker/ui/wally-hero-backdrop'
import { pickReactionAnimation, type WallyAnimationName } from '@/features/caretaker/wally-animation'
import { useCSSVariable, useUniwind } from 'uniwind'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { resetWallyWidget } from '@/features/widget/sync-widget'

export function WalletFeatureEntry() {
  const router = useRouter()
  const wallet = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const insets = useSafeAreaInsets()
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const [pageBgColor, primaryColor, borderColor, foregroundColor] = useCSSVariable([
    '--background',
    '--surface',
    '--border',
    '--foreground',
  ]) as [string, string, string, string]
  const { playTapSound } = useWallyAudio()

  const [tapState, setTapState] = useState<{
    count: number
    trigger: { name: WallyAnimationName; nonce: number }
  } | null>(null)

  useEffect(() => {
    if (!wallet.account && !isDemoEnabled) {
      void resetWallyWidget()
    }
  }, [wallet.account, isDemoEnabled])

  if (wallet.account || isDemoEnabled) {
    return <CompanionDashboard account={wallet.account} wallet={wallet} />
  }

  function handleTapIdleWally() {
    const nextCount = (tapState?.count ?? 0) + 1
    setTapState({
      count: nextCount,
      trigger: { name: pickReactionAnimation(nextCount), nonce: nextCount },
    })
    triggerTapHaptic()
    playTapSound()
  }

  // pageBgColor comes from useCSSVariable('--background') above

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ flexGrow: 1, backgroundColor: pageBgColor }}
      showsVerticalScrollIndicator={false}
      style={{ backgroundColor: pageBgColor }}
    >
      <View className="relative flex-1 justify-between pb-6" style={{ paddingTop: insets.top + 16 }}>
        <SkyGradientBackdrop isDark={isDark} />

        <Pressable
          accessibilityLabel="Customize Wally appearance"
          accessibilityRole="button"
          className="absolute right-4 z-10 flex-row items-center gap-1.5 rounded-full border px-3 py-1.5"
          onPress={() => {
            triggerTapHaptic()
            router.push('/customize')
          }}
          style={{
            backgroundColor: isDark ? 'rgba(35,35,37,0.85)' : 'rgba(255,255,255,0.88)',
            borderColor,
            top: insets.top + 12,
          }}
        >
          <DuotoneFeaturedIcon color={foregroundColor} size={16} />
          <Text className="text-xs font-bold" style={{ color: isDark ? '#FAFAFA' : '#111827' }}>
            Customize
          </Text>
        </Pressable>

        <View className="items-center px-6 pt-3">
          <StaggeredTopLine
            className="text-base font-semibold"
            delayMs={150}
            style={{ color: isDark ? '#BAE6FD' : '#334155' }}
            text="Meet Wally,"
            triggerKey="get-started-greet"
          />
          <StaggeredTopLine
            className="mt-1 text-center text-3xl font-extrabold tracking-tight"
            delayMs={600}
            style={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
            text="Your Solana Caretaker"
            triggerKey="get-started-head"
          />
          <StaggeredTopLine
            className="mt-1.5 text-center text-xs font-medium"
            delayMs={1050}
            style={{ color: isDark ? '#94A3B8' : '#475569' }}
            text="Monitor pools, market pulse, and trapped SOL rent"
            triggerKey="get-started-sub"
          />
        </View>

        <View className="my-2">
          <Wally3DView
            animationName="Wally_Idle"
            cameraZ={3.6}
            height={310}
            mood="happy"
            oneShotTrigger={tapState?.trigger ?? null}
            onPressWally={handleTapIdleWally}
            showDebugChips={false}
            transparentBackground
          />
        </View>

        <View className="gap-4 px-4">
          <View
            className="gap-3 p-5"
            style={[
              styles.card,
              {
                backgroundColor: primaryColor,
                borderColor: isDark ? borderColor : '#FFFFFF',
              },
            ]}
          >
            <View className="gap-1">
              <Text className="text-xl font-bold text-neutral-900 dark:text-white">Get Started</Text>
              <Text className="font-normal text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
                Connect your Solana mobile wallet or try live CoinGecko market & pool monitoring with a demo wallet.
              </Text>
            </View>

            <View className="pt-1" style={{ gap: 12 }}>
              <WalletUiConnectButton connect={wallet.connect} size="lg">
                Connect Wallet
              </WalletUiConnectButton>
              <Button onPress={() => setDemoWalletEnabled(true)} size="lg" variant="outline">
                <Button.Label>Continue with Demo Wallet</Button.Label>
              </Button>
            </View>
          </View>

          <CoinGeckoAttribution />
        </View>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 1,
  },
})
