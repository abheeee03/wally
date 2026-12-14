import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { Dialog } from 'heroui-native/dialog'
import { Spinner } from 'heroui-native/spinner'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCSSVariable } from 'uniwind'

import { DuotoneCompassIcon, DuotoneInstantIcon } from '@/components/icons/duotone'

import {
  AnimatedNumber,
  AnimatedPercent,
  AnimatedSol,
  AnimatedUsd,
  ButtonAnimatedSol,
} from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { classifyTrenchMover } from '@/features/caretaker/insights-engine'
import type { HealthEvaluation, RentScanResult } from '@/features/caretaker/types'
import { getFearGreedBand, pickWallyLine, WALLY_DIALOGUE } from '@/features/caretaker/wally-dialogue'
import { chunkRentAccounts } from '@/features/rent/build-close-tx'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import type { MarketPulseResponse, WalletSummaryResponse } from '@/services/proxy-client'

export type WallyDetailSheetMode = 'rent' | 'market_pulse'

function formatLiquidityUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${value.toFixed(0)}`
}

export function WallyDetailSheet({
  mode,
  onClose,
  onSwitchMode,
  isDark,
  isConnected,
  isDemoEnabled,
  walletSummary,
  marketPulse,
  rentScan,
  evaluation,
  poolSafetyPct,
  isRentScanning,
  isSubmittingTx,
  onConnectWallet,
  onReclaimRent,
  onDailyCheckIn,
  onOpenInsights,
  onOpenPortfolio,
  onInspectPoolMint,
}: {
  mode: WallyDetailSheetMode | null
  onClose: () => void
  onSwitchMode: (mode: WallyDetailSheetMode) => void
  isDark: boolean
  isConnected: boolean
  isDemoEnabled: boolean
  walletSummary: WalletSummaryResponse | null
  marketPulse: MarketPulseResponse | null
  rentScan: RentScanResult | null
  evaluation: HealthEvaluation
  poolSafetyPct: number | null
  isRentScanning: boolean
  isSubmittingTx: boolean
  onConnectWallet: () => void
  onReclaimRent: () => void
  onDailyCheckIn: () => void
  onOpenInsights: () => void
  onOpenPortfolio: () => void
  onInspectPoolMint: (mint: string) => void
}) {
  const insets = useSafeAreaInsets()
  const [foregroundColor, surfaceSecondaryColor, tintColor] = useCSSVariable([
    '--foreground',
    '--surface-secondary',
    '--accent',
  ]) as [string, string, string]

  const emptyAccounts = rentScan?.emptyAccounts ?? []
  const emptyCount = rentScan?.emptyAccountCount ?? 0
  const reclaimableSol = rentScan?.reclaimableSol ?? 0
  const batchCount = chunkRentAccounts(emptyAccounts).length

  const solHolding = walletSummary?.holdings.find((h) => h.tokenType === 'native' || h.symbol.toUpperCase() === 'SOL')
  const solPriceUsd = solHolding?.priceUsd ?? 0
  const reclaimableUsd = reclaimableSol * solPriceUsd

  const fearAndGreed = marketPulse?.fearAndGreed ?? null
  const fgBand = fearAndGreed ? getFearGreedBand(fearAndGreed.value) : null
  const fgTakeaway =
    fearAndGreed && fgBand ? pickWallyLine(WALLY_DIALOGUE.market[fgBand], { fg: fearAndGreed.value }, 0) : null

  const totalUsd = walletSummary?.totalValueUsd ?? 0
  const unrealizedPnl = walletSummary?.unrealizedPnlUsd ?? 0
  const trendingPools = marketPulse?.trendingPools ?? []

  return (
    <Dialog
      isOpen={Boolean(mode)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <Dialog.Portal style={{ justifyContent: 'flex-end', padding: 0 }}>
        <Dialog.Overlay />
        <Dialog.Content
          className="w-full rounded-b-none rounded-t-3xl px-5 pt-3"
          isSwipeable
          style={{
            maxHeight: '86%',
            paddingBottom: Math.max(24, insets.bottom + 14),
          }}
        >
          {/* Grabber handle */}
          <View className="mb-3 items-center">
            <View className="h-1.5 w-11 rounded-full bg-neutral-300 dark:bg-neutral-700" />
          </View>

          {/* Header */}
          <View className="mb-3 flex-row items-center justify-between gap-3">
            <View className="flex-1 flex-row items-center gap-2">
              <View
                className="items-center justify-center rounded-xl"
                style={{
                  width: 34,
                  height: 34,
                  backgroundColor: isDark ? surfaceSecondaryColor : `${tintColor}12`,
                }}
              >
                {mode === 'rent' ? (
                  <DuotoneInstantIcon color={foregroundColor} size={18} />
                ) : (
                  <DuotoneCompassIcon color={foregroundColor} size={18} />
                )}
              </View>
              <View className="flex-1">
                <Dialog.Title className="text-lg font-extrabold">
                  {mode === 'rent' ? 'SOL Rent Sweeper' : 'Market Pulse & Overview'}
                </Dialog.Title>
                <Dialog.Description className="text-xs">
                  {mode === 'rent'
                    ? 'Close zero-balance token accounts safely via Seed Vault'
                    : 'Live CoinGecko sentiment, wallet vitals & trending depth'}
                </Dialog.Description>
              </View>
            </View>
            <Dialog.Close />
          </View>

          {/* Quick mode switcher */}
          <View className="mb-3 flex-row gap-2">
            <Button
              className="flex-1"
              onPress={() => onSwitchMode('market_pulse')}
              size="sm"
              variant={mode === 'market_pulse' ? 'primary' : 'outline'}
            >
              <Button.Label>Market &amp; Overview</Button.Label>
            </Button>
            <Button
              className="flex-1"
              onPress={() => onSwitchMode('rent')}
              size="sm"
              variant={mode === 'rent' ? 'primary' : 'outline'}
            >
              <Button.Label>{emptyCount > 0 ? `Rent (+${reclaimableSol.toFixed(3)} SOL)` : 'SOL Rent'}</Button.Label>
            </Button>
          </View>

          <ScrollView className="max-h-[540px]" showsVerticalScrollIndicator={false}>
            {mode === 'rent' ? (
              <View className="gap-3.5 pb-2">
                {!isConnected ? (
                  <Card className="gap-3 p-4">
                    <Text className="text-base font-bold text-foreground">Connect Wallet to Sweep Rent</Text>
                    <Text className="font-normal text-xs leading-relaxed text-muted">
                      {isDemoEnabled
                        ? 'Demo Wallet is preview-only. Connect your mobile wallet to scan your SPL & Token-2022 accounts and reclaim real trapped SOL.'
                        : 'Scan your SPL & Token-2022 accounts and sign CloseAccount batches safely with your mobile wallet.'}
                    </Text>
                    <Button
                      onPress={() => {
                        onClose()
                        onConnectWallet()
                      }}
                      size="md"
                    >
                      <Button.Label>Connect Mobile Wallet</Button.Label>
                    </Button>
                  </Card>
                ) : isRentScanning ? (
                  <View className="items-center gap-3 py-8">
                    <Spinner color={tintColor} size="lg" />
                    <Text className="font-normal text-sm text-muted">Scanning SPL &amp; Token-2022 accounts...</Text>
                  </View>
                ) : emptyCount > 0 ? (
                  <>
                    <Card className="gap-3 p-4">
                      <View className="flex-row items-center justify-between">
                        <Text className="text-sm font-bold text-foreground">Reclaimable SOL Found</Text>
                        <Chip color="warning" size="sm" variant="soft">
                          <Chip.Label>{`${emptyCount} Empty`}</Chip.Label>
                        </Chip>
                      </View>

                      <View className="flex-row items-baseline gap-2">
                        <AnimatedSol
                          className="text-2xl font-extrabold text-foreground"
                          decimals={4}
                          value={reclaimableSol}
                        />
                        {solPriceUsd > 0 ? (
                          <AnimatedUsd className="text-sm font-semibold text-muted" value={reclaimableUsd} />
                        ) : null}
                      </View>

                      <Text className="font-normal text-xs leading-relaxed text-muted">
                        {`Closing ${emptyCount} zero-balance account${emptyCount === 1 ? '' : 's'} across ${batchCount} batch tx · Est. network fee: 0.000005 SOL · Zero active token balances touched.`}
                      </Text>

                      <Button isDisabled={isSubmittingTx} onPress={onReclaimRent} size="md">
                        {isSubmittingTx ? (
                          <Button.Label>Signing via Wallet...</Button.Label>
                        ) : (
                          <View className="flex-row items-center gap-1.5">
                            <Button.Label>Reclaim</Button.Label>
                            <ButtonAnimatedSol decimals={4} value={reclaimableSol} />
                          </View>
                        )}
                      </Button>
                    </Card>

                    <Card className="gap-2 p-4">
                      <Text className="text-xs font-bold text-foreground">CoinGecko Dust Classification</Text>
                      <Text className="font-normal text-xs text-muted">
                        {`${evaluation.deadDustHoldings.length} dead dust (<$500 liq) · ${evaluation.salvageableDustHoldings.length} salvageable micro-bags`}
                      </Text>
                    </Card>

                    <View className="gap-2">
                      <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                        Empty Token Accounts
                      </Text>
                      {emptyAccounts.slice(0, 8).map((item) => (
                        <Card className="flex-row items-center justify-between p-3" key={item.address}>
                          <View className="gap-0.5">
                            <Text className="text-xs font-semibold text-foreground">{ellipsify(item.address)}</Text>
                            <Text className="font-normal text-[11px] text-muted">{`Mint: ${ellipsify(item.mint)}`}</Text>
                          </View>
                          <Chip color="default" size="sm" variant="soft">
                            <Chip.Label>{item.isToken2022 ? 'Token-2022' : 'SPL'}</Chip.Label>
                          </Chip>
                        </Card>
                      ))}
                      {emptyAccounts.length > 8 ? (
                        <Text className="text-center text-xs text-muted">
                          {`+${emptyAccounts.length - 8} more empty accounts included in batch`}
                        </Text>
                      ) : null}
                    </View>
                  </>
                ) : (
                  <Card className="gap-3 p-4">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-base font-bold text-foreground">Wallet Spotless</Text>
                      <Chip color="success" size="sm" variant="soft">
                        <Chip.Label>0 Empty ATAs</Chip.Label>
                      </Chip>
                    </View>
                    <Text className="font-normal text-xs leading-relaxed text-muted">
                      No trapped SOL rent right now. Keep your streak alive with a lightweight onchain Daily Check-In
                      Memo tx.
                    </Text>
                    <Button isDisabled={isSubmittingTx} onPress={onDailyCheckIn} size="md">
                      <Button.Label>{isSubmittingTx ? 'Signing...' : 'Daily Caretaker Check-In'}</Button.Label>
                    </Button>
                  </Card>
                )}
              </View>
            ) : (
              <View className="gap-3.5 pb-2">
                {/* Fear & Greed Pulse */}
                <Card className="gap-2.5 p-4">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-bold text-foreground">CoinGecko Market Pulse</Text>
                    {fearAndGreed ? (
                      <Chip
                        color={fearAndGreed.value <= 25 ? 'danger' : fearAndGreed.value >= 70 ? 'warning' : 'success'}
                        size="sm"
                        variant="soft"
                      >
                        <Chip.Label>{`${fearAndGreed.value} · ${fearAndGreed.label}`}</Chip.Label>
                      </Chip>
                    ) : null}
                  </View>

                  {fgTakeaway ? (
                    <View className="gap-0.5 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-900">
                      <Text className="text-xs font-bold text-foreground">{fgTakeaway.headline}</Text>
                      <Text className="font-normal text-xs leading-relaxed text-muted">{fgTakeaway.subtext}</Text>
                    </View>
                  ) : (
                    <Text className="font-normal text-xs text-muted">Loading live Fear &amp; Greed sentiment...</Text>
                  )}
                </Card>

                {/* Detailed Wallet Overview */}
                <Card className="gap-3 p-4">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-bold text-foreground">Detailed Wallet Overview</Text>
                    <Chip color={evaluation.score >= 60 ? 'success' : 'danger'} size="sm" variant="soft">
                      <Chip.Label>{`Health ${evaluation.score}/100`}</Chip.Label>
                    </Chip>
                  </View>

                  <View className="flex-row gap-2">
                    <View className="flex-1 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-900">
                      <Text className="text-[11px] font-medium text-muted">Portfolio Value</Text>
                      <AnimatedUsd className="mt-0.5 text-base font-extrabold text-foreground" value={totalUsd} />
                      <AnimatedUsd
                        className="text-xs font-semibold"
                        signed
                        style={{ color: unrealizedPnl >= 0 ? '#10B981' : '#EF4444' }}
                        value={unrealizedPnl}
                      />
                    </View>
                    <View className="flex-1 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-900">
                      <Text className="text-[11px] font-medium text-muted">Pool Safety</Text>
                      <Text className="mt-0.5 text-base font-extrabold text-foreground">
                        {poolSafetyPct !== null ? `${poolSafetyPct}%` : '—'}
                      </Text>
                      <Text className="text-xs font-semibold text-muted">
                        {`${evaluation.thinLiquidityHoldings.length} thin · ${evaluation.deadDustHoldings.length} dead dust`}
                      </Text>
                    </View>
                  </View>

                  {evaluation.flags.length > 0 ? (
                    <View className="gap-1.5">
                      {evaluation.flags.map((flag) => (
                        <View
                          className="flex-row items-center justify-between gap-2 rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900"
                          key={flag.code}
                        >
                          <View className="flex-1">
                            <Text className="text-xs font-bold text-foreground">{flag.label}</Text>
                            <Text className="font-normal text-[11px] text-muted">{flag.detail}</Text>
                          </View>
                          <Chip
                            color={flag.impact <= -20 ? 'danger' : flag.impact < 0 ? 'warning' : 'accent'}
                            size="sm"
                            variant="soft"
                          >
                            <Chip.Label>{flag.impact < 0 ? `${flag.impact} pts` : 'Action'}</Chip.Label>
                          </Chip>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text className="font-normal text-xs text-muted">
                      No liquidity, concentration, or drawdown warnings detected.
                    </Text>
                  )}

                  {emptyCount > 0 ? (
                    <Button onPress={() => onSwitchMode('rent')} size="sm" variant="outline">
                      <Button.Label>{`Sweep ${reclaimableSol.toFixed(4)} SOL Trapped Rent`}</Button.Label>
                    </Button>
                  ) : null}
                </Card>

                {/* Top Trending Pools Preview */}
                {trendingPools.length > 0 ? (
                  <Card className="gap-2.5 p-4">
                    <Text className="text-sm font-bold text-foreground">Top Solana Trending Pools</Text>
                    {trendingPools.slice(0, 3).map((pool) => {
                      const safety = classifyTrenchMover(pool)
                      const isPos = pool.priceChange24h >= 0
                      return (
                        <Pressable
                          className="flex-row items-center justify-between gap-2 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-900"
                          key={pool.poolAddress}
                          onPress={() => {
                            if (pool.baseTokenMint) {
                              onClose()
                              onInspectPoolMint(pool.baseTokenMint)
                            }
                          }}
                        >
                          <View className="flex-1 gap-0.5">
                            <Text className="text-xs font-bold text-foreground" numberOfLines={1}>
                              {pool.baseTokenSymbol ?? pool.name}
                            </Text>
                            <Text className="font-normal text-[11px] text-muted">
                              {`${formatLiquidityUsd(pool.liquidityUsd)} liq · ${safety.badge}`}
                            </Text>
                          </View>
                          <View className="items-end">
                            <AnimatedPercent
                              className="text-xs font-bold"
                              decimals={1}
                              signed
                              style={{ color: isPos ? '#10B981' : '#EF4444' }}
                              value={pool.priceChange24h}
                            />
                            <AnimatedNumber
                              className="text-[11px] text-muted"
                              format={{ style: 'currency', currency: 'USD', maximumFractionDigits: 4 }}
                              value={pool.priceUsd}
                            />
                          </View>
                        </Pressable>
                      )
                    })}
                  </Card>
                ) : null}

                {/* Deep-link shortcuts */}
                <View className="flex-row gap-2">
                  <Button
                    className="flex-1"
                    onPress={() => {
                      onClose()
                      onOpenPortfolio()
                    }}
                    size="sm"
                    variant="outline"
                  >
                    <Button.Label>Portfolio Health</Button.Label>
                  </Button>
                  <Button
                    className="flex-1"
                    onPress={() => {
                      onClose()
                      onOpenInsights()
                    }}
                    size="sm"
                    variant="primary"
                  >
                    <Button.Label>Open Insights</Button.Label>
                  </Button>
                </View>
              </View>
            )}

            <View className="pt-2">
              <CoinGeckoAttribution size="sm" />
            </View>
          </ScrollView>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}
