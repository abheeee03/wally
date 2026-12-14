import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { Link } from 'expo-router'
import { Button } from 'heroui-native/button'
import { View } from 'react-native'

import { DuotoneCompassIcon } from '@/components/icons/duotone'
import { useCSSVariable } from 'uniwind'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'
import { WalletFeatureBalance } from '@/features/wallet/wallet-feature-balance'

export function WalletFeatureConnected({
  account,
  wallet,
}: {
  account: Account
  wallet: ReturnType<typeof useMobileWallet>
}) {
  const foregroundColor = useCSSVariable('--foreground') as string

  return (
    <View className="gap-6">
      <WalletFeatureAccount account={account} disconnect={wallet.disconnect} />
      <WalletFeatureBalance account={account} />
      <Link asChild href="./activity">
        <Button variant="outline">
          <View className="flex-row items-center justify-center gap-2">
            <DuotoneCompassIcon color={foregroundColor} size={18} />
            <Button.Label>Activity</Button.Label>
          </View>
        </Button>
      </Link>
    </View>
  )
}
