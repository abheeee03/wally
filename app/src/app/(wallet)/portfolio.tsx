import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useLocalSearchParams } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'

import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { useMarketPulse, useRentScan, useWalletSummary } from '@/features/caretaker/data-access/use-wally-data'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS } from '@/features/caretaker/demo-wallet'
import { classifyHoldingTier, evaluateWalletHealth } from '@/features/caretaker/health-engine'
import type { HoldingLiquidityTier } from '@/features/caretaker/types'
import { TokenAuditModal } from '@/features/caretaker/ui/token-audit-modal'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useTheme } from '@/features/shell/data-access/use-theme'
import type { WalletHolding } from '@/services/proxy-client'

const TIER_META: Record<HoldingLiquidityTier, { label: string; color: 'success' | 'warning' | 'danger' | 'default' }> =
  {
    deep: { label: 'Deep', color: 'success' },
    thin: { label: 'Thin <$50K', color: 'warning' },
    dead_dust: { label: 'Dead Dust', color: 'danger' },
    salvageable_dust: { label: 'Dust', color: 'default' },
  }

function formatLiquidity(liquidityUsd: number): string {
  if (liquidityUsd >= 1_000_000) return `$${(liquidityUsd / 1_000_000).toFixed(2)}M liq`
  if (liquidityUsd >= 1_000) return `$${(liquidityUsd / 1_000).toFixed(1)}K liq`
  return `$${liquidityUsd.toFixed(0)} liq`
}

export default function PortfolioScreen() {
  const { inspectMint, mint } = useLocalSearchParams<{ inspectMint?: string; mint?: string }>()
  const { account } = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const { tintColor } = useTheme()

  const readAddress = isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : account ? String(account.address) : null

  const walletSummaryQuery = useWalletSummary(readAddress)
  const marketPulseQuery = useMarketPulse()
  const rentScanQuery = useRentScan(account ? String(account.address) : null)

  const [manualMint, setManualMint] = useState<string | null>(null)
  const [dismissedInspectMint, setDismissedInspectMint] = useState<string | null>(null)

  const deepLinkedMint =
    typeof inspectMint === 'string' && inspectMint.length > 0
      ? inspectMint
      : typeof mint === 'string' && mint.length > 0
        ? mint
        : null

  const selectedMint = manualMint ?? (deepLinkedMint && deepLinkedMint !== dismissedInspectMint ? deepLinkedMint : null)

  function handleCloseModal() {
    setManualMint(null)
    if (deepLinkedMint) {
      setDismissedInspectMint(deepLinkedMint)
    }
  }

  const evaluation = useMemo(
    () =>
      evaluateWalletHealth(walletSummaryQuery.data ?? null, rentScanQuery.data ?? null, marketPulseQuery.data ?? null),
    [walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data],
  )

  const sortedHoldings = useMemo(
    () => [...(walletSummaryQuery.data?.holdings ?? [])].sort((a, b) => b.valueUsd - a.valueUsd),
    [walletSummaryQuery.data],
  )

  return (
    <ShellUiPage>
      {!readAddress ? (
        <Card className="p-5">
          <Text className="font-normal text-sm text-muted">
            Connect a wallet or enable Preview Active Trench Wallet in Settings to inspect portfolio health.
          </Text>
        </Card>
      ) : walletSummaryQuery.isLoading ? (
        <View className="items-center gap-3 py-12">
          <ActivityIndicator color={tintColor} size="large" />
          <Text className="font-normal text-sm text-muted">Loading CoinGecko portfolio & pool liquidity...</Text>
        </View>
      ) : walletSummaryQuery.error ? (
        <Card className="gap-3 p-5">
          <Text className="text-sm font-semibold text-red-600 dark:text-red-400">
            {walletSummaryQuery.error instanceof Error ? walletSummaryQuery.error.message : 'Failed to load portfolio'}
          </Text>
          <Button onPress={() => void walletSummaryQuery.refetch()} size="sm" variant="outline">
            <Button.Label>Retry</Button.Label>
          </Button>
        </Card>
      ) : (
        <View className="gap-5">
          <Card className="gap-3 p-5">
            <View className="flex-row items-center justify-between">
              <View className="gap-0.5">
                <Text className="font-normal text-xs text-muted">Total Portfolio</Text>
                <Text className="text-2xl font-bold text-foreground">
                  {`$${(walletSummaryQuery.data?.totalValueUsd ?? 0).toFixed(2)}`}
                </Text>
              </View>
              <Chip color={evaluation.score >= 60 ? 'success' : 'danger'} size="sm" variant="soft">
                {`Health ${evaluation.score}/100`}
              </Chip>
            </View>

            <View className="flex-row gap-6">
              <View>
                <Text className="font-normal text-xs text-muted">Realized PnL</Text>
                <Text className="text-sm font-semibold text-foreground">
                  {`$${(walletSummaryQuery.data?.realizedPnlUsd ?? 0).toFixed(2)}`}
                </Text>
              </View>
              <View>
                <Text className="font-normal text-xs text-muted">Unrealized PnL</Text>
                <Text className="text-sm font-semibold text-foreground">
                  {`$${(walletSummaryQuery.data?.unrealizedPnlUsd ?? 0).toFixed(2)}`}
                </Text>
              </View>
            </View>

            {evaluation.flags.length > 0 ? (
              <View className="flex-row flex-wrap gap-2 pt-1">
                {evaluation.flags.map((flag) => (
                  <Chip color={flag.impact < -10 ? 'danger' : 'warning'} key={flag.code} size="sm" variant="soft">
                    {flag.label}
                  </Chip>
                ))}
              </View>
            ) : null}
          </Card>

          <View className="gap-2">
            <Text className="text-sm font-bold text-foreground">
              {`Holdings (${sortedHoldings.length}) · Tap any token to audit`}
            </Text>

            {sortedHoldings.length === 0 ? (
              <Card className="p-5">
                <Text className="font-normal text-sm text-muted">No SPL or native SOL balances found.</Text>
              </Card>
            ) : (
              sortedHoldings.map((holding: WalletHolding) => {
                const tier = classifyHoldingTier(holding)
                const tierMeta = TIER_META[tier]
                const isNative = holding.tokenType === 'native'

                return (
                  <Pressable
                    accessibilityRole="button"
                    key={`${holding.mint}-${holding.symbol}`}
                    onPress={() => {
                      if (!isNative) {
                        setManualMint(holding.mint)
                      }
                    }}
                  >
                    <Card className="flex-row items-center justify-between gap-3 p-4">
                      <View className="flex-1 gap-1">
                        <View className="flex-row items-center gap-2">
                          <Text className="text-base font-bold text-foreground">{holding.symbol}</Text>
                          <Chip color={tierMeta.color} size="sm" variant="soft">
                            {tierMeta.label}
                          </Chip>
                        </View>
                        <Text className="font-normal text-xs text-muted" numberOfLines={1}>
                          {`${holding.name} · ${formatLiquidity(holding.liquidityUsd)}`}
                        </Text>
                      </View>

                      <View className="items-end gap-0.5">
                        <Text className="text-base font-bold text-foreground">{`$${holding.valueUsd.toFixed(2)}`}</Text>
                        <Text
                          className={`font-normal text-xs ${
                            holding.priceChange24h >= 0
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {`${holding.priceChange24h >= 0 ? '+' : ''}${holding.priceChange24h.toFixed(1)}% (24h)`}
                        </Text>
                      </View>
                    </Card>
                  </Pressable>
                )
              })
            )}
          </View>

          <CoinGeckoAttribution />
        </View>
      )}

      <TokenAuditModal mint={selectedMint} onClose={handleCloseModal} />
    </ShellUiPage>
  )
}
