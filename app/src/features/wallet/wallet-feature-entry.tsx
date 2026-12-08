import { useMobileWallet } from '@wallet-ui/react-native-kit'

import { CompanionDashboard } from '@/features/caretaker/ui/companion-dashboard'

export function WalletFeatureEntry() {
  const wallet = useMobileWallet()

  return <CompanionDashboard account={wallet.account} wallet={wallet} />
}
