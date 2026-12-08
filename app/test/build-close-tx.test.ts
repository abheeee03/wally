import { AccountRole } from '@solana/kit'
import { describe, expect, it } from 'vitest'

import { chunkRentAccounts, createCloseTokenAccountInstruction } from '@/features/rent/build-close-tx'
import { SPL_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from '@/features/rent/scan-accounts'
import type { RentAccountItem } from '@/features/caretaker/types'

const OWNER = 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg'

describe('build-close-tx', () => {
  it('chunks 25 empty accounts into batches of 10, 10, 5', () => {
    const accounts: RentAccountItem[] = Array.from({ length: 25 }, (_, i) => ({
      address: '11111111111111111111111111111111',
      mint: `Mint${i}`,
      programId: i % 2 === 0 ? SPL_TOKEN_PROGRAM_ID : TOKEN_2022_PROGRAM_ID,
      lamports: 2_039_280,
      isToken2022: i % 2 === 1,
    }))

    const batches = chunkRentAccounts(accounts, 10)
    expect(batches).toHaveLength(3)
    expect(batches[0]).toHaveLength(10)
    expect(batches[1]).toHaveLength(10)
    expect(batches[2]).toHaveLength(5)
  })

  it('builds CloseAccount instruction with matching program ID and signer roles', () => {
    const splIx = createCloseTokenAccountInstruction(
      {
        address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        mint: 'Mint1',
        programId: SPL_TOKEN_PROGRAM_ID,
        lamports: 2_039_280,
        isToken2022: false,
      },
      OWNER,
    )
    expect(splIx.programAddress).toBe(SPL_TOKEN_PROGRAM_ID)
    expect(splIx.data).toEqual(new Uint8Array([9]))
    expect(splIx.accounts).toEqual([
      { address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', role: AccountRole.WRITABLE },
      { address: OWNER, role: AccountRole.WRITABLE },
      { address: OWNER, role: AccountRole.READONLY_SIGNER },
    ])

    const token22Ix = createCloseTokenAccountInstruction(
      {
        address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
        mint: 'Mint2',
        programId: TOKEN_2022_PROGRAM_ID,
        lamports: 2_039_280,
        isToken2022: true,
      },
      OWNER,
    )
    expect(token22Ix.programAddress).toBe(TOKEN_2022_PROGRAM_ID)
  })
})
