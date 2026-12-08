import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Text, View } from 'react-native'

import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { $demoWalletEnabled, setDemoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { CompanionDashboard } from '@/features/caretaker/ui/companion-dashboard'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'

export function WalletFeatureEntry() {
  const wallet = useMobileWallet()
  const { account, connect } = wallet
  const isDemoEnabled = useStore($demoWalletEnabled)

  return (
    <ShellUiPage>
      {account || isDemoEnabled ? (
        <CompanionDashboard account={account} wallet={wallet} />
      ) : (
        <View className="gap-5 py-4">
          <Card className="gap-3 p-5">
            <Text className="text-2xl font-bold text-foreground">Wally Caretaker</Text>
            <Text className="text-sm leading-relaxed text-muted">
              Connect your Solana wallet to monitor pool liquidity, portfolio health, market pulse, and reclaim trapped
              SOL rent.
            </Text>
            <View className="gap-2 pt-2">
              <WalletUiConnectButton connect={connect} size="lg">
                Connect Wallet
              </WalletUiConnectButton>
              <Button onPress={() => setDemoWalletEnabled(true)} variant="outline">
                <Button.Label>Preview Active Trench Wallet</Button.Label>
              </Button>
            </View>
          </Card>
          <CoinGeckoAttribution />
        </View>
      )}
    </ShellUiPage>
  )
}
