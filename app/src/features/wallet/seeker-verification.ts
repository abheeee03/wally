import { getBase64Encoder } from '@solana/kit'
import type { SignInOutput, SignInPayload } from '@wallet-ui/react-native-kit'
import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

import { setArcUnlocked } from '@/features/caretaker/wally-appearance'
import { formatError, isWalletConnectionCanceled } from '@/features/wallet/util/format-error'
import { fetchSiwsNonce, verifySiwsSeeker } from '@/services/proxy-client'

export type SeekerVerificationStatus = 'unverified' | 'verifying' | 'verified-seeker' | 'not-seeker' | 'error'

export interface SeekerSessionState {
  activeAddress: string | null
  status: SeekerVerificationStatus
  isSeeker: boolean
  mintAddresses: string[]
  verifiedAt: string | null
  errorMessage: string | null
}

interface StoredSeekerRecord {
  address: string
  isSeeker: boolean
  mintAddresses: string[]
  verifiedAt: string
}

const SEEKER_RECORD_PREFIX = 'wally:seeker:v1:'
const storage = createMMKV({ id: 'wally' })

const INITIAL_SEEKER_SESSION: SeekerSessionState = {
  activeAddress: null,
  status: 'unverified',
  isSeeker: false,
  mintAddresses: [],
  verifiedAt: null,
  errorMessage: null,
}

export const $seekerSession = atom<SeekerSessionState>(INITIAL_SEEKER_SESSION)

const inFlightVerifications = new Map<string, Promise<SeekerSessionState>>()

function getRecordKey(address: string): string {
  return `${SEEKER_RECORD_PREFIX}${address}`
}

export function getStoredSeekerRecord(address: string): StoredSeekerRecord | null {
  try {
    const raw = storage.getString(getRecordKey(address))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredSeekerRecord> | null
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.address !== address ||
      typeof parsed.isSeeker !== 'boolean' ||
      !Array.isArray(parsed.mintAddresses) ||
      typeof parsed.verifiedAt !== 'string'
    ) {
      return null
    }
    return {
      address: parsed.address,
      isSeeker: parsed.isSeeker,
      mintAddresses: parsed.mintAddresses.filter((item): item is string => typeof item === 'string'),
      verifiedAt: parsed.verifiedAt,
    }
  } catch {
    return null
  }
}

function saveStoredSeekerRecord(record: StoredSeekerRecord): void {
  try {
    storage.set(getRecordKey(record.address), JSON.stringify(record))
  } catch {
    // Ignore storage write failures
  }
}

export function resetSeekerSession(): SeekerSessionState {
  $seekerSession.set(INITIAL_SEEKER_SESSION)
  setArcUnlocked(false)
  return INITIAL_SEEKER_SESSION
}

/**
 * Restores stored server-verified Seeker entitlement for the active wallet address,
 * or locks Arc when disconnected / switched to a non-Seeker or unverified wallet.
 */
export function syncSeekerEntitlementForWallet(
  address: string | null,
  options: { lockSkinIfDisconnected?: boolean } = {},
): SeekerSessionState {
  if (!address) {
    $seekerSession.set(INITIAL_SEEKER_SESSION)
    if (options.lockSkinIfDisconnected !== false) {
      setArcUnlocked(false)
    }
    return INITIAL_SEEKER_SESSION
  }

  const stored = getStoredSeekerRecord(address)
  if (stored) {
    const next: SeekerSessionState = {
      activeAddress: address,
      status: stored.isSeeker ? 'verified-seeker' : 'not-seeker',
      isSeeker: stored.isSeeker,
      mintAddresses: stored.mintAddresses,
      verifiedAt: stored.verifiedAt,
      errorMessage: null,
    }
    $seekerSession.set(next)
    setArcUnlocked(stored.isSeeker)
    return next
  }

  const next: SeekerSessionState = {
    activeAddress: address,
    status: 'unverified',
    isSeeker: false,
    mintAddresses: [],
    verifiedAt: null,
    errorMessage: null,
  }
  $seekerSession.set(next)
  setArcUnlocked(false)
  return next
}

const base64Encoder = getBase64Encoder()
const SIWS_HEADER_MARKER = ' wants you to sign in with your Solana account:'

function decodeBase64Bytes(value: string): Uint8Array | null {
  const trimmed = value.trim()
  if (!trimmed || !/^[A-Za-z0-9+/_-]+=*$/.test(trimmed)) {
    return null
  }
  const standard = trimmed.replace(/-/g, '+').replace(/_/g, '/')
  const padded =
    standard.length % 4 === 0 ? standard : standard.padEnd(standard.length + (4 - (standard.length % 4)), '=')
  try {
    return new Uint8Array(base64Encoder.encode(padded))
  } catch {
    return null
  }
}

/**
 * Normalizes SIWS output bytes from `@wallet-ui/react-native-kit`.
 * `@wallet-ui/react-native-kit`'s `convertSignInResult` runs `TextEncoder.encode()` on MWA's
 * Base64 `signature` and `signed_message` strings instead of Base64-decoding them.
 * Decode Base64-encoded ASCII bytes back to raw Ed25519 signature + UTF-8 SIWS message bytes.
 */
export function normalizeSiwsOutput(output: Pick<SignInOutput, 'signature' | 'signedMessage'>): {
  signature: Uint8Array
  signedMessage: Uint8Array
} {
  let signatureBytes = output.signature
  let signatureWasBase64 = false
  if (signatureBytes.length !== 64) {
    const decodedSig = decodeBase64Bytes(new TextDecoder().decode(signatureBytes))
    if (decodedSig && decodedSig.length === 64) {
      signatureBytes = decodedSig
      signatureWasBase64 = true
    }
  }

  let signedMessageBytes = output.signedMessage
  const rawMessageText = new TextDecoder().decode(signedMessageBytes)
  if (!rawMessageText.includes(SIWS_HEADER_MARKER)) {
    const decodedMsg = decodeBase64Bytes(rawMessageText)
    if (decodedMsg && decodedMsg.length > 0) {
      const decodedText = new TextDecoder().decode(decodedMsg)
      if (decodedText.includes(SIWS_HEADER_MARKER) || signatureWasBase64) {
        signedMessageBytes = decodedMsg
      }
    }
  }

  return {
    signature: signatureBytes,
    signedMessage: signedMessageBytes,
  }
}

/**
 * Verifies Seeker device ownership via Sign-In-With-Solana + server-side Token-2022 SGT check.
 * Arc entitlement is only granted when the backend verifies both the SIWS signature and mainnet SGT holding.
 */
export async function verifyWalletSeekerOwnership({
  address,
  signIn,
  force = false,
  isCurrentWallet = () => true,
}: {
  address: string
  signIn: (signInPayload: SignInPayload) => Promise<SignInOutput>
  force?: boolean
  isCurrentWallet?: () => boolean
}): Promise<SeekerSessionState> {
  if (!force) {
    const stored = getStoredSeekerRecord(address)
    if (stored) {
      return isCurrentWallet() ? syncSeekerEntitlementForWallet(address) : $seekerSession.get()
    }
  }

  const existingInFlight = inFlightVerifications.get(address)
  if (existingInFlight) {
    return existingInFlight
  }

  const run = (async (): Promise<SeekerSessionState> => {
    if (isCurrentWallet()) {
      $seekerSession.set({
        activeAddress: address,
        status: 'verifying',
        isSeeker: false,
        mintAddresses: [],
        verifiedAt: null,
        errorMessage: null,
      })
    }

    try {
      const issued = await fetchSiwsNonce()
      const output = await signIn({
        ...issued,
        address,
      })

      if (output.account.address.toString() !== address) {
        throw new Error('Signed-in wallet does not match the connected account.')
      }

      const normalized = normalizeSiwsOutput(output)

      const verified = await verifySiwsSeeker({
        address,
        nonce: issued.nonce,
        signature: Array.from(normalized.signature),
        signedMessage: Array.from(normalized.signedMessage),
      })

      const isSeeker = Boolean(verified.verified && verified.isSeeker && verified.unlockedSkins.includes('arc'))

      const record: StoredSeekerRecord = {
        address,
        isSeeker,
        mintAddresses: verified.mintAddresses,
        verifiedAt: verified.verifiedAt,
      }
      saveStoredSeekerRecord(record)

      const next: SeekerSessionState = {
        activeAddress: address,
        status: isSeeker ? 'verified-seeker' : 'not-seeker',
        isSeeker,
        mintAddresses: verified.mintAddresses,
        verifiedAt: verified.verifiedAt,
        errorMessage: null,
      }

      if (isCurrentWallet()) {
        $seekerSession.set(next)
        setArcUnlocked(isSeeker)
      }
      return next
    } catch (error) {
      const canceled = isWalletConnectionCanceled(error)
      const message = canceled
        ? 'Sign-in cancelled. Verify your Seeker Genesis Token anytime in Customize.'
        : formatError(error)

      const previous = getStoredSeekerRecord(address)
      const fallbackStatus: SeekerVerificationStatus = previous
        ? previous.isSeeker
          ? 'verified-seeker'
          : 'not-seeker'
        : canceled
          ? 'unverified'
          : 'error'

      const next: SeekerSessionState = {
        activeAddress: address,
        status: fallbackStatus,
        isSeeker: previous?.isSeeker ?? false,
        mintAddresses: previous?.mintAddresses ?? [],
        verifiedAt: previous?.verifiedAt ?? null,
        errorMessage: message,
      }

      if (isCurrentWallet()) {
        $seekerSession.set(next)
        setArcUnlocked(next.isSeeker)
      }
      return next
    } finally {
      inFlightVerifications.delete(address)
    }
  })()

  inFlightVerifications.set(address, run)
  return run
}
