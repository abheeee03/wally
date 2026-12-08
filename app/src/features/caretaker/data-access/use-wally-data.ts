import type { Address } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { scanEmptyTokenAccounts } from '@/features/rent/scan-accounts'
import { mainnetRpc } from '@/features/wallet/data-access/mainnet-rpc'
import { fetchCryptoNews, fetchMarketPulse, fetchTokenAudit, fetchWalletSummary } from '@/services/proxy-client'

export function useWalletSummary(address: string | null) {
  return useQuery({
    queryKey: ['wally-wallet-summary', address],
    queryFn: ({ signal }) => fetchWalletSummary(address!, signal),
    enabled: Boolean(address),
    staleTime: 15_000,
  })
}

export function useMarketPulse() {
  return useQuery({
    queryKey: ['wally-market-pulse'],
    queryFn: ({ signal }) => fetchMarketPulse(signal),
    staleTime: 60_000,
  })
}

export function useCryptoNews(coinId?: string | null, perPage = 8) {
  return useQuery({
    queryKey: ['wally-crypto-news', coinId ?? 'all', perPage],
    queryFn: ({ signal }) => fetchCryptoNews({ coinId, perPage }, signal),
    staleTime: 120_000,
  })
}

export function useTokenAudit(mint: string | null) {
  return useQuery({
    queryKey: ['wally-token-audit', mint],
    queryFn: ({ signal }) => fetchTokenAudit(mint!, signal),
    enabled: Boolean(mint),
    staleTime: 60_000,
  })
}

export function useRentScan(ownerAddress: string | null) {
  const { client, cluster } = useAppCluster()

  return useQuery({
    queryKey: ['wally-rent-scan', cluster.id, cluster.url, ownerAddress],
    queryFn: () => scanEmptyTokenAccounts(client, ownerAddress!),
    enabled: Boolean(ownerAddress),
    staleTime: 30_000,
  })
}

export interface RecentActivityItem {
  signature: string
  blockTime: number | null
  hasError: boolean
}

export function useRecentSolanaActivity(address: string | null) {
  return useQuery<RecentActivityItem[]>({
    queryKey: ['wally-recent-solana-activity', address],
    queryFn: async () => {
      const signatures = await mainnetRpc
        .getSignaturesForAddress(address as Address, {
          commitment: 'confirmed',
          limit: 30,
        })
        .send()
      return signatures.map((item) => ({
        signature: String(item.signature),
        blockTime: item.blockTime !== null && item.blockTime !== undefined ? Number(item.blockTime) : null,
        hasError: item.err !== null,
      }))
    },
    enabled: Boolean(address),
    staleTime: 60_000,
  })
}
