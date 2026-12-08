import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  assertIsTransactionMessageWithSingleSendingSigner,
  createTransactionMessage,
  getBase58Decoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signAndSendTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type TransactionSendingSigner,
} from '@solana/kit'
import type { Account } from '@wallet-ui/react-native-kit'

import { HEALTH_THRESHOLDS } from '@/constants/thresholds'
import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import type { RentAccountItem } from '@/features/caretaker/types'

/** SPL Token / Token-2022 `CloseAccount` instruction discriminator byte. */
const CLOSE_ACCOUNT_DISCRIMINATOR = new Uint8Array([9])

export function chunkRentAccounts(
  accounts: RentAccountItem[],
  batchSize: number = HEALTH_THRESHOLDS.RENT_BATCH_SIZE,
): RentAccountItem[][] {
  if (batchSize <= 0) {
    throw new Error('batchSize must be positive')
  }
  const batches: RentAccountItem[][] = []
  for (let i = 0; i < accounts.length; i += batchSize) {
    batches.push(accounts.slice(i, i + batchSize))
  }
  return batches
}

export function createCloseTokenAccountInstruction(item: RentAccountItem, ownerAddress: string): Instruction {
  const owner = address(ownerAddress)
  return {
    programAddress: address(item.programId),
    accounts: [
      { address: address(item.address), role: AccountRole.WRITABLE },
      { address: owner, role: AccountRole.WRITABLE },
      { address: owner, role: AccountRole.READONLY_SIGNER },
    ],
    data: CLOSE_ACCOUNT_DISCRIMINATOR,
  }
}

export async function executeReclaimRentTransactions({
  account,
  client,
  emptyAccounts,
  getTransactionSigner,
}: {
  account: Account
  client: SolanaClient
  emptyAccounts: RentAccountItem[]
  getTransactionSigner: (address: Address, minContextSlot: bigint) => TransactionSendingSigner
}): Promise<string[]> {
  const batches = chunkRentAccounts(emptyAccounts, HEALTH_THRESHOLDS.RENT_BATCH_SIZE)
  const signatures: string[] = []

  for (const batch of batches) {
    const {
      context: { slot: minContextSlot },
      value: latestBlockhash,
    } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()

    const transactionSigner = getTransactionSigner(account.address, minContextSlot)
    const instructions = batch.map((item) => createCloseTokenAccountInstruction(item, String(account.address)))

    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (tx) => setTransactionMessageFeePayerSigner(transactionSigner, tx),
      (tx) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, tx),
      (tx) => appendTransactionMessageInstructions(instructions, tx),
    )

    assertIsTransactionMessageWithSingleSendingSigner(message)
    const signatureBytes = await signAndSendTransactionMessageWithSigners(message)
    const signature = getBase58Decoder().decode(signatureBytes)
    if (!signature) {
      throw new Error('Transaction submitted but no signature was returned.')
    }
    signatures.push(signature)
  }

  return signatures
}
