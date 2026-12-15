import { generateKeyPairSync, sign } from 'node:crypto'
import { getBase58Decoder } from '@solana/kit'
import { createSignInMessage } from '@solana/wallet-standard-util'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { handleRequest } from '../src/handler.js'
import { clearSiwsChallenges, issueSiwsChallenge, verifySeekerChallenge } from '../src/lib/siws.js'
import type { Env, SiwsNoncePayload } from '../src/types.js'

function createTestWallet() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' })
  // Ed25519 SPKI DER wraps the 32-byte raw public key at bytes 12..44.
  const rawPubkey = new Uint8Array(spkiDer.subarray(spkiDer.length - 32))
  const address = getBase58Decoder().decode(rawPubkey)

  function signChallenge(payload: SiwsNoncePayload, overrideAddress = address) {
    const signedMessage = createSignInMessage({
      ...payload,
      address: overrideAddress,
    })
    const signature = new Uint8Array(sign(null, Buffer.from(signedMessage), privateKey))
    return {
      address: overrideAddress,
      nonce: payload.nonce,
      signature: Array.from(signature),
      signedMessage: Array.from(signedMessage),
    }
  }

  return { address, signChallenge }
}

const baseEnv: Env = {
  SOLANA_MAINNET_RPC_URL: 'https://rpc.example.invalid',
}

describe('siws + seeker genesis token verification', () => {
  beforeEach(() => {
    clearSiwsChallenges()
    vi.restoreAllMocks()
  })

  it('POST /siws/nonce issues a single-use mainnet SIWS challenge', async () => {
    const res = await handleRequest(
      new Request('https://proxy.test/siws/nonce', { method: 'POST' }),
      baseEnv,
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')

    const body = (await res.json()) as SiwsNoncePayload
    expect(body.chainId).toBe('solana:mainnet')
    expect(body.domain).toBe('wally')
    expect(body.uri).toBe('wally://wally')
    expect(body.version).toBe('1')
    expect(body.nonce).toMatch(/^[a-f0-9]{60}$/)
    expect(Date.parse(body.expirationTime)).toBeGreaterThan(Date.parse(body.issuedAt))
  })

  it('rejects GET on /siws/nonce and /siws/verify with 405', async () => {
    const resNonce = await handleRequest(new Request('https://proxy.test/siws/nonce'), baseEnv)
    expect(resNonce.status).toBe(405)

    const resVerify = await handleRequest(new Request('https://proxy.test/siws/verify'), baseEnv)
    expect(resVerify.status).toBe(405)
  })

  it('unlocks Arc when SIWS signature is valid and wallet holds an SGT', async () => {
    const wallet = createTestWallet()
    const issued = issueSiwsChallenge(1_700_000_000_000)
    const submission = wallet.signChallenge(issued)

    const lookupSgtMints = vi.fn(async () => ['SgtMint111111111111111111111111111111111111'])

    const result = await verifySeekerChallenge(submission, baseEnv, {
      now: 1_700_000_010_000,
      lookupSgtMints,
    })

    expect(lookupSgtMints).toHaveBeenCalledWith(wallet.address, baseEnv)
    expect(result).toMatchObject({
      address: wallet.address,
      verified: true,
      isSeeker: true,
      mintAddresses: ['SgtMint111111111111111111111111111111111111'],
      unlockedSkins: ['arc'],
    })
  })

  it('keeps Arc locked when SIWS signature is valid but wallet holds no SGT', async () => {
    const wallet = createTestWallet()
    const issued = issueSiwsChallenge(1_700_000_000_000)
    const submission = wallet.signChallenge(issued)

    const result = await verifySeekerChallenge(submission, baseEnv, {
      now: 1_700_000_010_000,
      lookupSgtMints: async () => [],
    })

    expect(result).toMatchObject({
      address: wallet.address,
      verified: true,
      isSeeker: false,
      mintAddresses: [],
      unlockedSkins: [],
    })
  })

  it('enforces single-use nonces and rejects replay attempts', async () => {
    const wallet = createTestWallet()
    const issued = issueSiwsChallenge(1_700_000_000_000)
    const submission = wallet.signChallenge(issued)

    await verifySeekerChallenge(submission, baseEnv, {
      now: 1_700_000_010_000,
      lookupSgtMints: async () => [],
    })

    await expect(
      verifySeekerChallenge(submission, baseEnv, {
        now: 1_700_000_015_000,
        lookupSgtMints: async () => ['SgtMint111111111111111111111111111111111111'],
      }),
    ).rejects.toMatchObject({ status: 401 })
  })

  it('rejects expired nonces and tampered wallet signatures', async () => {
    const realWallet = createTestWallet()
    const attackerWallet = createTestWallet()

    const expiredIssued = issueSiwsChallenge(1_700_000_000_000)
    await expect(
      verifySeekerChallenge(realWallet.signChallenge(expiredIssued), baseEnv, {
        now: 1_700_000_400_000,
        lookupSgtMints: async () => ['SgtMint111111111111111111111111111111111111'],
      }),
    ).rejects.toMatchObject({ status: 401 })

    // Attacker signs a message claiming realWallet's address -> must fail SIWS verification!
    const freshIssued = issueSiwsChallenge(1_700_000_000_000)
    const spoofed = attackerWallet.signChallenge(freshIssued, realWallet.address)
    await expect(
      verifySeekerChallenge(spoofed, baseEnv, {
        now: 1_700_000_010_000,
        lookupSgtMints: async () => ['SgtMint111111111111111111111111111111111111'],
      }),
    ).rejects.toMatchObject({ status: 401 })
  })

  it('rejects malformed shape payloads with 400 before signature verification', async () => {
    const wallet = createTestWallet()
    const issued = issueSiwsChallenge(1_700_000_000_000)

    const shortSigRes = await handleRequest(
      new Request('https://proxy.test/siws/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: wallet.address,
          nonce: issued.nonce,
          signature: [1, 2, 3],
          signedMessage: [1, 2, 3],
        }),
      }),
      baseEnv,
    )
    expect(shortSigRes.status).toBe(400)

    const badAddrRes = await handleRequest(
      new Request('https://proxy.test/siws/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: 'not-a-solana-address',
          nonce: issued.nonce,
          signature: new Array(64).fill(0),
          signedMessage: [1, 2, 3],
        }),
      }),
      baseEnv,
    )
    expect(badAddrRes.status).toBe(400)
  })

  it('propagates mainnet SGT RPC errors as 503 instead of returning isSeeker=false', async () => {
    const wallet = createTestWallet()
    const issued = issueSiwsChallenge(1_700_000_000_000)
    const submission = wallet.signChallenge(issued)

    await expect(
      verifySeekerChallenge(submission, baseEnv, {
        now: 1_700_000_010_000,
        lookupSgtMints: async () => {
          throw new Error('RPC rate limited (429)')
        },
      }),
    ).rejects.toMatchObject({ status: 503 })
  })

  it('supports Vercel /api/siws/nonce routing and stateless HMAC verification across cold starts', async () => {
    const serverlessEnv: Env = {
      ...baseEnv,
      SIWS_SECRET: 'test-vercel-siws-secret-value',
    }
    const now = Date.now()
    const wallet = createTestWallet()

    const nonceRes = await handleRequest(
      new Request('https://proxy.test/api/siws/nonce', { method: 'POST' }),
      serverlessEnv,
    )
    expect(nonceRes.status).toBe(200)
    const issued = (await nonceRes.json()) as SiwsNoncePayload

    // Simulate separate Vercel serverless function instance with empty in-memory Map.
    clearSiwsChallenges()

    const submission = wallet.signChallenge(issued)
    const result = await verifySeekerChallenge(submission, serverlessEnv, {
      now: now + 5_000,
      lookupSgtMints: async () => ['SgtMint111111111111111111111111111111111111'],
    })
    expect(result.isSeeker).toBe(true)
    expect(result.unlockedSkins).toEqual(['arc'])

    // Tampered HMAC nonce must be rejected even when not in memory.
    const tamperedNonce = `${issued.nonce.slice(0, -1)}${issued.nonce.endsWith('0') ? '1' : '0'}`
    await expect(
      verifySeekerChallenge(
        wallet.signChallenge({ ...issued, nonce: tamperedNonce }),
        serverlessEnv,
        {
          now: now + 5_000,
          lookupSgtMints: async () => ['SgtMint111111111111111111111111111111111111'],
        },
      ),
    ).rejects.toMatchObject({ status: 401 })
  })

  it('supports server-side SEEKER_DEV_ALLOWLIST after valid SIWS verification', async () => {
    const wallet = createTestWallet()
    const issued = issueSiwsChallenge(1_700_000_000_000)
    const submission = wallet.signChallenge(issued)

    const result = await verifySeekerChallenge(
      submission,
      { ...baseEnv, SEEKER_DEV_ALLOWLIST: wallet.address },
      {
        now: 1_700_000_010_000,
        lookupSgtMints: async () => [],
      },
    )

    expect(result.isSeeker).toBe(true)
    expect(result.unlockedSkins).toEqual(['arc'])
  })
})
