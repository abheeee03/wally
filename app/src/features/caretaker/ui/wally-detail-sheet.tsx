import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { CloseButton } from 'heroui-native/close-button'
import { Spinner } from 'heroui-native/spinner'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { useCSSVariable } from 'uniwind'

import {
  AnimatedNumber,
  AnimatedPercent,
  AnimatedSol,
  AnimatedUsd,
  ButtonAnimatedSol,
} from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { DuotoneCompassIcon, DuotoneInstantIcon } from '@/components/icons/duotone'
import { classifyTrenchMover } from '@/features/caretaker/insights-engine'
import type { HealthEvaluation, RentScanResult } from '@/features/caretaker/types'
import { getFearGreedBand, pickWallyLine, WALLY_DIALOGUE } from '@/features/caretaker/wally-dialogue'
import { chunkRentAccounts } from '@/features/rent/build-close-tx'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import type { MarketPulseResponse, WalletSummaryResponse } from '@/services/proxy-client'

export type WallyDetailSheetMode = 'rent' | 'market_pulse'

const OPEN_DURATION_MS = 260
const CLOSE_DURATION_MS = 210
const DISMISS_DISTANCE_PX = 90
const DISMISS_VELOCITY_Y = 650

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
  const { height: screenHeight } = useWindowDimensions()
  const [foregroundColor, mutedColor, overlayColor, surfaceSecondaryColor, tintColor] = useCSSVariable([
    '--foreground',
    '--muted',
    '--overlay',
    '--surface-secondary',
    '--accent',
  ]) as [string, string, string, string, string]

  const isOpen = Boolean(mode)
  const wasOpenRef = useRef(false)
  const isClosing = useSharedValue(false)
  const translateY = useSharedValue(screenHeight)
  const backdropOpacity = useSharedValue(0)

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true
      isClosing.set(false)
      translateY.set(screenHeight)
      backdropOpacity.set(0)
      backdropOpacity.set(withTiming(1, { duration: OPEN_DURATION_MS }))
      translateY.set(
        withTiming(0, {
          duration: OPEN_DURATION_MS,
          easing: Easing.out(Easing.cubic),
        }),
      )
    } else if (!isOpen) {
      wasOpenRef.current = false
      isClosing.set(false)
    }
  }, [backdropOpacity, isClosing, isOpen, screenHeight, translateY])

  const handleRequestClose = useCallback(() => {
    if (isClosing.get()) return
    isClosing.set(true)
    backdropOpacity.set(withTiming(0, { duration: CLOSE_DURATION_MS }))
    translateY.set(
      withTiming(screenHeight, { duration: CLOSE_DURATION_MS, easing: Easing.in(Easing.cubic) }, (finished) => {
        'worklet'
        if (finished) {
          scheduleOnRN(onClose)
        }
      }),
    )
  }, [backdropOpacity, isClosing, onClose, screenHeight, translateY])

  const handleImmediateAction = useCallback(
    (action: () => void) => {
      onClose()
      action()
    },
    [onClose],
  )

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([6, 9999])
        .onUpdate((event) => {
          if (isClosing.get()) return
          const clamped = Math.max(0, event.translationY)
          translateY.set(clamped)
          backdropOpacity.set(Math.max(0, 1 - clamped / Math.max(240, screenHeight * 0.45)))
        })
        .onEnd((event) => {
          if (isClosing.get()) return
          if (event.translationY > DISMISS_DISTANCE_PX || event.velocityY > DISMISS_VELOCITY_Y) {
            scheduleOnRN(handleRequestClose)
          } else {
            backdropOpacity.set(withTiming(1, { duration: 180 }))
            translateY.set(
              withSpring(0, {
                damping: 26,
                stiffness: 320,
                overshootClamping: true,
              }),
            )
          }
        }),
    [backdropOpacity, handleRequestClose, isClosing, screenHeight, translateY],
  )

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
  }))

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }))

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

  if (!mode) {
    return null
  }

  return (
    <Modal
      animationType="none"
      navigationBarTranslucent
      onRequestClose={handleRequestClose}
      statusBarTranslucent
      transparent
      visible={isOpen}
    >
      <GestureHandlerRootView style={styles.modalRoot}>
        {/* Animated Backdrop */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable
            accessibilityLabel="Close bottom sheet"
            accessibilityRole="button"
            onPress={handleRequestClose}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>

        {/* Bottom-anchored Sheet */}
        <Animated.View
          style={[
            styles.sheetContainer,
            sheetAnimatedStyle,
            {
              backgroundColor: overlayColor || (isDark ? '#232325' : '#FFFFFF'),
              maxHeight: Math.round(screenHeight * 0.86),
              paddingBottom: Math.max(24, insets.bottom + 14),
            },
          ]}
        >
          {/* Swipe-to-dismiss Grabber + Header */}
          <GestureDetector gesture={panGesture}>
            <View>
              <View className="mb-3 items-center pt-1">
                <View className="h-1.5 w-11 rounded-full bg-neutral-300 dark:bg-neutral-700" />
              </View>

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
                    <Text className="text-lg font-extrabold" style={{ color: foregroundColor }}>
                      {mode === 'rent' ? 'SOL Rent Sweeper' : 'Market Pulse & Overview'}
                    </Text>
                    <Text className="text-xs" style={{ color: mutedColor }}>
                      {mode === 'rent'
                        ? 'Close zero-balance token accounts safely via Seed Vault'
                        : 'Live CoinGecko sentiment, wallet vitals & trending depth'}
                    </Text>
                  </View>
                </View>
                <CloseButton onPress={handleRequestClose} />
              </View>
            </View>
          </GestureDetector>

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

          <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={styles.scrollArea}>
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
                    <Button onPress={() => handleImmediateAction(onConnectWallet)} size="md">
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
                              handleImmediateAction(() => onInspectPoolMint(pool.baseTokenMint!))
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
                    onPress={() => handleImmediateAction(onOpenPortfolio)}
                    size="sm"
                    variant="outline"
                  >
                    <Button.Label>Portfolio Health</Button.Label>
                  </Button>
                  <Button
                    className="flex-1"
                    onPress={() => handleImmediateAction(onOpenInsights)}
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
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  sheetContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    width: '100%',
  },
  scrollArea: {
    flexShrink: 1,
  },
})
