import { describe, expect, it } from 'vitest'
import { address, getAddressEncoder } from '@solana/kit'

import { createMatchState, placeDronesAndStart, startPlacement } from '@/features/battle/drone-defense-core'
import {
  ACCOUNT_DISCRIMINATORS,
  buildCreateMatchInstruction,
  buildFireShotInstruction,
  buildFinishAndCommitInstruction,
  buildInitBoardPermissionInstruction,
  decodeMatchState,
  decodePlayerBoard,
  decodeWallyPlayer,
  deriveBoardPermissionPda,
  deriveDelegationPdas,
  deriveMatchStatePda,
  derivePlayerBoardPda,
  derivePlayerProfilePda,
  deriveSessionTokenV2Pda,
  deriveVrfProgramIdentityPda,
  IX_DISCRIMINATORS,
  MAGIC_CONTEXT_ID,
  MAGIC_PROGRAM_ID,
  PERMISSION_PROGRAM_ID,
  WALLY_DRONE_DEFENSE_PROGRAM_ID,
} from '@/features/battle/onchain/program-client'
import { findNewBit, syncMatchFromOnchain } from '@/features/battle/onchain/sync-onchain-match'

const addressEncoder = getAddressEncoder()

function writeMatchStateBytes(params: {
  matchId: bigint
  playerOne: ReturnType<typeof address>
  playerTwo: ReturnType<typeof address>
  isSolo: boolean
  turn: 0 | 1
  status: number
  p1ShotsBitmap: number
  p2ShotsBitmap: number
  p1HitsBitmap: number
  p2HitsBitmap: number
  p1HitsCount: number
  p2HitsCount: number
  p1DronesRevealed: number
  p2DronesRevealed: number
  turnDeadlineSlot: bigint
  winner: ReturnType<typeof address> | null
  vrfNextNonce: bigint
  vrfPendingNonce: bigint
  vrfPendingSince: bigint
  statsApplied: boolean
  bump: number
}): Uint8Array {
  const hasWinner = params.winner !== null
  const totalLen = 106 + (hasWinner ? 32 : 0) + 26
  const out = new Uint8Array(totalLen)
  const view = new DataView(out.buffer)

  out.set(ACCOUNT_DISCRIMINATORS.MatchState, 0)
  view.setBigUint64(8, params.matchId, true)
  out.set(Uint8Array.from(addressEncoder.encode(params.playerOne)), 16)
  out.set(Uint8Array.from(addressEncoder.encode(params.playerTwo)), 48)
  out[80] = params.isSolo ? 1 : 0
  out[81] = params.turn
  out[82] = params.status
  view.setUint16(83, params.p1ShotsBitmap, true)
  view.setUint16(85, params.p2ShotsBitmap, true)
  view.setUint16(87, params.p1HitsBitmap, true)
  view.setUint16(89, params.p2HitsBitmap, true)
  out[91] = params.p1HitsCount
  out[92] = params.p2HitsCount
  view.setUint16(93, params.p1DronesRevealed, true)
  view.setUint16(95, params.p2DronesRevealed, true)
  view.setBigUint64(97, params.turnDeadlineSlot, true)

  let offset = 106
  if (params.winner) {
    out[105] = 1
    out.set(Uint8Array.from(addressEncoder.encode(params.winner)), 106)
    offset = 138
  } else {
    out[105] = 0
  }

  view.setBigUint64(offset, params.vrfNextNonce, true)
  view.setBigUint64(offset + 8, params.vrfPendingNonce, true)
  view.setBigInt64(offset + 16, params.vrfPendingSince, true)
  out[offset + 24] = params.statsApplied ? 1 : 0
  out[offset + 25] = params.bump
  return out
}

describe('Drone Defense on-chain client & Borsh codecs', () => {
  const wallet = address('Eyt21KBUwkXGfnTRqDexJDYkcBtm7CGEiq3FVf5s49u3')
  const sessionSigner = address('11111111111111111111111111111112')

  it('derives deterministic PDAs matching Anchor seeds', async () => {
    const matchId = 42n
    const [profileA, profileB] = await Promise.all([
      derivePlayerProfilePda(wallet),
      derivePlayerProfilePda(wallet),
    ])
    expect(profileA).toBe(profileB)

    const [matchPda, p1BoardPda, botBoardPda, sessionPda, vrfIdentity] = await Promise.all([
      deriveMatchStatePda(matchId),
      derivePlayerBoardPda(matchId, wallet),
      derivePlayerBoardPda(matchId, WALLY_DRONE_DEFENSE_PROGRAM_ID),
      deriveSessionTokenV2Pda(sessionSigner, wallet),
      deriveVrfProgramIdentityPda(),
    ])
    expect(matchPda).not.toBe(p1BoardPda)
    expect(p1BoardPda).not.toBe(botBoardPda)
    expect(sessionPda).toBeTruthy()
    expect(vrfIdentity).toBeTruthy()

    const delegation = await deriveDelegationPdas(matchPda)
    const permission = await deriveBoardPermissionPda(p1BoardPda)
    expect(delegation.buffer).not.toBe(delegation.delegationRecord)
    expect(delegation.delegationRecord).not.toBe(delegation.delegationMetadata)
    expect(permission).toBeTruthy()
  })

  it('encodes exact IDL discriminators and account layouts', async () => {
    const matchPda = await deriveMatchStatePda(99n)
    const p1BoardPda = await derivePlayerBoardPda(99n, wallet)
    const botBoardPda = await derivePlayerBoardPda(99n, WALLY_DRONE_DEFENSE_PROGRAM_ID)
    const profilePda = await derivePlayerProfilePda(wallet)
    const sessionPda = await deriveSessionTokenV2Pda(sessionSigner, wallet)

    const createIx = buildCreateMatchInstruction({
      matchId: 99n,
      isSolo: true,
      matchState: matchPda,
      p1Board: p1BoardPda,
      playerOne: wallet,
    })
    expect(Array.from(createIx.data!.slice(0, 8))).toEqual(IX_DISCRIMINATORS.createMatch)
    expect(createIx.data!.length).toBe(17)

    const permIx = await buildInitBoardPermissionInstruction({
      matchId: 99n,
      payer: sessionSigner,
      matchState: matchPda,
      board: p1BoardPda,
      sessionToken: sessionPda,
    })
    expect(permIx.accounts![4]!.address).toBe(PERMISSION_PROGRAM_ID)
    expect(permIx.accounts![7]!.address).toBe(sessionPda)

    const shotIx = buildFireShotInstruction({
      matchId: 99n,
      targetTile: 7,
      isTimeoutAuto: false,
      matchState: matchPda,
      attackerBoard: p1BoardPda,
      defenderBoard: botBoardPda,
      signer: sessionSigner,
      sessionToken: sessionPda,
    })
    expect(Array.from(shotIx.data!.slice(0, 8))).toEqual(IX_DISCRIMINATORS.fireShot)
    expect(shotIx.data![16]).toBe(7)
    expect(shotIx.data![17]).toBe(0)

    const finishIx = await buildFinishAndCommitInstruction({
      matchId: 99n,
      payer: sessionSigner,
      matchState: matchPda,
      p1Board: p1BoardPda,
      p2Board: botBoardPda,
      p1Profile: profilePda,
      sessionToken: sessionPda,
    })
    expect(finishIx.accounts![8]!.address).toBe(sessionPda)
    expect(finishIx.accounts![9]!.address).toBe(MAGIC_PROGRAM_ID)
    expect(finishIx.accounts![10]!.address).toBe(MAGIC_CONTEXT_ID)
  })

  it('decodes MatchState with Option::None and Option::Some winners, PlayerBoard, and WallyPlayer', () => {
    const inProgressBytes = writeMatchStateBytes({
      matchId: 77n,
      playerOne: wallet,
      playerTwo: WALLY_DRONE_DEFENSE_PROGRAM_ID,
      isSolo: true,
      turn: 1,
      status: 2,
      p1ShotsBitmap: 0b0000_0000_0000_0101,
      p2ShotsBitmap: 0b0000_0000_0000_0010,
      p1HitsBitmap: 0b0000_0000_0000_0100,
      p2HitsBitmap: 0,
      p1HitsCount: 1,
      p2HitsCount: 0,
      p1DronesRevealed: 0,
      p2DronesRevealed: 0,
      turnDeadlineSlot: 123456n,
      winner: null,
      vrfNextNonce: 1n,
      vrfPendingNonce: 0n,
      vrfPendingSince: 1700000000n,
      statsApplied: false,
      bump: 254,
    })
    const decodedInProgress = decodeMatchState(inProgressBytes)
    expect(decodedInProgress.status).toBe('InProgress')
    expect(decodedInProgress.turn).toBe(1)
    expect(decodedInProgress.winner).toBeNull()
    expect(decodedInProgress.vrfNextNonce).toBe(1n)
    expect(decodedInProgress.bump).toBe(254)

    const finishedBytes = writeMatchStateBytes({
      matchId: 77n,
      playerOne: wallet,
      playerTwo: WALLY_DRONE_DEFENSE_PROGRAM_ID,
      isSolo: true,
      turn: 0,
      status: 3,
      p1ShotsBitmap: 0b0000_0000_0000_1111,
      p2ShotsBitmap: 0b0000_0000_0000_0010,
      p1HitsBitmap: 0b0000_0000_0000_1101,
      p2HitsBitmap: 0,
      p1HitsCount: 3,
      p2HitsCount: 0,
      p1DronesRevealed: 0b0000_0000_0010_0101,
      p2DronesRevealed: 0b0000_0000_0000_1101,
      turnDeadlineSlot: 123500n,
      winner: wallet,
      vrfNextNonce: 1n,
      vrfPendingNonce: 0n,
      vrfPendingSince: 1700000000n,
      statsApplied: true,
      bump: 254,
    })
    const decodedFinished = decodeMatchState(finishedBytes)
    expect(decodedFinished.status).toBe('Finished')
    expect(decodedFinished.winner).toBe(wallet)
    expect(decodedFinished.statsApplied).toBe(true)
    expect(decodedFinished.p2DronesRevealed).toBe(0b0000_0000_0000_1101)

    const boardBytes = new Uint8Array(53)
    const bView = new DataView(boardBytes.buffer)
    boardBytes.set(ACCOUNT_DISCRIMINATORS.PlayerBoard, 0)
    bView.setBigUint64(8, 77n, true)
    boardBytes.set(Uint8Array.from(addressEncoder.encode(wallet)), 16)
    bView.setUint16(48, 0b10101, true)
    boardBytes[50] = 1
    boardBytes[51] = 0
    boardBytes[52] = 251
    const decodedBoard = decodePlayerBoard(boardBytes)
    expect(decodedBoard.dronesBitmap).toBe(0b10101)
    expect(decodedBoard.isReady).toBe(true)
    expect(decodedBoard.bump).toBe(251)

    const playerBytes = new Uint8Array(69)
    const pView = new DataView(playerBytes.buffer)
    playerBytes.set(ACCOUNT_DISCRIMINATORS.WallyPlayer, 0)
    playerBytes.set(Uint8Array.from(addressEncoder.encode(wallet)), 8)
    pView.setBigUint64(40, 240n, true)
    pView.setUint32(48, 3, true)
    pView.setUint32(52, 1, true)
    pView.setUint16(56, 2, true)
    pView.setUint16(58, 3, true)
    pView.setUint32(60, 10, true)
    pView.setUint32(64, 4, true)
    playerBytes[68] = 252
    const decodedPlayer = decodeWallyPlayer(playerBytes)
    expect(decodedPlayer.xp).toBe(240)
    expect(decodedPlayer.wins).toBe(3)
    expect(decodedPlayer.bestStreak).toBe(3)
    expect(decodedPlayer.matchesPlayed).toBe(4)

    let uiMatch = createMatchState('casual', 1000)
    uiMatch = startPlacement('casual', 1000)
    uiMatch = placeDronesAndStart({ ...uiMatch, p1DronesBitmap: 0b0010_0101 }, { now: 2000 })
    const synced = syncMatchFromOnchain(uiMatch, decodedFinished, wallet, { now: 3000 })
    expect(synced.status).toBe('finished')
    expect(synced.winner).toBe(0)
    expect(synced.revealedAtEnd).toBe(true)
    expect(synced.p2DronesBitmap).toBe(decodedFinished.p2DronesRevealed)
    expect(findNewBit(0b0001, 0b0101)).toBe(2)
  })

  it('reconciles Online 1v1 PvP MatchState accurately for both Host (P1) and Challenger (P2)', () => {
    const p2Wallet = address('3gsAydRG9Lz5gCEoi7cy2GNmxC8C7iHfWeRACfyL4NVd')
    const pvpMatchBytes = writeMatchStateBytes({
      matchId: 12345678n,
      playerOne: wallet,
      playerTwo: p2Wallet,
      isSolo: false,
      turn: 1,
      status: 2,
      p1ShotsBitmap: 0b0000_0000_0000_0010,
      p2ShotsBitmap: 0b0000_0000_0000_1000,
      p1HitsBitmap: 0b0000_0000_0000_0010,
      p2HitsBitmap: 0,
      p1HitsCount: 1,
      p2HitsCount: 0,
      p1DronesRevealed: 0,
      p2DronesRevealed: 0,
      turnDeadlineSlot: 999n,
      winner: null,
      vrfNextNonce: 0n,
      vrfPendingNonce: 0n,
      vrfPendingSince: 0n,
      statsApplied: false,
      bump: 253,
    })
    const decodedPvp = decodeMatchState(pvpMatchBytes)

    const placed = placeDronesAndStart(
      { ...startPlacement('tactical', 1000), p1DronesBitmap: 0b0001_0010_0100 },
      { now: 2000 },
    )
    const baseUi = {
      ...placed,
      isSolo: false,
      p1ShotsBitmap: 0,
      p2ShotsBitmap: 0,
      p1HitsCount: 0,
      p2HitsCount: 0,
    }

    const p1View = syncMatchFromOnchain(baseUi, decodedPvp, wallet, { now: 3000 })
    expect(p1View.isSolo).toBe(false)
    expect(p1View.turn).toBe(1)
    expect(p1View.p1ShotsBitmap).toBe(0b0010)
    expect(p1View.p2ShotsBitmap).toBe(0b1000)
    expect(p1View.p1HitsCount).toBe(1)
    expect(p1View.p2HitsCount).toBe(0)

    const p2View = syncMatchFromOnchain(baseUi, decodedPvp, p2Wallet, { now: 3000 })
    expect(p2View.isSolo).toBe(false)
    expect(p2View.turn).toBe(0)
    expect(p2View.p1ShotsBitmap).toBe(0b1000)
    expect(p2View.p2ShotsBitmap).toBe(0b0010)
    expect(p2View.p1HitsCount).toBe(0)
    expect(p2View.p2HitsCount).toBe(1)
  })
})
