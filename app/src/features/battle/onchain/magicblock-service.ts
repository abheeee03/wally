import {
  appendTransactionMessageInstructions,
  compileTransaction,
  createTransactionMessage,
  generateKeyPair,
  getAddressFromPublicKey,
  getBase58Decoder,
  getBase64Decoder,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  signBytes,
  signatureBytes,
  type Address,
  type Blockhash,
  type Instruction,
  type Transaction,
} from '@solana/kit'

import {
  ACCOUNT_DISCRIMINATORS,
  buildBotFireShotInstruction,
  buildCreateMatchInstruction,
  buildCreateSessionV2Instruction,
  buildDelegateMatchInstruction,
  buildFinishAndCommitInstruction,
  buildFireShotInstruction,
  buildInitBoardPermissionInstruction,
  buildInitPlayerInstruction,
  buildJoinMatchInstruction,
  buildPlaceDronesInstruction,
  buildUpdateStatsDirectInstruction,
  buildVrfPlaceBotDronesInstruction,
  decodeMatchState,
  decodePlayerBoard,
  decodeWallyPlayer,
  DEFAULT_EPHEMERAL_VRF_QUEUE,
  DELEGATION_PROGRAM_ID,
  deriveMatchStatePda,
  derivePlayerBoardPda,
  derivePlayerProfilePda,
  deriveSessionTokenV2Pda,
  SYSTEM_PROGRAM_ID,
  WALLY_DRONE_DEFENSE_PROGRAM_ID,
  type DecodedMatchState,
  type DecodedPlayerBoard,
  type DecodedWallyPlayer,
} from './program-client'

export const DEVNET_L1_RPC_URL = 'https://api.devnet.solana.com'
export const DEVNET_L1_FALLBACK_RPC_URL = 'https://rpc.magicblock.app/devnet'
export const DEVNET_ROUTER_RPC_URL = 'https://devnet-router.magicblock.app/'
export const DEVNET_TEE_RPC_URL = 'https://devnet-tee.magicblock.app'

const TEE_SESSION_FALLBACK_TTL_MS = 1000 * 60 * 60 * 24
const SESSION_KEY_DURATION_SECS = 3600n

const textEncoder = new TextEncoder()
const base58Decoder = getBase58Decoder()
const base64Decoder = getBase64Decoder()
const base64Encoder = getBase64Encoder()

export interface EphemeralSessionSigner {
  address: Address
  keyPair: CryptoKeyPair
}

export interface TeeAuthSession {
  pubkey: Address
  token: string
  expiresAt: number
}

export interface LiveDevnetMatchSession {
  matchId: bigint
  isSolo: boolean
  walletAddress: Address
  playerOne: Address
  playerTwo: Address
  playerProfilePda: Address
  matchStatePda: Address
  p1BoardPda: Address
  p2BoardPda: Address
  sessionSigner: EphemeralSessionSigner
  sessionTokenPda: Address
  teeRpcUrl: string
  setupTxSignature: string
  delegateTxSignature: string
}

export interface PendingOnlineHostRoom {
  matchId: bigint
  walletAddress: Address
  playerProfilePda: Address
  matchStatePda: Address
  p1BoardPda: Address
  sessionSigner: EphemeralSessionSigner
  sessionTokenPda: Address
  teeRpcUrl: string
  createTxSignature: string
}

export interface OpenOnlineMatch {
  matchId: bigint
  matchStatePda: Address
  playerOne: Address
}

export interface WalletTxSigners {
  signTransactions: <T extends Transaction | Transaction[]>(transaction: T) => Promise<T>
  signMessages: (message: Uint8Array) => Promise<Uint8Array>
}

interface JsonRpcResponse<T> {
  result?: T
  error?: { code?: number; message?: string; data?: unknown }
}

interface AccountInfoRpcResult {
  value: {
    data: [string, string] | string
    owner: string
    lamports: number
  } | null
}

interface ProgramAccountRpcItem {
  pubkey: string
  account: {
    data: [string, string] | string
    owner: string
    lamports: number
  }
}

interface LatestBlockhashRpcResult {
  value: {
    blockhash: string
    lastValidBlockHeight: number | string
  }
}

interface SignatureStatusesRpcResult {
  value: (
    | {
        confirmationStatus?: string | null
        err: unknown | null
      }
    | null
  )[]
}

interface DelegationStatusRpcResult {
  isDelegated?: boolean
  fqdn?: string
}

const teeAuthCache = new Map<string, TeeAuthSession>()

export async function createEphemeralSessionSigner(): Promise<EphemeralSessionSigner> {
  const keyPair = await generateKeyPair()
  const addr = await getAddressFromPublicKey(keyPair.publicKey)
  return {
    address: addr,
    keyPair,
  }
}

async function rpcCall<T>(url: string, method: string, params: unknown[] = []): Promise<T> {
  const candidates = url === DEVNET_L1_RPC_URL ? [DEVNET_L1_RPC_URL, DEVNET_L1_FALLBACK_RPC_URL] : [url]
  let lastError: Error | null = null

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const targetUrl = candidates[attempt % candidates.length]!
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now() + attempt,
        method,
        params,
      }),
    })
    if (response.status === 429 || response.status === 502 || response.status === 503) {
      lastError = new Error(`RPC HTTP ${response.status} from ${targetUrl}`)
      await sleep(450 * (attempt + 1))
      continue
    }
    if (!response.ok) {
      throw new Error(`RPC HTTP ${response.status} from ${targetUrl}`)
    }
    const json = (await response.json()) as JsonRpcResponse<T>
    if (json.error) {
      const details =
        json.error.data && typeof json.error.data === 'object' ? ` ${JSON.stringify(json.error.data)}` : ''
      throw new Error(`${json.error.message ?? 'RPC error'}${details}`)
    }
    return json.result as T
  }
  throw lastError ?? new Error(`RPC call ${method} failed`)
}

function decodeRpcAccountBytes(data: [string, string] | string): Uint8Array {
  const b64 = Array.isArray(data) ? data[0] : data
  return Uint8Array.from(base64Encoder.encode(b64))
}

async function getLatestBlockhash(rpcUrl: string): Promise<{ blockhash: Blockhash; lastValidBlockHeight: bigint }> {
  const res = await rpcCall<LatestBlockhashRpcResult>(rpcUrl, 'getLatestBlockhash', [{ commitment: 'confirmed' }])
  return {
    blockhash: res.value.blockhash as Blockhash,
    lastValidBlockHeight: BigInt(res.value.lastValidBlockHeight),
  }
}

async function sendAndConfirmWireTx(rpcUrl: string, wireBase64: string, timeoutMs = 25_000): Promise<string> {
  const signature = await rpcCall<string>(rpcUrl, 'sendTransaction', [
    wireBase64,
    { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 3 },
  ])

  const pollIntervalMs = rpcUrl === DEVNET_L1_RPC_URL ? 750 : 280
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const statuses = await rpcCall<SignatureStatusesRpcResult>(rpcUrl, 'getSignatureStatuses', [
      [signature],
      { searchTransactionHistory: false },
    ])
    const status = statuses.value[0]
    if (status) {
      if (status.err) {
        throw new Error(`Transaction ${signature} failed: ${JSON.stringify(status.err)}`)
      }
      if (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized') {
        return signature
      }
    }
    await sleep(pollIntervalMs)
  }
  throw new Error(`Timed out confirming transaction ${signature}`)
}

async function buildCompiledTx(
  feePayer: Address,
  blockhash: { blockhash: Blockhash; lastValidBlockHeight: bigint },
  instructions: readonly Instruction[],
  localSigners: readonly EphemeralSessionSigner[] = [],
): Promise<Transaction> {
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  )
  const compiled = compileTransaction(message)
  if (localSigners.length === 0) {
    return compiled
  }
  const nextSignatures = { ...compiled.signatures }
  for (const signer of localSigners) {
    nextSignatures[signer.address] = signatureBytes(await signBytes(signer.keyPair.privateKey, compiled.messageBytes))
  }
  return Object.freeze({
    ...compiled,
    signatures: Object.freeze(nextSignatures),
  })
}

async function ensureLocalSignatures(
  tx: Transaction,
  localSigners: readonly EphemeralSessionSigner[],
): Promise<Transaction> {
  if (localSigners.length === 0) return tx
  const nextSignatures = { ...tx.signatures }
  for (const signer of localSigners) {
    if (!nextSignatures[signer.address]) {
      nextSignatures[signer.address] = signatureBytes(await signBytes(signer.keyPair.privateKey, tx.messageBytes))
    }
  }
  return Object.freeze({
    ...tx,
    signatures: Object.freeze(nextSignatures),
  })
}

async function sendLocalSignedTx(
  rpcUrl: string,
  signer: EphemeralSessionSigner,
  instructions: readonly Instruction[],
  timeoutMs = 15_000,
): Promise<string> {
  const bh = await getLatestBlockhash(rpcUrl)
  const tx = await buildCompiledTx(signer.address, bh, instructions, [signer])
  const wireBase64 = getBase64EncodedWireTransaction(tx)
  return sendAndConfirmWireTx(rpcUrl, wireBase64, timeoutMs)
}

function extractDetachedSignature(signedPayload: Uint8Array): Uint8Array {
  return signedPayload.length > 64 ? signedPayload.subarray(signedPayload.length - 64) : signedPayload
}

function getBoardsForWallet(session: LiveDevnetMatchSession): { myBoard: Address; oppBoard: Address } {
  const amPlayerOne = session.walletAddress === session.playerOne
  return {
    myBoard: amPlayerOne ? session.p1BoardPda : session.p2BoardPda,
    oppBoard: amPlayerOne ? session.p2BoardPda : session.p1BoardPda,
  }
}

export async function getTeeAuthToken(
  pubkey: Address,
  signMessages: (message: Uint8Array) => Promise<Uint8Array>,
): Promise<TeeAuthSession> {
  const cached = teeAuthCache.get(pubkey)
  if (cached && Date.now() < cached.expiresAt - 60_000) {
    return cached
  }

  const challengeRes = await fetch(`${DEVNET_TEE_RPC_URL}/auth/challenge?pubkey=${encodeURIComponent(pubkey)}`)
  if (!challengeRes.ok) {
    throw new Error(`TEE auth challenge HTTP ${challengeRes.status}`)
  }
  const challengeJson = (await challengeRes.json()) as { challenge?: string; error?: string }
  if (!challengeJson.challenge) {
    throw new Error(challengeJson.error ?? 'Missing TEE auth challenge')
  }

  const signedPayload = await signMessages(textEncoder.encode(challengeJson.challenge))
  const signatureStr = base58Decoder.decode(extractDetachedSignature(signedPayload))

  const loginRes = await fetch(`${DEVNET_TEE_RPC_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pubkey,
      challenge: challengeJson.challenge,
      signature: signatureStr,
    }),
  })
  const loginJson = (await loginRes.json()) as { token?: string; expiresAt?: number; error?: string }
  if (!loginRes.ok || !loginJson.token) {
    throw new Error(loginJson.error ?? `TEE auth login failed (${loginRes.status})`)
  }

  const session: TeeAuthSession = {
    pubkey,
    token: loginJson.token,
    expiresAt: loginJson.expiresAt ?? Date.now() + TEE_SESSION_FALLBACK_TTL_MS,
  }
  teeAuthCache.set(pubkey, session)
  return session
}

export async function fetchDevnetBalanceSol(walletAddress: Address): Promise<number> {
  const res = await rpcCall<{ value: number }>(DEVNET_L1_RPC_URL, 'getBalance', [
    walletAddress,
    { commitment: 'confirmed' },
  ])
  return (res?.value ?? 0) / 1_000_000_000
}

export async function requestDevnetAirdropSol(walletAddress: Address, sol = 1): Promise<string> {
  const lamports = Math.round(sol * 1_000_000_000)
  const signature = await rpcCall<string>(DEVNET_L1_RPC_URL, 'requestAirdrop', [walletAddress, lamports])
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    const statuses = await rpcCall<SignatureStatusesRpcResult>(DEVNET_L1_RPC_URL, 'getSignatureStatuses', [
      [signature],
      { searchTransactionHistory: false },
    ])
    const status = statuses.value[0]
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
      return signature
    }
    await sleep(750)
  }
  return signature
}

export async function fetchOnchainWallyPlayer(walletAddress: Address): Promise<DecodedWallyPlayer | null> {
  const pda = await derivePlayerProfilePda(walletAddress)
  const info = await rpcCall<AccountInfoRpcResult>(DEVNET_L1_RPC_URL, 'getAccountInfo', [
    pda,
    { encoding: 'base64', commitment: 'confirmed' },
  ])
  if (!info.value) return null
  return decodeWallyPlayer(decodeRpcAccountBytes(info.value.data))
}

export async function fetchMatchState(rpcUrl: string, matchStatePda: Address): Promise<DecodedMatchState | null> {
  const info = await rpcCall<AccountInfoRpcResult>(rpcUrl, 'getAccountInfo', [
    matchStatePda,
    { encoding: 'base64', commitment: 'confirmed' },
  ])
  if (!info.value) return null
  return decodeMatchState(decodeRpcAccountBytes(info.value.data))
}

export async function pollMatchStateOnTee(session: LiveDevnetMatchSession): Promise<DecodedMatchState | null> {
  return fetchMatchState(session.teeRpcUrl, session.matchStatePda)
}

export async function fetchPlayerBoard(rpcUrl: string, boardPda: Address): Promise<DecodedPlayerBoard | null> {
  const info = await rpcCall<AccountInfoRpcResult>(rpcUrl, 'getAccountInfo', [
    boardPda,
    { encoding: 'base64', commitment: 'confirmed' },
  ])
  if (!info.value) return null
  return decodePlayerBoard(decodeRpcAccountBytes(info.value.data))
}

/**
 * Fetches currently open 1v1 Waiting rooms from Solana Devnet L1 via getProgramAccounts.
 */
export async function fetchOpenOnlineMatches(excludeWallet?: Address): Promise<OpenOnlineMatch[]> {
  const discBase58 = base58Decoder.decode(ACCOUNT_DISCRIMINATORS.MatchState)
  const zeroByteBase58 = base58Decoder.decode(Uint8Array.from([0]))

  const accounts = await rpcCall<ProgramAccountRpcItem[]>(DEVNET_L1_RPC_URL, 'getProgramAccounts', [
    WALLY_DRONE_DEFENSE_PROGRAM_ID,
    {
      commitment: 'confirmed',
      encoding: 'base64',
      filters: [
        { memcmp: { offset: 0, bytes: discBase58 } },
        { memcmp: { offset: 80, bytes: zeroByteBase58 } }, // is_solo === false
        { memcmp: { offset: 82, bytes: zeroByteBase58 } }, // status === Waiting
      ],
    },
  ])

  const open: OpenOnlineMatch[] = []
  for (const item of accounts) {
    try {
      const decoded = decodeMatchState(decodeRpcAccountBytes(item.account.data))
      if (decoded.isSolo || decoded.status !== 'Waiting') continue
      if (decoded.playerTwo !== SYSTEM_PROGRAM_ID) continue
      if (excludeWallet && decoded.playerOne === excludeWallet) continue
      open.push({
        matchId: decoded.matchId,
        matchStatePda: item.pubkey as Address,
        playerOne: decoded.playerOne,
      })
    } catch {
      // Skip malformed accounts
    }
  }

  open.sort((a, b) => (a.matchId > b.matchId ? -1 : a.matchId < b.matchId ? 1 : 0))
  return open.slice(0, 12)
}

async function waitForRouterDelegation(matchStatePda: Address, timeoutMs = 12_000): Promise<string> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const status = await rpcCall<DelegationStatusRpcResult>(DEVNET_ROUTER_RPC_URL, 'getDelegationStatus', [
        matchStatePda,
      ])
      if (status?.isDelegated) {
        return status.fqdn ?? DEVNET_TEE_RPC_URL
      }
    } catch {
      // Keep polling until router indexes delegation
    }
    await sleep(350)
  }
  return DEVNET_TEE_RPC_URL
}

/**
 * Full Devnet + MagicBlock L1 setup for Practice (Solo vs Wally AI) in one MWA approval batch:
 * 1. Authenticate wallet with MagicBlock TEE
 * 2. Tx 1: init_player (if new) + create_match + join_match + create_session_v2
 * 3. Tx 2: delegate_match (pins TEE validator MTEW...)
 */
export async function startLiveDevnetMatch(params: {
  walletAddress: Address
  walletSigners: WalletTxSigners
  onProgress?: (label: string) => void
}): Promise<LiveDevnetMatchSession> {
  const { walletAddress, walletSigners, onProgress } = params

  onProgress?.('Authenticating with MagicBlock TEE…')
  const teeAuth = await getTeeAuthToken(walletAddress, walletSigners.signMessages)
  const teeRpcUrl = `${DEVNET_TEE_RPC_URL}?token=${encodeURIComponent(teeAuth.token)}`

  const sessionSigner = await createEphemeralSessionSigner()
  const matchId = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000))

  const [playerProfilePda, matchStatePda, p1BoardPda, botBoardPda, sessionTokenPda, existingProfile] =
    await Promise.all([
      derivePlayerProfilePda(walletAddress),
      deriveMatchStatePda(matchId),
      derivePlayerBoardPda(matchId, walletAddress),
      derivePlayerBoardPda(matchId, WALLY_DRONE_DEFENSE_PROGRAM_ID),
      deriveSessionTokenV2Pda(sessionSigner.address, walletAddress),
      fetchOnchainWallyPlayer(walletAddress),
    ])

  const validUntilUnix = BigInt(Math.floor(Date.now() / 1000)) + SESSION_KEY_DURATION_SECS

  const setupInstructions: Instruction[] = []
  if (!existingProfile) {
    setupInstructions.push(buildInitPlayerInstruction(playerProfilePda, walletAddress))
  }
  setupInstructions.push(
    buildCreateMatchInstruction({
      matchId,
      isSolo: true,
      matchState: matchStatePda,
      p1Board: p1BoardPda,
      playerOne: walletAddress,
    }),
    buildJoinMatchInstruction({
      matchId,
      matchState: matchStatePda,
      p2Owner: WALLY_DRONE_DEFENSE_PROGRAM_ID,
      p2Board: botBoardPda,
      payer: walletAddress,
    }),
    buildCreateSessionV2Instruction({
      sessionToken: sessionTokenPda,
      sessionSigner: sessionSigner.address,
      feePayer: walletAddress,
      authority: walletAddress,
      validUntilUnix,
    }),
  )

  const delegateInstruction = await buildDelegateMatchInstruction({
    matchId,
    payer: walletAddress,
    p1Owner: walletAddress,
    p2Owner: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    matchState: matchStatePda,
    p1Board: p1BoardPda,
    p2Board: botBoardPda,
  })

  onProgress?.('Approve match & session on Devnet…')
  const l1Blockhash = await getLatestBlockhash(DEVNET_L1_RPC_URL)
  const tx1 = await buildCompiledTx(walletAddress, l1Blockhash, setupInstructions, [sessionSigner])
  const tx2 = await buildCompiledTx(walletAddress, l1Blockhash, [delegateInstruction])

  const [signedTx1Raw, signedTx2] = await walletSigners.signTransactions([tx1, tx2])
  const signedTx1 = await ensureLocalSignatures(signedTx1Raw!, [sessionSigner])

  onProgress?.('Creating match & session on Devnet…')
  const setupTxSignature = await sendAndConfirmWireTx(DEVNET_L1_RPC_URL, getBase64EncodedWireTransaction(signedTx1))

  onProgress?.('Delegating match to Private ER…')
  const delegateTxSignature = await sendAndConfirmWireTx(DEVNET_L1_RPC_URL, getBase64EncodedWireTransaction(signedTx2!))

  await waitForRouterDelegation(matchStatePda)

  return {
    matchId,
    isSolo: true,
    walletAddress,
    playerOne: walletAddress,
    playerTwo: WALLY_DRONE_DEFENSE_PROGRAM_ID,
    playerProfilePda,
    matchStatePda,
    p1BoardPda,
    p2BoardPda: botBoardPda,
    sessionSigner,
    sessionTokenPda,
    teeRpcUrl,
    setupTxSignature,
    delegateTxSignature,
  }
}

/**
 * Host an Online 1v1 Multiplayer room on Solana Devnet L1:
 * Authenticates TEE, initializes WallyPlayer if needed, creates open 1v1 MatchState (8-digit room ID),
 * and authorizes SessionTokenV2 in one MWA approval.
 */
export async function hostOnlineMatch(params: {
  walletAddress: Address
  walletSigners: WalletTxSigners
  onProgress?: (label: string) => void
}): Promise<PendingOnlineHostRoom> {
  const { walletAddress, walletSigners, onProgress } = params

  onProgress?.('Authenticating with MagicBlock TEE…')
  const teeAuth = await getTeeAuthToken(walletAddress, walletSigners.signMessages)
  const teeRpcUrl = `${DEVNET_TEE_RPC_URL}?token=${encodeURIComponent(teeAuth.token)}`

  const sessionSigner = await createEphemeralSessionSigner()
  const matchId = BigInt(10_000_000 + Math.floor(Math.random() * 89_999_999))

  const [playerProfilePda, matchStatePda, p1BoardPda, sessionTokenPda, existingProfile] = await Promise.all([
    derivePlayerProfilePda(walletAddress),
    deriveMatchStatePda(matchId),
    derivePlayerBoardPda(matchId, walletAddress),
    deriveSessionTokenV2Pda(sessionSigner.address, walletAddress),
    fetchOnchainWallyPlayer(walletAddress),
  ])

  const validUntilUnix = BigInt(Math.floor(Date.now() / 1000)) + SESSION_KEY_DURATION_SECS
  const instructions: Instruction[] = []
  if (!existingProfile) {
    instructions.push(buildInitPlayerInstruction(playerProfilePda, walletAddress))
  }
  instructions.push(
    buildCreateMatchInstruction({
      matchId,
      isSolo: false,
      matchState: matchStatePda,
      p1Board: p1BoardPda,
      playerOne: walletAddress,
    }),
    buildCreateSessionV2Instruction({
      sessionToken: sessionTokenPda,
      sessionSigner: sessionSigner.address,
      feePayer: walletAddress,
      authority: walletAddress,
      validUntilUnix,
    }),
  )

  onProgress?.('Approve Online Room on Devnet…')
  const l1Blockhash = await getLatestBlockhash(DEVNET_L1_RPC_URL)
  const tx = await buildCompiledTx(walletAddress, l1Blockhash, instructions, [sessionSigner])
  const signedRaw = await walletSigners.signTransactions(tx)
  const signed = await ensureLocalSignatures(signedRaw, [sessionSigner])

  onProgress?.('Publishing room on Solana Devnet…')
  const createTxSignature = await sendAndConfirmWireTx(DEVNET_L1_RPC_URL, getBase64EncodedWireTransaction(signed))

  return {
    matchId,
    walletAddress,
    playerProfilePda,
    matchStatePda,
    p1BoardPda,
    sessionSigner,
    sessionTokenPda,
    teeRpcUrl,
    createTxSignature,
  }
}

/**
 * Host polls Devnet L1 until a challenger joins and delegates the room to MagicBlock Private ER.
 */
export async function waitForOnlineChallenger(params: {
  room: PendingOnlineHostRoom
  isCancelled: () => boolean
  onProgress?: (label: string) => void
}): Promise<LiveDevnetMatchSession> {
  const { room, isCancelled, onProgress } = params
  let playerTwo: Address | null = null

  while (!isCancelled()) {
    try {
      const info = await rpcCall<AccountInfoRpcResult>(DEVNET_L1_RPC_URL, 'getAccountInfo', [
        room.matchStatePda,
        { encoding: 'base64', commitment: 'confirmed' },
      ])

      if (info.value) {
        try {
          const decoded = decodeMatchState(decodeRpcAccountBytes(info.value.data))
          if (decoded.playerTwo !== SYSTEM_PROGRAM_ID) {
            playerTwo = decoded.playerTwo
          }
        } catch {
          // Ignore transient decode error while delegation clears L1 data
        }

        if (info.value.owner === DELEGATION_PROGRAM_ID) {
          onProgress?.('Challenger locked! Syncing Private ER…')
          await waitForRouterDelegation(room.matchStatePda)
          const teeState = await fetchMatchState(room.teeRpcUrl, room.matchStatePda)
          const resolvedP2 = playerTwo ?? teeState?.playerTwo
          if (resolvedP2 && resolvedP2 !== SYSTEM_PROGRAM_ID) {
            const p2BoardPda = await derivePlayerBoardPda(room.matchId, resolvedP2)
            return {
              matchId: room.matchId,
              isSolo: false,
              walletAddress: room.walletAddress,
              playerOne: room.walletAddress,
              playerTwo: resolvedP2,
              playerProfilePda: room.playerProfilePda,
              matchStatePda: room.matchStatePda,
              p1BoardPda: room.p1BoardPda,
              p2BoardPda,
              sessionSigner: room.sessionSigner,
              sessionTokenPda: room.sessionTokenPda,
              teeRpcUrl: room.teeRpcUrl,
              setupTxSignature: room.createTxSignature,
              delegateTxSignature: room.createTxSignature,
            }
          }
        } else if (playerTwo) {
          onProgress?.('Challenger joined! Waiting for ER delegation…')
        }
      }
    } catch {
      // Tolerate transient Devnet RPC limits while waiting for challenger
    }

    await sleep(1600)
  }

  throw new Error('Room cancelled')
}

/**
 * Challenger (Player 2) joins an open 1v1 room by Match ID and delegates both boards + MatchState to TEE ER.
 */
export async function joinOnlineMatch(params: {
  matchId: bigint
  walletAddress: Address
  walletSigners: WalletTxSigners
  onProgress?: (label: string) => void
}): Promise<LiveDevnetMatchSession> {
  const { matchId, walletAddress, walletSigners, onProgress } = params

  onProgress?.('Checking Devnet room…')
  const matchStatePda = await deriveMatchStatePda(matchId)
  const roomState = await fetchMatchState(DEVNET_L1_RPC_URL, matchStatePda)
  if (!roomState) {
    throw new Error(`Room #${matchId.toString()} not found on Devnet`)
  }
  if (roomState.isSolo || roomState.status !== 'Waiting') {
    throw new Error(`Room #${matchId.toString()} is no longer open`)
  }
  if (roomState.playerOne === walletAddress) {
    throw new Error('You cannot join your own room')
  }

  onProgress?.('Authenticating with MagicBlock TEE…')
  const teeAuth = await getTeeAuthToken(walletAddress, walletSigners.signMessages)
  const teeRpcUrl = `${DEVNET_TEE_RPC_URL}?token=${encodeURIComponent(teeAuth.token)}`

  const sessionSigner = await createEphemeralSessionSigner()
  const [playerProfilePda, p1BoardPda, p2BoardPda, sessionTokenPda, existingProfile] = await Promise.all([
    derivePlayerProfilePda(walletAddress),
    derivePlayerBoardPda(matchId, roomState.playerOne),
    derivePlayerBoardPda(matchId, walletAddress),
    deriveSessionTokenV2Pda(sessionSigner.address, walletAddress),
    fetchOnchainWallyPlayer(walletAddress),
  ])

  const validUntilUnix = BigInt(Math.floor(Date.now() / 1000)) + SESSION_KEY_DURATION_SECS

  const joinInstructions: Instruction[] = []
  if (!existingProfile) {
    joinInstructions.push(buildInitPlayerInstruction(playerProfilePda, walletAddress))
  }
  joinInstructions.push(
    buildJoinMatchInstruction({
      matchId,
      matchState: matchStatePda,
      p2Owner: walletAddress,
      p2Board: p2BoardPda,
      payer: walletAddress,
    }),
    buildCreateSessionV2Instruction({
      sessionToken: sessionTokenPda,
      sessionSigner: sessionSigner.address,
      feePayer: walletAddress,
      authority: walletAddress,
      validUntilUnix,
    }),
  )

  const delegateIx = await buildDelegateMatchInstruction({
    matchId,
    payer: walletAddress,
    p1Owner: roomState.playerOne,
    p2Owner: walletAddress,
    matchState: matchStatePda,
    p1Board: p1BoardPda,
    p2Board: p2BoardPda,
  })

  onProgress?.('Approve Join & ER Delegation…')
  const l1Blockhash = await getLatestBlockhash(DEVNET_L1_RPC_URL)
  const tx1 = await buildCompiledTx(walletAddress, l1Blockhash, joinInstructions, [sessionSigner])
  const tx2 = await buildCompiledTx(walletAddress, l1Blockhash, [delegateIx])

  const [signedTx1Raw, signedTx2] = await walletSigners.signTransactions([tx1, tx2])
  const signedTx1 = await ensureLocalSignatures(signedTx1Raw!, [sessionSigner])

  onProgress?.('Joining room on Devnet…')
  const setupTxSignature = await sendAndConfirmWireTx(DEVNET_L1_RPC_URL, getBase64EncodedWireTransaction(signedTx1))

  onProgress?.('Delegating match to Private ER…')
  const delegateTxSignature = await sendAndConfirmWireTx(DEVNET_L1_RPC_URL, getBase64EncodedWireTransaction(signedTx2!))

  await waitForRouterDelegation(matchStatePda)

  return {
    matchId,
    isSolo: false,
    walletAddress,
    playerOne: roomState.playerOne,
    playerTwo: walletAddress,
    playerProfilePda,
    matchStatePda,
    p1BoardPda,
    p2BoardPda,
    sessionSigner,
    sessionTokenPda,
    teeRpcUrl,
    setupTxSignature,
    delegateTxSignature,
  }
}

/**
 * Inside MagicBlock Private ER (TEE) for Practice (Solo):
 * Locks private permissions on both boards, places user drones, and requests MagicBlock VRF for Wally Bot.
 */
export async function deployDronesAndVrfOnTee(params: {
  session: LiveDevnetMatchSession
  tiles: readonly [number, number, number]
  onProgress?: (label: string) => void
}): Promise<DecodedMatchState> {
  const { session, tiles, onProgress } = params

  onProgress?.('Locking private boards on TEE…')
  const [permP1Ix, permBotIx] = await Promise.all([
    buildInitBoardPermissionInstruction({
      matchId: session.matchId,
      payer: session.sessionSigner.address,
      matchState: session.matchStatePda,
      board: session.p1BoardPda,
      sessionToken: session.sessionTokenPda,
    }),
    buildInitBoardPermissionInstruction({
      matchId: session.matchId,
      payer: session.sessionSigner.address,
      matchState: session.matchStatePda,
      board: session.p2BoardPda,
      sessionToken: session.sessionTokenPda,
    }),
  ])

  const placeIx = buildPlaceDronesInstruction({
    matchId: session.matchId,
    tiles,
    matchState: session.matchStatePda,
    board: session.p1BoardPda,
    otherBoard: session.p2BoardPda,
    signer: session.sessionSigner.address,
    sessionToken: session.sessionTokenPda,
  })

  await sendLocalSignedTx(session.teeRpcUrl, session.sessionSigner, [permP1Ix, permBotIx, placeIx])

  onProgress?.('Requesting MagicBlock VRF for Wally…')
  const clientSeed = Math.floor(Math.random() * 256)
  const vrfIx = await buildVrfPlaceBotDronesInstruction({
    matchId: session.matchId,
    clientSeed,
    payer: session.sessionSigner.address,
    matchState: session.matchStatePda,
    botBoard: session.p2BoardPda,
    p1Board: session.p1BoardPda,
    oracleQueue: DEFAULT_EPHEMERAL_VRF_QUEUE,
  })

  await sendLocalSignedTx(session.teeRpcUrl, session.sessionSigner, [vrfIx])

  onProgress?.('Waiting for VRF callback on ER…')
  const deadline = Date.now() + 18_000
  while (Date.now() < deadline) {
    const state = await fetchMatchState(session.teeRpcUrl, session.matchStatePda)
    if (state && state.status === 'InProgress') {
      return state
    }
    await sleep(400)
  }
  throw new Error('Timed out waiting for MagicBlock VRF callback on Private ER')
}

/**
 * Inside MagicBlock Private ER (TEE) for Online 1v1 Multiplayer:
 * Initializes ER-local EphemeralPermission on caller's board & locks 3 drone tiles secretly.
 */
export async function deployDronesOnlineOnTee(params: {
  session: LiveDevnetMatchSession
  tiles: readonly [number, number, number]
  onProgress?: (label: string) => void
}): Promise<DecodedMatchState> {
  const { session, tiles, onProgress } = params
  const { myBoard, oppBoard } = getBoardsForWallet(session)

  onProgress?.('Locking your drones on Private ER…')
  const permIx = await buildInitBoardPermissionInstruction({
    matchId: session.matchId,
    payer: session.sessionSigner.address,
    matchState: session.matchStatePda,
    board: myBoard,
    sessionToken: session.sessionTokenPda,
  })

  const placeIx = buildPlaceDronesInstruction({
    matchId: session.matchId,
    tiles,
    matchState: session.matchStatePda,
    board: myBoard,
    otherBoard: oppBoard,
    signer: session.sessionSigner.address,
    sessionToken: session.sessionTokenPda,
  })

  await sendLocalSignedTx(session.teeRpcUrl, session.sessionSigner, [permIx, placeIx])
  const state = await fetchMatchState(session.teeRpcUrl, session.matchStatePda)
  if (!state) {
    throw new Error('Failed to fetch MatchState from TEE after placing drones')
  }
  return state
}

export async function fireShotOnTee(params: {
  session: LiveDevnetMatchSession
  targetTile: number
  isTimeoutAuto?: boolean
  attackerOverride?: 'self' | 'opponent'
}): Promise<DecodedMatchState> {
  const { session, targetTile, isTimeoutAuto = false, attackerOverride = 'self' } = params
  const { myBoard, oppBoard } = getBoardsForWallet(session)
  const attackerBoard = attackerOverride === 'self' ? myBoard : oppBoard
  const defenderBoard = attackerOverride === 'self' ? oppBoard : myBoard

  const ix = buildFireShotInstruction({
    matchId: session.matchId,
    targetTile,
    isTimeoutAuto,
    matchState: session.matchStatePda,
    attackerBoard,
    defenderBoard,
    signer: session.sessionSigner.address,
    sessionToken: session.sessionTokenPda,
  })

  await sendLocalSignedTx(session.teeRpcUrl, session.sessionSigner, [ix])
  const state = await fetchMatchState(session.teeRpcUrl, session.matchStatePda)
  if (!state) {
    throw new Error('Failed to fetch MatchState from TEE after fireShot')
  }
  return state
}

export async function botFireShotOnTee(session: LiveDevnetMatchSession): Promise<DecodedMatchState> {
  const entropy = BigInt(Date.now()) ^ BigInt(Math.floor(Math.random() * 0xfffffff))
  const ix = buildBotFireShotInstruction({
    matchId: session.matchId,
    clientEntropy: entropy,
    matchState: session.matchStatePda,
    p1Board: session.p1BoardPda,
    botBoard: session.p2BoardPda,
    caller: session.sessionSigner.address,
    sessionToken: session.sessionTokenPda,
  })

  await sendLocalSignedTx(session.teeRpcUrl, session.sessionSigner, [ix])
  const state = await fetchMatchState(session.teeRpcUrl, session.matchStatePda)
  if (!state) {
    throw new Error('Failed to fetch MatchState from TEE after botFireShot')
  }
  return state
}

/**
 * Commit & undelegate MatchState + PlayerBoards from TEE to Solana Devnet L1,
 * then verify `WallyPlayer` stats landed (running updateStatsDirect fallback if needed).
 * In 1v1, handles either peer committing first cleanly.
 */
export async function settleMatchOnChain(params: {
  session: LiveDevnetMatchSession
  signTransactions: WalletTxSigners['signTransactions']
  onProgress?: (label: string) => void
}): Promise<{ commitSignature: string; playerStats: DecodedWallyPlayer | null }> {
  const { session, signTransactions, onProgress } = params

  const [p1ProfilePda, p2ProfilePda] = await Promise.all([
    derivePlayerProfilePda(session.playerOne),
    session.isSolo ? Promise.resolve(null) : derivePlayerProfilePda(session.playerTwo),
  ])

  let commitSignature = session.setupTxSignature
  onProgress?.('Committing match state to Solana Devnet…')
  try {
    const finishIx = await buildFinishAndCommitInstruction({
      matchId: session.matchId,
      payer: session.sessionSigner.address,
      matchState: session.matchStatePda,
      p1Board: session.p1BoardPda,
      p2Board: session.p2BoardPda,
      p1Profile: p1ProfilePda,
      p2Profile: p2ProfilePda,
      sessionToken: session.sessionTokenPda,
    })
    commitSignature = await sendLocalSignedTx(session.teeRpcUrl, session.sessionSigner, [finishIx])
  } catch (err) {
    // In 1v1, opponent may have already committed and undelegated MatchState to L1.
    if (session.isSolo) throw err
  }

  onProgress?.('Finalizing undelegation on L1…')
  let undelegatedState: DecodedMatchState | null = null
  const deadline = Date.now() + 14_000
  while (Date.now() < deadline) {
    const info = await rpcCall<AccountInfoRpcResult>(DEVNET_L1_RPC_URL, 'getAccountInfo', [
      session.matchStatePda,
      { encoding: 'base64', commitment: 'confirmed' },
    ])
    if (info.value && info.value.owner === WALLY_DRONE_DEFENSE_PROGRAM_ID) {
      undelegatedState = decodeMatchState(decodeRpcAccountBytes(info.value.data))
      if (undelegatedState.statsApplied) break
    }
    await sleep(450)
  }

  if (undelegatedState && !undelegatedState.statsApplied) {
    onProgress?.('Applying XP & streak to Devnet profile…')
    const l1Blockhash = await getLatestBlockhash(DEVNET_L1_RPC_URL)
    const directIx = buildUpdateStatsDirectInstruction({
      matchId: session.matchId,
      matchState: session.matchStatePda,
      p1Profile: p1ProfilePda,
      p2Profile: p2ProfilePda,
      authority: session.walletAddress,
    })
    const tx = await buildCompiledTx(session.walletAddress, l1Blockhash, [directIx])
    const signed = await signTransactions(tx)
    commitSignature = await sendAndConfirmWireTx(DEVNET_L1_RPC_URL, getBase64EncodedWireTransaction(signed))
  }

  const playerStats = await fetchOnchainWallyPlayer(session.walletAddress).catch(() => null)
  return { commitSignature, playerStats }
}

export function encodeSignedBase64(bytes: Uint8Array): string {
  return base64Decoder.decode(bytes)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
