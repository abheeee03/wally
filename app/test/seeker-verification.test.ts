import type { Address } from '@solana/kit'
import type { SignInOutput, SignInPayload } from '@wallet-ui/react-native-kit'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mmkvStore = new Map<string, string>()

vi.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (key: string) => mmkvStore.get(key),
    set: (key: string, value: string) => {
      mmkvStore.set(key, value)
    },
  }),
}))

const fetchSiwsNonceMock = vi.fn()
const verifySiwsSeekerMock = vi.fn()

vi.mock('@/services/proxy-client', () => ({
  fetchSiwsNonce: (...args: unknown[]) => fetchSiwsNonceMock(...args),
  verifySiwsSeeker: (...args: unknown[]) => verifySiwsSeekerMock(...args),
}))

import {
  $arcUnlocked,
  $wallySkin,
  DEFAULT_WALLY_SKIN,
  setArcUnlocked,
  setWallySkin,
} from '@/features/caretaker/wally-appearance'
import {
  $seekerSession,
  resetSeekerSession,
  syncSeekerEntitlementForWallet,
  verifyWalletSeekerOwnership,
} from '@/features/wallet/seeker-verification'

const SEEKER_WALLET = 'SeekerWallet1111111111111111111111111111111'
const NORMAL_WALLET = 'NormalWallet1111111111111111111111111111111'

function createFakeSignIn(
  address: string,
  overrides?: Partial<SignInOutput>,
): (p: SignInPayload) => Promise<SignInOutput> {
  return vi.fn(async (payload) => {
    expect(payload.address).toBe(address)
    expect(payload.chainId).toBe('solana:mainnet')
    return {
      account: {
        address: address as Address,
        addressBase64: 'AAAA' as SignInOutput['account']['addressBase64'],
      },
      signature: new Uint8Array(64).fill(7),
      signedMessage: new Uint8Array([1, 2, 3, 4]),
      ...overrides,
    }
  })
}

describe('seeker-verification', () => {
  beforeEach(() => {
    mmkvStore.clear()
    vi.clearAllMocks()
    resetSeekerSession()
    setArcUnlocked(false)
    setWallySkin(DEFAULT_WALLY_SKIN)
  })

  it('unlocks Arc only after server verifies SIWS + SGT for the connected wallet', async () => {
    fetchSiwsNonceMock.mockResolvedValueOnce({
      chainId: 'solana:mainnet',
      domain: 'wally',
      expirationTime: '2026-12-10T16:10:00.000Z',
      issuedAt: '2026-12-10T16:05:00.000Z',
      nonce: 'abc123def4567890',
      statement: 'Sign in to verify Seeker ownership',
      uri: 'wally://wally',
      version: '1',
    })
    verifySiwsSeekerMock.mockResolvedValueOnce({
      address: SEEKER_WALLET,
      verified: true,
      isSeeker: true,
      mintAddresses: ['SgtMint111111111111111111111111111111111111'],
      unlockedSkins: ['arc'],
      verifiedAt: '2026-12-10T16:05:02.000Z',
    })

    const signIn = createFakeSignIn(SEEKER_WALLET)
    const session = await verifyWalletSeekerOwnership({
      address: SEEKER_WALLET,
      signIn,
    })

    expect(verifySiwsSeekerMock).toHaveBeenCalledWith({
      address: SEEKER_WALLET,
      nonce: 'abc123def4567890',
      signature: new Array(64).fill(7),
      signedMessage: [1, 2, 3, 4],
    })
    expect(session.status).toBe('verified-seeker')
    expect(session.isSeeker).toBe(true)
    expect($arcUnlocked.get()).toBe(true)
    expect(setWallySkin('arc')).toBe(true)
    expect($wallySkin.get()).toBe('arc')

    // Disconnecting or switching to a non-Seeker wallet immediately revokes Arc!
    const disconnected = syncSeekerEntitlementForWallet(null)
    expect(disconnected.isSeeker).toBe(false)
    expect($arcUnlocked.get()).toBe(false)
    expect($wallySkin.get()).toBe(DEFAULT_WALLY_SKIN)

    // Reconnecting the verified Seeker wallet restores Arc entitlement without re-prompting.
    const restored = syncSeekerEntitlementForWallet(SEEKER_WALLET)
    expect(restored.status).toBe('verified-seeker')
    expect($arcUnlocked.get()).toBe(true)
  })

  it('keeps Arc locked when server says wallet holds no SGT', async () => {
    fetchSiwsNonceMock.mockResolvedValueOnce({
      chainId: 'solana:mainnet',
      domain: 'wally',
      expirationTime: '2026-12-10T16:10:00.000Z',
      issuedAt: '2026-12-10T16:05:00.000Z',
      nonce: 'deadbeef12345678',
      statement: 'Sign in to verify Seeker ownership',
      uri: 'wally://wally',
      version: '1',
    })
    verifySiwsSeekerMock.mockResolvedValueOnce({
      address: NORMAL_WALLET,
      verified: true,
      isSeeker: false,
      mintAddresses: [],
      unlockedSkins: [],
      verifiedAt: '2026-12-10T16:05:02.000Z',
    })

    const session = await verifyWalletSeekerOwnership({
      address: NORMAL_WALLET,
      signIn: createFakeSignIn(NORMAL_WALLET),
    })

    expect(session.status).toBe('not-seeker')
    expect(session.isSeeker).toBe(false)
    expect($arcUnlocked.get()).toBe(false)
    expect(setWallySkin('arc')).toBe(false)
    expect($wallySkin.get()).toBe(DEFAULT_WALLY_SKIN)
  })

  it('keeps Arc locked and marks unverified when user cancels MWA sign-in', async () => {
    fetchSiwsNonceMock.mockResolvedValueOnce({
      chainId: 'solana:mainnet',
      domain: 'wally',
      expirationTime: '2026-12-10T16:10:00.000Z',
      issuedAt: '2026-12-10T16:05:00.000Z',
      nonce: 'canceltest123456',
      statement: 'Sign in to verify Seeker ownership',
      uri: 'wally://wally',
      version: '1',
    })

    const canceledSignIn = vi.fn(async () => {
      const error = new Error('Local association cancelled by user')
      throw error
    })

    const session = await verifyWalletSeekerOwnership({
      address: SEEKER_WALLET,
      signIn: canceledSignIn,
    })

    expect(verifySiwsSeekerMock).not.toHaveBeenCalled()
    expect(session.status).toBe('unverified')
    expect(session.isSeeker).toBe(false)
    expect($seekerSession.get().isSeeker).toBe(false)
    expect($arcUnlocked.get()).toBe(false)
  })

  it('decodes Base64-encoded MWA SignInResult bytes produced by @wallet-ui/react-native-kit', async () => {
    const issued = {
      chainId: 'solana:mainnet' as const,
      domain: 'wally',
      expirationTime: '2026-12-10T16:10:00.000Z',
      issuedAt: '2026-12-10T16:05:00.000Z',
      nonce: '0194123456789abcdef0123456789abcdef0123456789abcdef012345678',
      statement: 'Sign in with your wallet to verify Seeker device ownership and unlock Arc.',
      uri: 'wally://wally',
      version: '1' as const,
    }
    fetchSiwsNonceMock.mockResolvedValueOnce(issued)
    verifySiwsSeekerMock.mockResolvedValueOnce({
      address: SEEKER_WALLET,
      verified: true,
      isSeeker: true,
      mintAddresses: ['SgtMint111111111111111111111111111111111111'],
      unlockedSkins: ['arc'],
      verifiedAt: '2026-12-10T16:05:02.000Z',
    })

    const rawSig = new Uint8Array(64).map((_, i) => (i * 7) & 0xff)
    const rawMsgText = `wally wants you to sign in with your Solana account:\n${SEEKER_WALLET}\n\n${issued.statement}\n\nURI: ${issued.uri}\nVersion: 1\nChain ID: solana:mainnet\nNonce: ${issued.nonce}\nIssued At: ${issued.issuedAt}\nExpiration Time: ${issued.expirationTime}`
    const rawMsg = new TextEncoder().encode(rawMsgText)

    // @wallet-ui/react-native-kit convertSignInResult runs TextEncoder.encode on Base64 strings.
    const mwaEncodedSignIn = createFakeSignIn(SEEKER_WALLET, {
      signature: new TextEncoder().encode(Buffer.from(rawSig).toString('base64')),
      signedMessage: new TextEncoder().encode(Buffer.from(rawMsg).toString('base64')),
    })

    const session = await verifyWalletSeekerOwnership({
      address: SEEKER_WALLET,
      signIn: mwaEncodedSignIn,
    })

    expect(verifySiwsSeekerMock).toHaveBeenCalledWith({
      address: SEEKER_WALLET,
      nonce: issued.nonce,
      signature: Array.from(rawSig),
      signedMessage: Array.from(rawMsg),
    })
    expect(session.status).toBe('verified-seeker')
    expect(session.isSeeker).toBe(true)
    expect($arcUnlocked.get()).toBe(true)
  })
})
