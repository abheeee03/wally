import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token'
import { address as toSolanaAddress, createSolanaRpc, getBase58Encoder } from '@solana/kit'
import { verifySignIn } from '@solana/wallet-standard-util'

import { HttpError } from './http.js'
import { parseSolanaAddress } from './solana.js'
import type { Env, SiwsNoncePayload, SiwsVerifyResponse } from '../types.js'

const DEFAULT_MAINNET_RPC_URL = 'https://api.mainnet-beta.solana.com'
const SIWS_DOMAIN = 'wally'
const SIWS_URI = 'wally://wally'
const SIWS_STATEMENT = 'Sign in with your wallet to verify Seeker device ownership and unlock Arc.'
const NONCE_TTL_MS = 300_000
const MAX_NONCE_ENTRIES = 5000
const CHALLENGE_HEX_LENGTH = 60
const MAX_CLOCK_SKEW_MS = 60_000
const EPHEMERAL_SIWS_SECRET = randomBytes(32).toString('hex')

interface StoredChallenge {
  payload: SiwsNoncePayload
  expiresAt: number
}

const nonceStore = new Map<string, StoredChallenge>()
const consumedNonces = new Set<string>()

export function clearSiwsChallenges(): void {
  nonceStore.clear()
  consumedNonces.clear()
}

function getSiwsSecret(env?: Env): string {
  return (
    env?.SIWS_SECRET?.trim() ||
    env?.SOLANA_MAINNET_RPC_URL?.trim() ||
    env?.COINGECKO_API_KEY?.trim() ||
    EPHEMERAL_SIWS_SECRET
  )
}

function buildSiwsPayload(issuedAtMs: number, nonce: string): SiwsNoncePayload {
  const issuedAt = new Date(issuedAtMs)
  const expiresAt = issuedAtMs + NONCE_TTL_MS
  return {
    chainId: 'solana:mainnet',
    domain: SIWS_DOMAIN,
    expirationTime: new Date(expiresAt).toISOString(),
    issuedAt: issuedAt.toISOString(),
    nonce,
    statement: SIWS_STATEMENT,
    uri: SIWS_URI,
    version: '1',
  }
}

function computeChallengeMac(issuedHex: string, saltHex: string, env?: Env): string {
  return createHmac('sha256', getSiwsSecret(env))
    .update(`${issuedHex}:${saltHex}:${SIWS_DOMAIN}:${SIWS_URI}:solana:mainnet:${SIWS_STATEMENT}:1`)
    .digest('hex')
    .slice(0, 32)
}

function markNonceConsumed(nonce: string): void {
  if (consumedNonces.size >= MAX_NONCE_ENTRIES) {
    const oldest = consumedNonces.values().next().value
    if (oldest !== undefined) {
      consumedNonces.delete(oldest)
    }
  }
  consumedNonces.add(nonce)
}

function pruneExpiredNonces(now: number): void {
  for (const [key, entry] of nonceStore.entries()) {
    if (entry.expiresAt <= now) {
      nonceStore.delete(key)
    }
  }
}

export function issueSiwsChallenge(now = Date.now(), env?: Env): SiwsNoncePayload {
  if (nonceStore.size >= MAX_NONCE_ENTRIES) {
    pruneExpiredNonces(now)
    while (nonceStore.size >= MAX_NONCE_ENTRIES) {
      const oldestKey = nonceStore.keys().next().value
      if (oldestKey === undefined) break
      nonceStore.delete(oldestKey)
    }
  }

  const issuedAtMs = Math.max(0, Math.trunc(now))
  const expiresAt = issuedAtMs + NONCE_TTL_MS
  const issuedHex = issuedAtMs.toString(16).padStart(12, '0')
  const saltHex = randomBytes(8).toString('hex')
  const macHex = computeChallengeMac(issuedHex, saltHex, env)
  const nonce = `${issuedHex}${saltHex}${macHex}`

  const payload = buildSiwsPayload(issuedAtMs, nonce)
  nonceStore.set(nonce, { payload, expiresAt })
  return payload
}

export function consumeSiwsChallenge(nonce: string, now = Date.now(), env?: Env): SiwsNoncePayload | null {
  if (consumedNonces.has(nonce)) {
    return null
  }

  const stored = nonceStore.get(nonce)
  if (stored) {
    // Delete immediately so concurrent requests cannot consume the same nonce twice.
    nonceStore.delete(nonce)
    markNonceConsumed(nonce)

    if (now > stored.expiresAt) {
      return null
    }
    return stored.payload
  }

  // Stateless fallback for Vercel serverless functions where /siws/nonce and /siws/verify
  // run in separate function instances or across cold starts.
  if (!/^[a-f0-9]{60}$/.test(nonce) || nonce.length !== CHALLENGE_HEX_LENGTH) {
    return null
  }

  const issuedHex = nonce.slice(0, 12)
  const saltHex = nonce.slice(12, 28)
  const macHex = nonce.slice(28, 60)
  const expectedMacHex = computeChallengeMac(issuedHex, saltHex, env)

  const macBytes = Buffer.from(macHex, 'hex')
  const expectedBytes = Buffer.from(expectedMacHex, 'hex')
  if (macBytes.length !== expectedBytes.length || !timingSafeEqual(macBytes, expectedBytes)) {
    return null
  }

  const issuedAtMs = Number.parseInt(issuedHex, 16)
  if (!Number.isFinite(issuedAtMs) || issuedAtMs <= 0 || issuedAtMs > now + MAX_CLOCK_SKEW_MS) {
    return null
  }

  if (now > issuedAtMs + NONCE_TTL_MS) {
    return null
  }

  markNonceConsumed(nonce)
  return buildSiwsPayload(issuedAtMs, nonce)
}

function isByteArray(value: unknown, exactLength?: number): value is number[] {
  if (!Array.isArray(value)) return false
  if (exactLength !== undefined && value.length !== exactLength) return false
  for (const byte of value) {
    if (typeof byte !== 'number' || !Number.isInteger(byte) || byte < 0 || byte > 255) {
      return false
    }
  }
  return true
}

export interface ValidatedSiwsSubmission {
  address: string
  nonce: string
  signature: number[]
  signedMessage: number[]
}

export function validateSiwsSubmission(body: unknown): ValidatedSiwsSubmission {
  if (!body || typeof body !== 'object') {
    throw new HttpError(400, 'Request body must be a JSON object.')
  }

  const record = body as Record<string, unknown>
  const parsedAddress = parseSolanaAddress(typeof record.address === 'string' ? record.address : null)
  if (!parsedAddress) {
    throw new HttpError(400, 'Invalid Solana wallet address.')
  }

  const nonce = typeof record.nonce === 'string' ? record.nonce.trim() : ''
  if (!nonce || nonce.length < 8) {
    throw new HttpError(400, 'Missing or malformed SIWS nonce.')
  }

  if (!isByteArray(record.signature, 64)) {
    throw new HttpError(400, 'Malformed signature: expected a 64-byte array.')
  }

  if (!isByteArray(record.signedMessage) || record.signedMessage.length === 0) {
    throw new HttpError(400, 'Malformed signedMessage: expected a non-empty byte array.')
  }

  return {
    address: parsedAddress,
    nonce,
    signature: record.signature,
    signedMessage: record.signedMessage,
  }
}

export function verifySiwsSignature(issued: SiwsNoncePayload, submission: ValidatedSiwsSubmission): boolean {
  try {
    // Derive the verifying public key strictly from the validated address — never from client input.
    const publicKey = getBase58Encoder().encode(submission.address)
    if (publicKey.length !== 32) {
      return false
    }

    return verifySignIn(
      { ...issued, address: submission.address },
      {
        account: {
          address: submission.address,
          chains: [],
          features: [],
          publicKey,
        },
        signature: new Uint8Array(submission.signature),
        signedMessage: new Uint8Array(submission.signedMessage),
      },
    )
  } catch {
    return false
  }
}

export async function getWalletSGTMints(walletAddress: string, env: Env): Promise<string[]> {
  const rpcUrl = env.SOLANA_MAINNET_RPC_URL?.trim() || DEFAULT_MAINNET_RPC_URL
  const rpc = createSolanaRpc(rpcUrl)
  const tokens = await getSeekerGenesisTokens(rpc, toSolanaAddress(walletAddress))
  return tokens.map((token) => String(token.mint))
}

function isDevAllowlistedSeeker(walletAddress: string, env: Env): boolean {
  const raw = env.SEEKER_DEV_ALLOWLIST?.trim()
  if (!raw) return false
  const allowlist = new Set(
    raw
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean),
  )
  return allowlist.has(walletAddress)
}

export type SgtMintLookup = (walletAddress: string, env: Env) => Promise<string[]>

export async function verifySeekerChallenge(
  body: unknown,
  env: Env,
  options: { now?: number; lookupSgtMints?: SgtMintLookup } = {},
): Promise<SiwsVerifyResponse> {
  const now = options.now ?? Date.now()
  const submission = validateSiwsSubmission(body)

  const issued = consumeSiwsChallenge(submission.nonce, now, env)
  if (!issued) {
    throw new HttpError(401, 'Invalid, reused, or expired SIWS nonce.')
  }

  if (!verifySiwsSignature(issued, submission)) {
    throw new HttpError(401, 'Invalid Sign-In-With-Solana signature.')
  }

  let mintAddresses: string[]
  try {
    const lookup = options.lookupSgtMints ?? getWalletSGTMints
    mintAddresses = await lookup(submission.address, env)
  } catch (err) {
    throw new HttpError(
      503,
      'Unable to verify Seeker Genesis Token on Solana mainnet right now.',
      err instanceof Error ? err.message : String(err),
    )
  }

  const isSeeker = mintAddresses.length > 0 || isDevAllowlistedSeeker(submission.address, env)

  return {
    address: submission.address,
    verified: true,
    isSeeker,
    mintAddresses,
    unlockedSkins: isSeeker ? ['arc'] : [],
    verifiedAt: new Date(now).toISOString(),
  }
}
