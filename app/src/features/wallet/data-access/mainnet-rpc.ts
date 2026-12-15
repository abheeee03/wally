import { createSolanaRpc } from '@solana/kit'

import { getProxyRpcUrl } from '@/services/proxy-client'

// .skr domains and Seeker Genesis Tokens live on mainnet via our proxy RPC endpoint.
export const mainnetRpc = createSolanaRpc(getProxyRpcUrl())
