import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'

import { $demoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { WidgetSettingsCard } from '@/features/widget/widget-settings-card'

export default function SettingsWidgetScreen() {
  const wallet = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)

  return (
    <ShellUiPage>
      <WidgetSettingsCard refreshKey={`${Boolean(wallet.account)}:${isDemoEnabled}`} />
    </ShellUiPage>
  )
}
