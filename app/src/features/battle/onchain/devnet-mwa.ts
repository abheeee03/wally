import {
  getAddressCodec,
  getBase64Encoder,
  type Address,
  type Transaction,
} from '@solana/kit'
import {
  SolanaMobileWalletAdapterProtocolError,
  SolanaMobileWalletAdapterProtocolErrorCode,
  type Base64EncodedAddress,
} from '@solana-mobile/mobile-wallet-adapter-protocol'
import { transact, type KitMobileWallet } from '@solana-mobile/mobile-wallet-adapter-protocol-kit'
import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

const DEVNET_CHAIN = 'solana:devnet' as const
const APP_IDENTITY = { name: 'Wally', uri: 'wally://wally' } as const
const STORAGE_KEY = 'wally:drone-defense:devnet-mwa:v1'
const storage = createMMKV({ id: 'wally' })

export interface DevnetMwaAccount {
  address: Address
  addressBase64: Base64EncodedAddress
  authToken: string
  label?: string
}

function readStoredSession(): DevnetMwaAccount | null {
  try {
    const raw = storage.getString(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<DevnetMwaAccount>
    if (typeof parsed.address === 'string' && typeof parsed.addressBase64 === 'string' && typeof parsed.authToken === 'string') {
      return {
        address: parsed.address as Address,
        addressBase64: parsed.addressBase64 as Base64EncodedAddress,
        authToken: parsed.authToken,
        label: parsed.label,
      }
    }
    return null
  } catch {
    return null
  }
}

function persistSession(session: DevnetMwaAccount | null): void {
  try {
    if (session) {
      storage.set(STORAGE_KEY, JSON.stringify(session))
    } else {
      storage.remove(STORAGE_KEY)
    }
  } catch {
    // Ignore storage write errors
  }
}

export const $devnetMwaAccount = atom<DevnetMwaAccount | null>(readStoredSession())

function decodeAddressFromBase64(encoded: Base64EncodedAddress): Address {
  const bytes = getBase64Encoder().encode(encoded)
  return getAddressCodec().decode(bytes)
}

async function authorizeDevnetSession(wallet: KitMobileWallet, existingAuthToken?: string): Promise<DevnetMwaAccount> {
  let result
  try {
    result = await wallet.authorize({
      auth_token: existingAuthToken,
      chain: DEVNET_CHAIN,
      identity: APP_IDENTITY,
    })
  } catch (error) {
    if (
      existingAuthToken &&
      error instanceof SolanaMobileWalletAdapterProtocolError &&
      error.code === SolanaMobileWalletAdapterProtocolErrorCode.ERROR_AUTHORIZATION_FAILED
    ) {
      result = await wallet.authorize({
        chain: DEVNET_CHAIN,
        identity: APP_IDENTITY,
      })
    } else {
      throw error
    }
  }

  const first = result.accounts[0]
  if (!first) {
    throw new Error('No Solana Devnet account returned by wallet')
  }
  const session: DevnetMwaAccount = {
    address: decodeAddressFromBase64(first.address),
    addressBase64: first.address,
    authToken: result.auth_token,
    label: first.label,
  }
  $devnetMwaAccount.set(session)
  persistSession(session)
  return session
}

export async function connectDevnetWallet(): Promise<DevnetMwaAccount> {
  const cached = $devnetMwaAccount.get()
  return transact(async (wallet) => authorizeDevnetSession(wallet, cached?.authToken))
}

export async function disconnectDevnetWallet(): Promise<void> {
  const cached = $devnetMwaAccount.get()
  $devnetMwaAccount.set(null)
  persistSession(null)
  if (!cached?.authToken) return
  try {
    await transact(async (wallet) => {
      await wallet.deauthorize({ auth_token: cached.authToken })
    })
  } catch {
    // Ignore deauthorization errors when local session is already cleared
  }
}

export function createDevnetMwaSigners() {
  const ensureAuthorized = async (wallet: KitMobileWallet): Promise<DevnetMwaAccount> => {
    const cached = $devnetMwaAccount.get()
    return authorizeDevnetSession(wallet, cached?.authToken)
  }

  const signMessages = async (message: Uint8Array): Promise<Uint8Array> => {
    return transact(async (wallet) => {
      const session = await ensureAuthorized(wallet)
      const signed = await wallet.signMessages({
        addresses: [session.addressBase64],
        payloads: [message],
      })
      if (!signed[0]) {
        throw new Error('Wallet did not return a signed message payload')
      }
      return signed[0]
    })
  }

  const signTransactions = async <T extends Transaction | Transaction[]>(txOrTxs: T): Promise<T> => {
    return transact(async (wallet) => {
      await ensureAuthorized(wallet)
      const list = (Array.isArray(txOrTxs) ? txOrTxs : [txOrTxs]) as Transaction[]
      const signedList = await wallet.signTransactions({ transactions: list })
      return (Array.isArray(txOrTxs) ? signedList : signedList[0]) as T
    })
  }

  return { signMessages, signTransactions }
}
