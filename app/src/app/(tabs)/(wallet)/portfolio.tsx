import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useLocalSearchParams } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { Spinner } from 'heroui-native/spinner'
import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { AnimatedNumber, AnimatedPercent, AnimatedUsd, ChipAnimatedNumber } from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { useMarketPulse, useRentScan, useWalletSummary } from '@/features/caretaker/data-access/use-wally-data'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS } from '@/features/caretaker/demo-wallet'
import { classifyHoldingTier, evaluateWalletHealth } from '@/features/caretaker/health-engine'
import type { HoldingLiquidityTier } from '@/features/caretaker/types'
import { TokenAuditModal } from '@/features/caretaker/ui/token-audit-modal'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useCSSVariable } from 'uniwind'
import type { WalletHolding } from '@/services/proxy-client'

const TIER_META: Record<HoldingLiquidityTier, { label: string; color: 'success' | 'warning' | 'danger' | 'default' }> =
  {
    deep: { label: 'Deep', color: 'success' },
    thin: { label: 'Thin <$50K', color: 'warning' },
    dead_dust: { label: 'Dead Dust', color: 'danger' },
    salvageable_dust: { label: 'Dust', color: 'default' },
  }

export default function PortfolioScreen() {
  const { inspectMint, mint } = useLocalSearchParams<{ inspectMint?: string; mint?: string }>()
  const { account } = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const tintColor = useCSSVariable('--accent') as string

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
          <Spinner color={tintColor} size="lg" />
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
                <AnimatedUsd
                  className="text-2xl font-bold text-foreground"
                  value={walletSummaryQuery.data?.totalValueUsd ?? 0}
                />
              </View>
              <Chip color={evaluation.score >= 60 ? 'success' : 'danger'} size="sm" variant="soft">
                <View className="flex-row items-center">
                  <Chip.Label>Health </Chip.Label>
                  <ChipAnimatedNumber format={{ maximumFractionDigits: 0 }} suffix="/100" value={evaluation.score} />
                </View>
              </Chip>
            </View>

            <View className="flex-row gap-6">
              <View>
                <Text className="font-normal text-xs text-muted">Realized PnL</Text>
                <AnimatedUsd
                  className="text-sm font-semibold text-foreground"
                  value={walletSummaryQuery.data?.realizedPnlUsd ?? 0}
                />
              </View>
              <View>
                <Text className="font-normal text-xs text-muted">Unrealized PnL</Text>
                <AnimatedUsd
                  className="text-sm font-semibold text-foreground"
                  value={walletSummaryQuery.data?.unrealizedPnlUsd ?? 0}
                />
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
            <View className="flex-row items-center">
              <Text className="text-sm font-bold text-foreground">Holdings (</Text>
              <AnimatedNumber
                className="text-sm font-bold text-foreground"
                format={{ maximumFractionDigits: 0 }}
                value={sortedHoldings.length}
              />
              <Text className="text-sm font-bold text-foreground">) · Tap any token to audit</Text>
            </View>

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
                        <View className="flex-row items-center">
                          <Text className="font-normal text-xs text-muted" numberOfLines={1}>
                            {`${holding.name} · `}
                          </Text>
                          <AnimatedUsd
                            className="font-normal text-xs text-muted"
                            compact
                            smallDecimals={0}
                            suffix=" liq"
                            value={holding.liquidityUsd}
                          />
                        </View>
                      </View>

                      <View className="items-end gap-0.5">
                        <AnimatedUsd className="text-base font-bold text-foreground" value={holding.valueUsd} />
                        <AnimatedPercent
                          className={`font-normal text-xs ${
                            holding.priceChange24h >= 0
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                          decimals={1}
                          signed
                          suffix="% (24h)"
                          value={holding.priceChange24h}
                        />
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
