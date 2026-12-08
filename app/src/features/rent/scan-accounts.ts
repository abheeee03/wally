import { address } from '@solana/kit'

import { LAMPORTS_PER_SOL } from '@/constants/thresholds'
import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import type { RentAccountItem, RentScanResult } from '@/features/caretaker/types'

export const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

interface ParsedTokenAccountInfo {
  mint?: string
  tokenAmount?: {
    amount?: string
    uiAmount?: number | null
  }
  extensions?: {
    extension?: string
    state?: {
      withheldAmount?: string | number
    }
  }[]
}

function hasNonZeroWithheldFee(info: ParsedTokenAccountInfo): boolean {
  if (!Array.isArray(info.extensions)) return false
  return info.extensions.some((ext) => {
    if (ext.extension !== 'transferFeeAmount') return false
    const withheld = Number(ext.state?.withheldAmount ?? 0)
    return Number.isFinite(withheld) && withheld > 0
  })
}

async function scanProgramAccounts(
  client: SolanaClient,
  ownerAddress: string,
  programId: string,
): Promise<RentAccountItem[]> {
  const response = await client.rpc
    .getTokenAccountsByOwner(
      address(ownerAddress),
      { programId: address(programId) },
      { commitment: 'confirmed', encoding: 'jsonParsed' },
    )
    .send()

  const items: RentAccountItem[] = []
  for (const entry of response.value) {
    const data = entry.account.data as unknown as {
      parsed?: { info?: ParsedTokenAccountInfo }
    }
    const info = data?.parsed?.info
    if (!info) continue

    const rawAmount = info.tokenAmount?.amount
    const uiAmount = info.tokenAmount?.uiAmount
    const isZeroBalance = rawAmount === '0' || uiAmount === 0
    if (!isZeroBalance) continue

    if (programId === TOKEN_2022_PROGRAM_ID && hasNonZeroWithheldFee(info)) {
      continue
    }

    const lamports = Number(entry.account.lamports)
    items.push({
      address: String(entry.pubkey),
      mint: info.mint ?? 'unknown',
      programId,
      lamports: Number.isFinite(lamports) ? lamports : 0,
      isToken2022: programId === TOKEN_2022_PROGRAM_ID,
    })
  }

  return items
}

export async function scanEmptyTokenAccounts(client: SolanaClient, ownerAddress: string): Promise<RentScanResult> {
  const [splAccounts, token2022Accounts] = await Promise.all([
    scanProgramAccounts(client, ownerAddress, SPL_TOKEN_PROGRAM_ID),
    scanProgramAccounts(client, ownerAddress, TOKEN_2022_PROGRAM_ID),
  ])

  const emptyAccounts = [...splAccounts, ...token2022Accounts]
  const reclaimableLamports = emptyAccounts.reduce((sum, item) => sum + item.lamports, 0)

  return {
    emptyAccounts,
    emptyAccountCount: emptyAccounts.length,
    reclaimableLamports,
    reclaimableSol: reclaimableLamports / LAMPORTS_PER_SOL,
  }
}
