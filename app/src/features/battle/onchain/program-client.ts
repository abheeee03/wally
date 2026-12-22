import {
  AccountRole,
  address,
  getAddressDecoder,
  getAddressEncoder,
  getProgramDerivedAddress,
  type Address,
  type Instruction,
} from '@solana/kit'

export const WALLY_DRONE_DEFENSE_PROGRAM_ID = address('3gsAydRG9Lz5gCEoi7cy2GNmxC8C7iHfWeRACfyL4NVd')
export const SESSION_KEYS_PROGRAM_ID = address('KeyspM2ssCJbqUhQ4k7sveSiY4WjnYsrXkC8oDbwde5')
export const DELEGATION_PROGRAM_ID = address('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh')
export const MAGIC_PROGRAM_ID = address('Magic11111111111111111111111111111111111111')
export const MAGIC_CONTEXT_ID = address('MagicContext1111111111111111111111111111111')
export const EPHEMERAL_VAULT_ID = address('MagicVau1t999999999999999999999999999999999')
export const PERMISSION_PROGRAM_ID = address('ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1')
export const VRF_PROGRAM_ID = address('Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz')
export const TEE_VALIDATOR_ID = address('MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo')
export const DEFAULT_L1_VRF_QUEUE = address('Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh')
export const DEFAULT_EPHEMERAL_VRF_QUEUE = address('5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc')
export const SYSTEM_PROGRAM_ID = address('11111111111111111111111111111111')
export const SLOT_HASHES_SYSVAR_ID = address('SysvarS1otHashes111111111111111111111111111')

const textEncoder = new TextEncoder()
const addressEncoder = getAddressEncoder()
const addressDecoder = getAddressDecoder()

const SEED_MATCH = textEncoder.encode('match')
const SEED_BOARD = textEncoder.encode('board')
const SEED_PLAYER = textEncoder.encode('wally_player')
const SEED_ACTION_AUTHORITY = textEncoder.encode('action_authority')
const SEED_SESSION_V2 = textEncoder.encode('session_token_v2')
const SEED_IDENTITY = textEncoder.encode('identity')
const SEED_BUFFER = textEncoder.encode('buffer')
const SEED_DELEGATION = textEncoder.encode('delegation')
const SEED_DELEGATION_METADATA = textEncoder.encode('delegation-metadata')
const SEED_PERMISSION = textEncoder.encode('permission:')

export const ACCOUNT_DISCRIMINATORS = {
  MatchState: new Uint8Array([250, 209, 137, 70, 235, 96, 121, 216]),
  PlayerBoard: new Uint8Array([120, 6, 158, 230, 127, 175, 86, 173]),
  WallyPlayer: new Uint8Array([17, 96, 89, 45, 161, 183, 164, 26]),
} as const

export const IX_DISCRIMINATORS = {
  initPlayer: [114, 27, 219, 144, 50, 15, 228, 66],
  createMatch: [107, 2, 184, 145, 70, 142, 17, 165],
  joinMatch: [244, 8, 47, 130, 192, 59, 179, 44],
  delegateMatch: [30, 116, 9, 69, 147, 61, 133, 238],
  initBoardPermission: [25, 182, 43, 119, 110, 109, 147, 187],
  closeBoardPermission: [23, 160, 38, 145, 170, 222, 247, 223],
  placeDrones: [55, 242, 136, 20, 49, 177, 198, 6],
  vrfPlaceBotDrones: [74, 101, 180, 26, 91, 94, 245, 2],
  fireShot: [66, 150, 104, 42, 242, 254, 17, 199],
  botFireShot: [61, 47, 206, 248, 229, 64, 96, 183],
  finishAndCommit: [174, 132, 61, 222, 169, 148, 147, 27],
  updateStatsDirect: [156, 173, 203, 0, 101, 12, 25, 228],
  createSessionV2: [223, 233, 108, 7, 65, 194, 235, 38],
} as const

export type OnchainMatchStatus = 'Waiting' | 'Placing' | 'InProgress' | 'Finished'

export interface DecodedMatchState {
  matchId: bigint
  playerOne: Address
  playerTwo: Address
  isSolo: boolean
  turn: 0 | 1
  status: OnchainMatchStatus
  p1ShotsBitmap: number
  p2ShotsBitmap: number
  p1HitsBitmap: number
  p2HitsBitmap: number
  p1HitsCount: number
  p2HitsCount: number
  p1DronesRevealed: number
  p2DronesRevealed: number
  turnDeadlineSlot: bigint
  winner: Address | null
  vrfNextNonce: bigint
  vrfPendingNonce: bigint
  vrfPendingSince: bigint
  statsApplied: boolean
  bump: number
}

export interface DecodedPlayerBoard {
  matchId: bigint
  owner: Address
  dronesBitmap: number
  isReady: boolean
  revealedAtEnd: boolean
  bump: number
}

export interface DecodedWallyPlayer {
  wallet: Address
  xp: number
  wins: number
  losses: number
  currentStreak: number
  bestStreak: number
  dronesDestroyed: number
  matchesPlayed: number
  bump: number
}

export function u64LeBytes(value: bigint | number): Uint8Array {
  const out = new Uint8Array(8)
  new DataView(out.buffer).setBigUint64(0, BigInt(value), true)
  return out
}

export function i64LeBytes(value: bigint | number): Uint8Array {
  const out = new Uint8Array(8)
  new DataView(out.buffer).setBigInt64(0, BigInt(value), true)
  return out
}

function concatBytes(...parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

function addrBytes(addr: Address): Uint8Array {
  return Uint8Array.from(addressEncoder.encode(addr))
}

function matchDiscriminator(data: Uint8Array, expected: Uint8Array): boolean {
  if (data.length < 8) return false
  for (let i = 0; i < 8; i += 1) {
    if (data[i] !== expected[i]) return false
  }
  return true
}

export function decodeMatchState(data: Uint8Array): DecodedMatchState {
  if (!matchDiscriminator(data, ACCOUNT_DISCRIMINATORS.MatchState) || data.length < 132) {
    throw new Error('Invalid MatchState account data')
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const matchId = view.getBigUint64(8, true)
  const playerOne = addressDecoder.decode(data.subarray(16, 48))
  const playerTwo = addressDecoder.decode(data.subarray(48, 80))
  const isSolo = data[80] === 1
  const turn = (data[81] === 1 ? 1 : 0) as 0 | 1
  const statusCode = data[82]
  const status: OnchainMatchStatus =
    statusCode === 0
      ? 'Waiting'
      : statusCode === 1
        ? 'Placing'
        : statusCode === 2
          ? 'InProgress'
          : 'Finished'
  const p1ShotsBitmap = view.getUint16(83, true)
  const p2ShotsBitmap = view.getUint16(85, true)
  const p1HitsBitmap = view.getUint16(87, true)
  const p2HitsBitmap = view.getUint16(89, true)
  const p1HitsCount = data[91]!
  const p2HitsCount = data[92]!
  const p1DronesRevealed = view.getUint16(93, true)
  const p2DronesRevealed = view.getUint16(95, true)
  const turnDeadlineSlot = view.getBigUint64(97, true)

  const hasWinner = data[105] === 1
  let offset = 106
  let winner: Address | null = null
  if (hasWinner) {
    winner = addressDecoder.decode(data.subarray(106, 138))
    offset = 138
  }

  const vrfNextNonce = view.getBigUint64(offset, true)
  const vrfPendingNonce = view.getBigUint64(offset + 8, true)
  const vrfPendingSince = view.getBigInt64(offset + 16, true)
  const statsApplied = data[offset + 24] === 1
  const bump = data[offset + 25]!

  return {
    matchId,
    playerOne,
    playerTwo,
    isSolo,
    turn,
    status,
    p1ShotsBitmap,
    p2ShotsBitmap,
    p1HitsBitmap,
    p2HitsBitmap,
    p1HitsCount,
    p2HitsCount,
    p1DronesRevealed,
    p2DronesRevealed,
    turnDeadlineSlot,
    winner,
    vrfNextNonce,
    vrfPendingNonce,
    vrfPendingSince,
    statsApplied,
    bump,
  }
}

export function decodePlayerBoard(data: Uint8Array): DecodedPlayerBoard {
  if (!matchDiscriminator(data, ACCOUNT_DISCRIMINATORS.PlayerBoard) || data.length < 53) {
    throw new Error('Invalid PlayerBoard account data')
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  return {
    matchId: view.getBigUint64(8, true),
    owner: addressDecoder.decode(data.subarray(16, 48)),
    dronesBitmap: view.getUint16(48, true),
    isReady: data[50] === 1,
    revealedAtEnd: data[51] === 1,
    bump: data[52]!,
  }
}

export function decodeWallyPlayer(data: Uint8Array): DecodedWallyPlayer {
  if (!matchDiscriminator(data, ACCOUNT_DISCRIMINATORS.WallyPlayer) || data.length < 69) {
    throw new Error('Invalid WallyPlayer account data')
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  return {
    wallet: addressDecoder.decode(data.subarray(8, 40)),
    xp: Number(view.getBigUint64(40, true)),
    wins: view.getUint32(48, true),
    losses: view.getUint32(52, true),
    currentStreak: view.getUint16(56, true),
    bestStreak: view.getUint16(58, true),
    dronesDestroyed: view.getUint32(60, true),
    matchesPlayed: view.getUint32(64, true),
    bump: data[68]!,
  }
}

export async function derivePlayerProfilePda(wallet: Address): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    seeds: [SEED_PLAYER, addrBytes(wallet)],
  })
  return pda
}

export async function deriveMatchStatePda(matchId: bigint): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    seeds: [SEED_MATCH, u64LeBytes(matchId)],
  })
  return pda
}

export async function derivePlayerBoardPda(matchId: bigint, owner: Address): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    seeds: [SEED_BOARD, u64LeBytes(matchId), addrBytes(owner)],
  })
  return pda
}

export async function deriveActionAuthorityPda(): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    seeds: [SEED_ACTION_AUTHORITY],
  })
  return pda
}

export async function deriveVrfProgramIdentityPda(): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    seeds: [SEED_IDENTITY],
  })
  return pda
}

export async function deriveSessionTokenV2Pda(
  sessionSigner: Address,
  authority: Address,
  targetProgram: Address = WALLY_DRONE_DEFENSE_PROGRAM_ID,
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: SESSION_KEYS_PROGRAM_ID,
    seeds: [SEED_SESSION_V2, addrBytes(targetProgram), addrBytes(sessionSigner), addrBytes(authority)],
  })
  return pda
}

export async function deriveDelegationPdas(account: Address): Promise<{
  buffer: Address
  delegationRecord: Address
  delegationMetadata: Address
}> {
  const keyBytes = addrBytes(account)
  const [[buffer], [delegationRecord], [delegationMetadata]] = await Promise.all([
    getProgramDerivedAddress({
      programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
      seeds: [SEED_BUFFER, keyBytes],
    }),
    getProgramDerivedAddress({
      programAddress: DELEGATION_PROGRAM_ID,
      seeds: [SEED_DELEGATION, keyBytes],
    }),
    getProgramDerivedAddress({
      programAddress: DELEGATION_PROGRAM_ID,
      seeds: [SEED_DELEGATION_METADATA, keyBytes],
    }),
  ])
  return { buffer, delegationRecord, delegationMetadata }
}

export async function deriveBoardPermissionPda(board: Address): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: PERMISSION_PROGRAM_ID,
    seeds: [SEED_PERMISSION, addrBytes(board)],
  })
  return pda
}

export function buildInitPlayerInstruction(playerProfile: Address, wallet: Address): Instruction {
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: playerProfile, role: AccountRole.WRITABLE },
      { address: wallet, role: AccountRole.WRITABLE_SIGNER },
      { address: SYSTEM_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data: Uint8Array.from(IX_DISCRIMINATORS.initPlayer),
  }
}

export function buildCreateMatchInstruction(params: {
  matchId: bigint
  isSolo: boolean
  matchState: Address
  p1Board: Address
  playerOne: Address
}): Instruction {
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.matchState, role: AccountRole.WRITABLE },
      { address: params.p1Board, role: AccountRole.WRITABLE },
      { address: params.playerOne, role: AccountRole.WRITABLE_SIGNER },
      { address: SYSTEM_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      Uint8Array.from(IX_DISCRIMINATORS.createMatch),
      u64LeBytes(params.matchId),
      Uint8Array.from([params.isSolo ? 1 : 0]),
    ),
  }
}

export function buildJoinMatchInstruction(params: {
  matchId: bigint
  matchState: Address
  p2Owner: Address
  p2Board: Address
  payer: Address
}): Instruction {
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.matchState, role: AccountRole.WRITABLE },
      { address: params.p2Owner, role: AccountRole.READONLY },
      { address: params.p2Board, role: AccountRole.WRITABLE },
      { address: params.payer, role: AccountRole.WRITABLE_SIGNER },
      { address: SYSTEM_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data: concatBytes(Uint8Array.from(IX_DISCRIMINATORS.joinMatch), u64LeBytes(params.matchId)),
  }
}

export async function buildDelegateMatchInstruction(params: {
  matchId: bigint
  payer: Address
  p1Owner: Address
  p2Owner: Address
  matchState: Address
  p1Board: Address
  p2Board: Address
}): Promise<Instruction> {
  const [matchPdas, p1Pdas, p2Pdas] = await Promise.all([
    deriveDelegationPdas(params.matchState),
    deriveDelegationPdas(params.p1Board),
    deriveDelegationPdas(params.p2Board),
  ])

  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.payer, role: AccountRole.WRITABLE_SIGNER },
      { address: params.p1Owner, role: AccountRole.READONLY },
      { address: params.p2Owner, role: AccountRole.READONLY },
      { address: matchPdas.buffer, role: AccountRole.WRITABLE },
      { address: matchPdas.delegationRecord, role: AccountRole.WRITABLE },
      { address: matchPdas.delegationMetadata, role: AccountRole.WRITABLE },
      { address: params.matchState, role: AccountRole.WRITABLE },
      { address: p1Pdas.buffer, role: AccountRole.WRITABLE },
      { address: p1Pdas.delegationRecord, role: AccountRole.WRITABLE },
      { address: p1Pdas.delegationMetadata, role: AccountRole.WRITABLE },
      { address: params.p1Board, role: AccountRole.WRITABLE },
      { address: p2Pdas.buffer, role: AccountRole.WRITABLE },
      { address: p2Pdas.delegationRecord, role: AccountRole.WRITABLE },
      { address: p2Pdas.delegationMetadata, role: AccountRole.WRITABLE },
      { address: params.p2Board, role: AccountRole.WRITABLE },
      { address: TEE_VALIDATOR_ID, role: AccountRole.READONLY },
      { address: WALLY_DRONE_DEFENSE_PROGRAM_ID, role: AccountRole.READONLY },
      { address: DELEGATION_PROGRAM_ID, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data: concatBytes(Uint8Array.from(IX_DISCRIMINATORS.delegateMatch), u64LeBytes(params.matchId)),
  }
}

export function buildCreateSessionV2Instruction(params: {
  sessionToken: Address
  sessionSigner: Address
  feePayer: Address
  authority: Address
  validUntilUnix: bigint
  topUpLamports?: bigint
}): Instruction {
  const hasTopUp = params.topUpLamports !== undefined && params.topUpLamports > 0n
  const data = concatBytes(
    Uint8Array.from(IX_DISCRIMINATORS.createSessionV2),
    hasTopUp ? Uint8Array.from([1, 1]) : Uint8Array.from([0]),
    Uint8Array.from([1]),
    i64LeBytes(params.validUntilUnix),
    hasTopUp ? concatBytes(Uint8Array.from([1]), u64LeBytes(params.topUpLamports!)) : Uint8Array.from([0]),
  )

  return {
    programAddress: SESSION_KEYS_PROGRAM_ID,
    accounts: [
      { address: params.sessionToken, role: AccountRole.WRITABLE },
      { address: params.sessionSigner, role: AccountRole.WRITABLE_SIGNER },
      { address: params.feePayer, role: AccountRole.WRITABLE_SIGNER },
      { address: params.authority, role: AccountRole.READONLY_SIGNER },
      { address: WALLY_DRONE_DEFENSE_PROGRAM_ID, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data,
  }
}

export async function buildInitBoardPermissionInstruction(params: {
  matchId: bigint
  payer: Address
  matchState: Address
  board: Address
  sessionToken?: Address | null
}): Promise<Instruction> {
  const permission = await deriveBoardPermissionPda(params.board)
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.payer, role: AccountRole.WRITABLE_SIGNER },
      { address: params.matchState, role: AccountRole.READONLY },
      { address: params.board, role: AccountRole.WRITABLE },
      { address: permission, role: AccountRole.WRITABLE },
      { address: PERMISSION_PROGRAM_ID, role: AccountRole.READONLY },
      { address: EPHEMERAL_VAULT_ID, role: AccountRole.WRITABLE },
      { address: MAGIC_PROGRAM_ID, role: AccountRole.READONLY },
      { address: params.sessionToken ?? WALLY_DRONE_DEFENSE_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      Uint8Array.from(IX_DISCRIMINATORS.initBoardPermission),
      u64LeBytes(params.matchId),
    ),
  }
}

export function buildPlaceDronesInstruction(params: {
  matchId: bigint
  tiles: readonly [number, number, number]
  matchState: Address
  board: Address
  otherBoard: Address
  signer: Address
  sessionToken?: Address | null
}): Instruction {
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.matchState, role: AccountRole.WRITABLE },
      { address: params.board, role: AccountRole.WRITABLE },
      { address: params.otherBoard, role: AccountRole.READONLY },
      { address: params.signer, role: AccountRole.READONLY_SIGNER },
      { address: params.sessionToken ?? WALLY_DRONE_DEFENSE_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      Uint8Array.from(IX_DISCRIMINATORS.placeDrones),
      u64LeBytes(params.matchId),
      Uint8Array.from([params.tiles[0], params.tiles[1], params.tiles[2]]),
    ),
  }
}

export async function buildVrfPlaceBotDronesInstruction(params: {
  matchId: bigint
  clientSeed: number
  payer: Address
  matchState: Address
  botBoard: Address
  p1Board: Address
  oracleQueue?: Address
}): Promise<Instruction> {
  const programIdentity = await deriveVrfProgramIdentityPda()
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.payer, role: AccountRole.WRITABLE_SIGNER },
      { address: params.matchState, role: AccountRole.WRITABLE },
      { address: params.botBoard, role: AccountRole.WRITABLE },
      { address: params.p1Board, role: AccountRole.READONLY },
      { address: params.oracleQueue ?? DEFAULT_EPHEMERAL_VRF_QUEUE, role: AccountRole.WRITABLE },
      { address: programIdentity, role: AccountRole.READONLY },
      { address: VRF_PROGRAM_ID, role: AccountRole.READONLY },
      { address: SLOT_HASHES_SYSVAR_ID, role: AccountRole.READONLY },
      { address: SYSTEM_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      Uint8Array.from(IX_DISCRIMINATORS.vrfPlaceBotDrones),
      u64LeBytes(params.matchId),
      Uint8Array.from([params.clientSeed & 0xff]),
    ),
  }
}

export function buildFireShotInstruction(params: {
  matchId: bigint
  targetTile: number
  isTimeoutAuto: boolean
  matchState: Address
  attackerBoard: Address
  defenderBoard: Address
  signer: Address
  sessionToken?: Address | null
}): Instruction {
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.matchState, role: AccountRole.WRITABLE },
      { address: params.attackerBoard, role: AccountRole.WRITABLE },
      { address: params.defenderBoard, role: AccountRole.WRITABLE },
      { address: params.signer, role: AccountRole.READONLY_SIGNER },
      { address: params.sessionToken ?? WALLY_DRONE_DEFENSE_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      Uint8Array.from(IX_DISCRIMINATORS.fireShot),
      u64LeBytes(params.matchId),
      Uint8Array.from([params.targetTile & 0xff, params.isTimeoutAuto ? 1 : 0]),
    ),
  }
}

export function buildBotFireShotInstruction(params: {
  matchId: bigint
  clientEntropy: bigint
  matchState: Address
  p1Board: Address
  botBoard: Address
  caller: Address
  sessionToken?: Address | null
}): Instruction {
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.matchState, role: AccountRole.WRITABLE },
      { address: params.p1Board, role: AccountRole.WRITABLE },
      { address: params.botBoard, role: AccountRole.WRITABLE },
      { address: params.caller, role: AccountRole.READONLY_SIGNER },
      { address: params.sessionToken ?? WALLY_DRONE_DEFENSE_PROGRAM_ID, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      Uint8Array.from(IX_DISCRIMINATORS.botFireShot),
      u64LeBytes(params.matchId),
      u64LeBytes(params.clientEntropy),
    ),
  }
}

export async function buildFinishAndCommitInstruction(params: {
  matchId: bigint
  payer: Address
  matchState: Address
  p1Board: Address
  p2Board: Address
  p1Profile: Address
  p2Profile?: Address | null
  sessionToken?: Address | null
}): Promise<Instruction> {
  const actionAuthority = await deriveActionAuthorityPda()
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.payer, role: AccountRole.WRITABLE_SIGNER },
      { address: params.matchState, role: AccountRole.WRITABLE },
      { address: params.p1Board, role: AccountRole.WRITABLE },
      { address: params.p2Board, role: AccountRole.WRITABLE },
      { address: params.p1Profile, role: AccountRole.READONLY },
      { address: params.p2Profile ?? WALLY_DRONE_DEFENSE_PROGRAM_ID, role: AccountRole.READONLY },
      { address: actionAuthority, role: AccountRole.READONLY },
      { address: WALLY_DRONE_DEFENSE_PROGRAM_ID, role: AccountRole.READONLY },
      { address: params.sessionToken ?? WALLY_DRONE_DEFENSE_PROGRAM_ID, role: AccountRole.READONLY },
      { address: MAGIC_PROGRAM_ID, role: AccountRole.READONLY },
      { address: MAGIC_CONTEXT_ID, role: AccountRole.WRITABLE },
    ],
    data: concatBytes(Uint8Array.from(IX_DISCRIMINATORS.finishAndCommit), u64LeBytes(params.matchId)),
  }
}

export function buildUpdateStatsDirectInstruction(params: {
  matchId: bigint
  matchState: Address
  p1Profile: Address
  p2Profile?: Address | null
  authority: Address
}): Instruction {
  return {
    programAddress: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    accounts: [
      { address: params.matchState, role: AccountRole.WRITABLE },
      { address: params.p1Profile, role: AccountRole.WRITABLE },
      {
        address: params.p2Profile ?? WALLY_DRONE_DEFENSE_PROGRAM_ID,
        role: params.p2Profile ? AccountRole.WRITABLE : AccountRole.READONLY,
      },
      { address: params.authority, role: AccountRole.READONLY_SIGNER },
    ],
    data: concatBytes(Uint8Array.from(IX_DISCRIMINATORS.updateStatsDirect), u64LeBytes(params.matchId)),
  }
}
