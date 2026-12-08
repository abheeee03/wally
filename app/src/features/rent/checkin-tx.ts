import type { Address, TransactionSendingSigner } from '@solana/kit'
import type { Account } from '@wallet-ui/react-native-kit'

import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { executeWalletSignAndSendTransaction } from '@/features/wallet/util/execute-wallet-sign-and-send-transaction'

export function buildCheckInMemoText(healthScore: number): string {
  return `Wally Check-In · Health ${healthScore}/100`
}

export async function executeDailyCheckInTransaction({
  account,
  client,
  healthScore,
  getTransactionSigner,
}: {
  account: Account
  client: SolanaClient
  healthScore: number
  getTransactionSigner: (address: Address, minContextSlot: bigint) => TransactionSendingSigner
}): Promise<string> {
  return executeWalletSignAndSendTransaction({
    account,
    client,
    getTransactionSigner,
    text: buildCheckInMemoText(healthScore),
  })
}
