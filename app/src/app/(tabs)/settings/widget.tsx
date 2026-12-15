import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCSSVariable } from 'uniwind'

import { DuotoneBackIcon } from '@/components/icons/duotone'
import { $demoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { triggerTapHaptic } from '@/features/caretaker/lib/feedback'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { WidgetSettingsCard } from '@/features/widget/widget-settings-card'

export default function SettingsWidgetScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const wallet = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const foregroundColor = useCSSVariable('--foreground') as string

  return (
    <ShellUiPage contentClassName="gap-4" contentContainerClassName="pt-0 pb-6">
      <View style={{ paddingTop: insets.top + 8 }}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          className="h-10 w-10 items-center justify-center rounded-full border border-border bg-surface"
          hitSlop={10}
          onPress={() => {
            triggerTapHaptic()
            router.back()
          }}
          style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
        >
          <DuotoneBackIcon color={foregroundColor} size={20} />
        </Pressable>
      </View>

      <WidgetSettingsCard refreshKey={`${Boolean(wallet.account)}:${isDemoEnabled}`} />
    </ShellUiPage>
  )
}
