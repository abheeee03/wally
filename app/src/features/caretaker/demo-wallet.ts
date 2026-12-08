import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

/**
 * Curated active public Solana wallet holding real SPL tokens (including thin-liquidity positions)
 * so anyone testing on an empty/fresh wallet can immediately inspect live CoinGecko data and Wally's mood engine.
 */
export const DEMO_TRENCH_WALLET_ADDRESS = 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg'
export const DEMO_TRENCH_WALLET_LABEL = 'Active Trench Wallet (Preview)'

const DEMO_STORAGE_KEY = 'wally:preview-demo-wallet'
const storage = createMMKV({ id: 'wally' })

function readInitialDemoState(): boolean {
  try {
    return storage.getBoolean(DEMO_STORAGE_KEY) ?? false
  } catch {
    return false
  }
}

export const $demoWalletEnabled = atom<boolean>(readInitialDemoState())

export function setDemoWalletEnabled(enabled: boolean): void {
  $demoWalletEnabled.set(enabled)
  try {
    storage.set(DEMO_STORAGE_KEY, enabled)
  } catch {
    // Ignore storage write errors
  }
}

export function toggleDemoWallet(): void {
  setDemoWalletEnabled(!$demoWalletEnabled.get())
}
