import type { Address } from '@solana/kit'

import {
  hasBit,
  TOTAL_TILES,
  type DroneDefenseMatch,
  type LastShotEvent,
  type TurnOwner,
} from '@/features/battle/drone-defense-core'
import type { DecodedMatchState } from './program-client'

export function findNewBit(prevBitmap: number, nextBitmap: number): number | null {
  const diff = (nextBitmap ^ prevBitmap) & ((1 << TOTAL_TILES) - 1)
  if (diff === 0) return null
  for (let i = 0; i < TOTAL_TILES; i += 1) {
    if ((diff & (1 << i)) !== 0) return i
  }
  return null
}

/**
 * Projects a MagicBlock Private ER / L1 `DecodedMatchState` onto the UI's `DroneDefenseMatch`
 * from the perspective of `playerAddress` (supporting both P1/Host and P2/Guest),
 * preserving shot animation events and fog-of-war until match completion.
 */
export function syncMatchFromOnchain(
  prev: DroneDefenseMatch,
  onchain: DecodedMatchState,
  playerAddress: Address,
  options: { now?: number; isTimeout?: boolean } = {},
): DroneDefenseMatch {
  const now = options.now ?? Date.now()
  const amPlayerOne = onchain.playerOne === playerAddress

  const myShotsBitmap = amPlayerOne ? onchain.p1ShotsBitmap : onchain.p2ShotsBitmap
  const oppShotsBitmap = amPlayerOne ? onchain.p2ShotsBitmap : onchain.p1ShotsBitmap
  const myHitsBitmap = amPlayerOne ? onchain.p1HitsBitmap : onchain.p2HitsBitmap
  const oppHitsBitmap = amPlayerOne ? onchain.p2HitsBitmap : onchain.p1HitsBitmap
  const myHitsCount = amPlayerOne ? onchain.p1HitsCount : onchain.p2HitsCount
  const oppHitsCount = amPlayerOne ? onchain.p2HitsCount : onchain.p1HitsCount
  const myTurn: TurnOwner = amPlayerOne
    ? onchain.turn
    : ((onchain.turn === 0 ? 1 : 0) as TurnOwner)

  const status: DroneDefenseMatch['status'] =
    onchain.status === 'Finished'
      ? 'finished'
      : onchain.status === 'InProgress'
        ? 'playing'
        : 'placing'

  const newMyTile = findNewBit(prev.p1ShotsBitmap, myShotsBitmap)
  const newOppTile = findNewBit(prev.p2ShotsBitmap, oppShotsBitmap)

  let lastEvent: LastShotEvent | null = prev.lastEvent
  let nextSeq = prev.seq

  if (newMyTile !== null) {
    nextSeq += 1
    lastEvent = {
      attacker: 0,
      tile: newMyTile,
      isHit: hasBit(myHitsBitmap, newMyTile),
      isTimeout: Boolean(options.isTimeout),
      seq: nextSeq,
      timestamp: now,
    }
  } else if (newOppTile !== null) {
    nextSeq += 1
    lastEvent = {
      attacker: 1,
      tile: newOppTile,
      isHit: hasBit(oppHitsBitmap, newOppTile),
      isTimeout: Boolean(options.isTimeout),
      seq: nextSeq,
      timestamp: now,
    }
  }

  const finished = status === 'finished'
  const winner: TurnOwner | null =
    finished && onchain.winner
      ? onchain.winner === playerAddress
        ? 0
        : 1
      : prev.winner

  const myRevealed = amPlayerOne ? onchain.p1DronesRevealed : onchain.p2DronesRevealed
  const oppRevealed = amPlayerOne ? onchain.p2DronesRevealed : onchain.p1DronesRevealed

  const justStarted = prev.status !== 'playing' && status === 'playing'
  const turnChanged = prev.turn !== myTurn || newMyTile !== null || newOppTile !== null

  return {
    ...prev,
    matchId: Number(onchain.matchId % 100000n),
    status,
    isSolo: onchain.isSolo,
    turn: myTurn,
    p1DronesBitmap: finished && myRevealed !== 0 ? myRevealed : prev.p1DronesBitmap,
    p2DronesBitmap: finished ? oppRevealed : prev.p2DronesBitmap,
    p1ShotsBitmap: myShotsBitmap,
    p2ShotsBitmap: oppShotsBitmap,
    p1HitsBitmap: myHitsBitmap,
    p2HitsBitmap: oppHitsBitmap,
    p1HitsCount: myHitsCount,
    p2HitsCount: oppHitsCount,
    revealedAtEnd: finished,
    winner,
    lastEvent,
    startedAt: prev.startedAt ?? (justStarted ? now : null),
    finishedAt: finished ? (prev.finishedAt ?? now) : null,
    turnStartedAt: justStarted || turnChanged ? now : prev.turnStartedAt,
    seq: nextSeq,
  }
}
