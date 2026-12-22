export const GRID_SIZE = 4
export const TOTAL_TILES = GRID_SIZE * GRID_SIZE // 16 tiles indexed 0..15
export const DRONES_PER_SIDE = 3
export const SHOT_CLOCK_SECONDS = 5
export const FULL_BOARD_MASK = (1 << TOTAL_TILES) - 1

export type MatchStatus = 'lobby' | 'placing' | 'playing' | 'finished'
export type TurnOwner = 0 | 1 // 0 = Player 1 (User), 1 = Player 2 (Wally CPU)
export type BotDifficulty = 'casual' | 'tactical'

export interface LastShotEvent {
  attacker: TurnOwner
  tile: number
  isHit: boolean
  isTimeout: boolean
  seq: number
  timestamp: number
}

export interface DroneDefenseMatch {
  matchId: number
  status: MatchStatus
  isSolo: boolean
  difficulty: BotDifficulty
  turn: TurnOwner
  p1DronesBitmap: number
  p2DronesBitmap: number
  p1ShotsBitmap: number
  p2ShotsBitmap: number
  p1HitsBitmap: number
  p2HitsBitmap: number
  p1HitsCount: number
  p2HitsCount: number
  botCommitmentHash: string
  botSeedNonce: number
  revealedAtEnd: boolean
  winner: TurnOwner | null
  lastEvent: LastShotEvent | null
  turnStartedAt: number
  startedAt: number | null
  finishedAt: number | null
  seq: number
}

export interface MatchSummary {
  won: boolean
  winner: TurnOwner
  playerHits: number
  botHits: number
  playerShots: number
  botShots: number
  accuracyPct: number
  durationMs: number
  xpEarned: number
  dronesDestroyed: number
  perfectWin: boolean
  botCommitmentHash: string
  botDronesRevealed: number[]
}

export type RngFn = () => number

export function isValidTile(tile: number): boolean {
  return Number.isInteger(tile) && tile >= 0 && tile < TOTAL_TILES
}

export function hasBit(bitmap: number, tile: number): boolean {
  if (!isValidTile(tile)) return false
  return (bitmap & (1 << tile)) !== 0
}

export function setBit(bitmap: number, tile: number): number {
  if (!isValidTile(tile)) return bitmap
  return (bitmap | (1 << tile)) & FULL_BOARD_MASK
}

export function clearBit(bitmap: number, tile: number): number {
  if (!isValidTile(tile)) return bitmap
  return bitmap & ~(1 << tile) & FULL_BOARD_MASK
}

export function countBits(bitmap: number): number {
  let v = bitmap & FULL_BOARD_MASK
  let c = 0
  while (v !== 0) {
    v &= v - 1
    c += 1
  }
  return c
}

export function tilesFromBitmap(bitmap: number): number[] {
  const out: number[] = []
  for (let i = 0; i < TOTAL_TILES; i += 1) {
    if (hasBit(bitmap, i)) out.push(i)
  }
  return out
}

export function bitmapFromTiles(tiles: readonly number[]): number {
  let mask = 0
  for (const t of tiles) {
    if (isValidTile(t)) mask |= 1 << t
  }
  return mask & FULL_BOARD_MASK
}

export function tileToRowCol(tile: number): { row: number; col: number } {
  return {
    row: Math.floor(tile / GRID_SIZE),
    col: tile % GRID_SIZE,
  }
}

export function formatTileCoord(tile: number): string {
  const { row, col } = tileToRowCol(tile)
  return `${String.fromCharCode(65 + col)}${row + 1}`
}

export function getRemainingTiles(shotsBitmap: number): number[] {
  const remaining: number[] = []
  for (let i = 0; i < TOTAL_TILES; i += 1) {
    if (!hasBit(shotsBitmap, i)) remaining.push(i)
  }
  return remaining
}

export function pickRandomDroneTiles(count = DRONES_PER_SIDE, rng: RngFn = Math.random): number[] {
  const pool = Array.from({ length: TOTAL_TILES }, (_, i) => i)
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = pool[i]!
    pool[i] = pool[j]!
    pool[j] = tmp
  }
  return pool.slice(0, Math.min(count, TOTAL_TILES)).sort((a, b) => a - b)
}

/**
 * Pure offline FNV-1a-based commitment hash simulating TEE/VRF board sealing
 * so players can verify post-match that the bot's board never changed mid-game.
 */
export function computeBoardCommitment(dronesBitmap: number, nonce: number): string {
  const input = `wally-dd:${dronesBitmap}:${nonce}`
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0').toUpperCase()
}

export function createMatchState(difficulty: BotDifficulty = 'casual', now = Date.now()): DroneDefenseMatch {
  return {
    matchId: Math.floor(now / 1000) % 100000,
    status: 'lobby',
    isSolo: true,
    difficulty,
    turn: 0,
    p1DronesBitmap: bitmapFromTiles([1, 6, 13]), // Nice showcase formation in lobby
    p2DronesBitmap: bitmapFromTiles([2, 8, 11]),
    p1ShotsBitmap: 0,
    p2ShotsBitmap: 0,
    p1HitsBitmap: 0,
    p2HitsBitmap: 0,
    p1HitsCount: 0,
    p2HitsCount: 0,
    botCommitmentHash: '',
    botSeedNonce: 0,
    revealedAtEnd: false,
    winner: null,
    lastEvent: null,
    turnStartedAt: now,
    startedAt: null,
    finishedAt: null,
    seq: 0,
  }
}

export function startPlacement(difficulty: BotDifficulty, now = Date.now()): DroneDefenseMatch {
  return {
    ...createMatchState(difficulty, now),
    status: 'placing',
    p1DronesBitmap: 0,
    p2DronesBitmap: 0,
  }
}

export function togglePlacementTile(match: DroneDefenseMatch, tile: number): DroneDefenseMatch {
  if (match.status !== 'placing' || !isValidTile(tile)) return match
  if (hasBit(match.p1DronesBitmap, tile)) {
    return { ...match, p1DronesBitmap: clearBit(match.p1DronesBitmap, tile) }
  }
  if (countBits(match.p1DronesBitmap) >= DRONES_PER_SIDE) {
    return match
  }
  return { ...match, p1DronesBitmap: setBit(match.p1DronesBitmap, tile) }
}

export function randomizePlayerDrones(match: DroneDefenseMatch, rng: RngFn = Math.random): DroneDefenseMatch {
  if (match.status !== 'placing') return match
  return {
    ...match,
    p1DronesBitmap: bitmapFromTiles(pickRandomDroneTiles(DRONES_PER_SIDE, rng)),
  }
}

export function clearPlayerDrones(match: DroneDefenseMatch): DroneDefenseMatch {
  if (match.status !== 'placing') return match
  return { ...match, p1DronesBitmap: 0 }
}

export function placeDronesAndStart(
  match: DroneDefenseMatch,
  options?: { now?: number; rng?: RngFn; botDroneTiles?: readonly number[]; firstTurn?: TurnOwner; nonce?: number },
): DroneDefenseMatch {
  if (match.status !== 'placing') return match
  if (countBits(match.p1DronesBitmap) !== DRONES_PER_SIDE) return match

  const now = options?.now ?? Date.now()
  const rng = options?.rng ?? Math.random
  const botBitmap =
    options?.botDroneTiles && options.botDroneTiles.length === DRONES_PER_SIDE
      ? bitmapFromTiles(options.botDroneTiles)
      : bitmapFromTiles(pickRandomDroneTiles(DRONES_PER_SIDE, rng))

  if (countBits(botBitmap) !== DRONES_PER_SIDE) {
    throw new Error('Bot must place exactly 3 distinct drones')
  }

  const nonce = options?.nonce ?? Math.floor(rng() * 0xffff)
  return {
    ...match,
    status: 'playing',
    p2DronesBitmap: botBitmap,
    botSeedNonce: nonce,
    botCommitmentHash: computeBoardCommitment(botBitmap, nonce),
    turn: options?.firstTurn ?? 0,
    p1ShotsBitmap: 0,
    p2ShotsBitmap: 0,
    p1HitsBitmap: 0,
    p2HitsBitmap: 0,
    p1HitsCount: 0,
    p2HitsCount: 0,
    revealedAtEnd: false,
    winner: null,
    lastEvent: null,
    turnStartedAt: now,
    startedAt: now,
    finishedAt: null,
  }
}

export function fireShot(
  match: DroneDefenseMatch,
  attacker: TurnOwner,
  targetTile: number,
  options?: { isTimeout?: boolean; now?: number },
): DroneDefenseMatch {
  if (match.status !== 'playing' || match.turn !== attacker || !isValidTile(targetTile)) {
    return match
  }

  const attackerShots = attacker === 0 ? match.p1ShotsBitmap : match.p2ShotsBitmap
  if (hasBit(attackerShots, targetTile)) return match

  const now = options?.now ?? Date.now()
  const defenderDrones = attacker === 0 ? match.p2DronesBitmap : match.p1DronesBitmap
  const isHit = hasBit(defenderDrones, targetTile)
  const nextSeq = match.seq + 1

  const nextP1Shots = attacker === 0 ? setBit(match.p1ShotsBitmap, targetTile) : match.p1ShotsBitmap
  const nextP2Shots = attacker === 1 ? setBit(match.p2ShotsBitmap, targetTile) : match.p2ShotsBitmap
  const nextP1Hits = attacker === 0 && isHit ? setBit(match.p1HitsBitmap, targetTile) : match.p1HitsBitmap
  const nextP2Hits = attacker === 1 && isHit ? setBit(match.p2HitsBitmap, targetTile) : match.p2HitsBitmap
  const nextP1HitsCount = countBits(nextP1Hits)
  const nextP2HitsCount = countBits(nextP2Hits)

  const finished = nextP1HitsCount >= DRONES_PER_SIDE || nextP2HitsCount >= DRONES_PER_SIDE
  const winner: TurnOwner | null =
    nextP1HitsCount >= DRONES_PER_SIDE ? 0 : nextP2HitsCount >= DRONES_PER_SIDE ? 1 : null

  return {
    ...match,
    p1ShotsBitmap: nextP1Shots,
    p2ShotsBitmap: nextP2Shots,
    p1HitsBitmap: nextP1Hits,
    p2HitsBitmap: nextP2Hits,
    p1HitsCount: nextP1HitsCount,
    p2HitsCount: nextP2HitsCount,
    status: finished ? 'finished' : 'playing',
    revealedAtEnd: finished,
    winner,
    turn: finished ? attacker : attacker === 0 ? 1 : 0,
    lastEvent: {
      attacker,
      tile: targetTile,
      isHit,
      isTimeout: Boolean(options?.isTimeout),
      seq: nextSeq,
      timestamp: now,
    },
    turnStartedAt: now,
    finishedAt: finished ? now : null,
    seq: nextSeq,
  }
}

export function pickRandomRemainingTile(shotsBitmap: number, rng: RngFn = Math.random): number | null {
  const remaining = getRemainingTiles(shotsBitmap)
  if (remaining.length === 0) return null
  return remaining[Math.floor(rng() * remaining.length)]!
}

export function chooseBotShot(match: DroneDefenseMatch, rng: RngFn = Math.random): number | null {
  const remaining = getRemainingTiles(match.p2ShotsBitmap)
  if (remaining.length === 0) return null
  if (match.difficulty === 'casual') {
    return remaining[Math.floor(rng() * remaining.length)]!
  }

  let totalWeight = 0
  const weights = remaining.map((tile) => {
    const { row, col } = tileToRowCol(tile)
    let w = 1.0
    if ((row === 1 || row === 2) && (col === 1 || col === 2)) w += 0.7
    if ((row + col) % 2 === 0 && countBits(match.p2ShotsBitmap) < 8) w += 0.35
    const dirs: [number, number][] = [
      [row - 1, col],
      [row + 1, col],
      [row, col - 1],
      [row, col + 1],
    ]
    for (const [nr, nc] of dirs) {
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue
      const nt = nr * GRID_SIZE + nc
      if (hasBit(match.p2ShotsBitmap, nt) && !hasBit(match.p2HitsBitmap, nt)) {
        w *= 0.88
      }
    }
    totalWeight += w
    return w
  })

  let roll = rng() * totalWeight
  for (let i = 0; i < remaining.length; i += 1) {
    roll -= weights[i]!
    if (roll <= 0) return remaining[i]!
  }
  return remaining[remaining.length - 1]!
}

export function computeMatchSummary(match: DroneDefenseMatch): MatchSummary {
  const won = match.winner === 0
  const playerShots = countBits(match.p1ShotsBitmap)
  const botShots = countBits(match.p2ShotsBitmap)
  const accuracyPct = playerShots > 0 ? Math.round((match.p1HitsCount / playerShots) * 100) : 0
  const durationMs =
    match.startedAt !== null && match.finishedAt !== null ? Math.max(0, match.finishedAt - match.startedAt) : 0
  const perfectWin = won && match.p2HitsCount === 0
  const diffBonus = match.difficulty === 'tactical' ? 25 : 0
  const xpEarned =
    (won ? 60 + diffBonus : 20) +
    match.p1HitsCount * 15 +
    (perfectWin ? 35 : 0) +
    (won && accuracyPct >= 50 ? 15 : 0)

  return {
    won,
    winner: match.winner ?? 1,
    playerHits: match.p1HitsCount,
    botHits: match.p2HitsCount,
    playerShots,
    botShots,
    accuracyPct,
    durationMs,
    xpEarned,
    dronesDestroyed: match.p1HitsCount,
    perfectWin,
    botCommitmentHash: match.botCommitmentHash,
    botDronesRevealed: tilesFromBitmap(match.p2DronesBitmap),
  }
}
