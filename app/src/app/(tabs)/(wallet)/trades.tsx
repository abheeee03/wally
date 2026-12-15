import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { SkeletonGroup } from 'heroui-native/skeleton-group'
import { useToast } from 'heroui-native/toast'
import { useMemo, useState } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { useCSSVariable, useUniwind } from 'uniwind'

import { AnimatedPercent, AnimatedUsd } from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { DuotoneDownloadIcon, DuotoneNextIcon, DuotoneRemoveIcon } from '@/components/icons/duotone'
import { useWalletSummary, useWalletTrades } from '@/features/caretaker/data-access/use-wally-data'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS, setDemoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { classifyHoldingTier } from '@/features/caretaker/health-engine'
import {
  triggerChipHaptic,
  triggerMoodHaptic,
  triggerTapHaptic,
  useWallyAudio,
} from '@/features/caretaker/lib/feedback'
import { TokenAuditModal } from '@/features/caretaker/ui/token-audit-modal'
import { Wally3DView } from '@/features/caretaker/ui/wally-3d-view'
import { SkyGradientBackdrop } from '@/features/caretaker/ui/wally-hero-backdrop'
import { pickReactionAnimation, type WallyAnimationName } from '@/features/caretaker/wally-animation'
import {
  buildTradeDnaReport,
  evaluateActivePosition,
  evaluateTradeOutcome,
  type TradeSfx,
  type WallyReactionProfile,
} from '@/features/trades/trade-analytics-engine'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import type { NormalizedWalletTrade, TokenPnlItem, WalletHolding } from '@/services/proxy-client'

type DeskTab = 'bags' | 'tape' | 'dna'
type BagsSort = 'gainers' | 'losers' | 'largest' | 'thin'
type TapeWindow = '24h' | '7d' | '30d'
type TapeSide = 'all' | 'buy' | 'sell'

function BackArrowIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Path d="M15.5 19l-7-7 7-7" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} />
    </Svg>
  )
}

function formatCompactUsd(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${value.toFixed(2)}`
}

function formatAmount(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0'
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}K`
  if (Math.abs(value) >= 1) return value.toFixed(2)
  return value.toFixed(4)
}

function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return 'recent'
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return `${Math.floor(diffHr / 24)}d ago`
}

function getWindowRange(windowKind: TapeWindow): { from: string; to: string } | null {
  if (windowKind === '7d') return null
  const now = new Date()
  const hours = windowKind === '24h' ? 24 : 30 * 24
  const start = new Date(now.getTime() - hours * 60 * 60 * 1000)
  return {
    from: start.toISOString().slice(0, 16),
    to: now.toISOString().slice(0, 16),
  }
}

export default function MyTradesScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { account } = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const { toast } = useToast()
  const { playCelebrateSound, playChirpSound, playTapSound } = useWallyAudio()

  const [pageBgColor, primaryColor, surfaceSecondaryColor, borderColor, foregroundColor, mutedColor, accentColor] =
    useCSSVariable([
      '--background',
      '--surface',
      '--surface-secondary',
      '--border',
      '--foreground',
      '--muted',
      '--accent',
    ]) as [string, string, string, string, string, string, string]

  const connectedAddress = account ? String(account.address) : null
  const readAddress = connectedAddress ?? (isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : null)

  const [activeTab, setActiveTab] = useState<DeskTab>('tape')
  const [bagsSort, setBagsSort] = useState<BagsSort>('largest')
  const [tapeWindow, setTapeWindow] = useState<TapeWindow>('7d')
  const [tapeSide, setTapeSide] = useState<TapeSide>('all')
  const [tokenFilterMint, setTokenFilterMint] = useState<string | null>(null)
  const [includeAnomalous, setIncludeAnomalous] = useState(false)

  const [selectedHoldingMint, setSelectedHoldingMint] = useState<string | null>(null)
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null)
  const [angleIndex, setAngleIndex] = useState(0)
  const [focusOverride, setFocusOverride] = useState<WallyReactionProfile | null>(null)
  const [oneShotTrigger, setOneShotTrigger] = useState<{ name: WallyAnimationName; nonce: number } | null>(null)
  const [auditMint, setAuditMint] = useState<string | null>(null)

  const dateRange = useMemo(() => getWindowRange(tapeWindow), [tapeWindow])

  const walletSummaryQuery = useWalletSummary(readAddress)
  const walletTradesQuery = useWalletTrades(readAddress, {
    token: tokenFilterMint,
    from: dateRange?.from ?? null,
    to: dateRange?.to ?? null,
    perPage: 50,
    includeAnomalous,
  })

  const allTrades = useMemo(
    () => walletTradesQuery.data?.pages.flatMap((page) => page.trades) ?? [],
    [walletTradesQuery.data],
  )

  const filteredTrades = useMemo(() => {
    if (tapeSide === 'all') return allTrades
    return allTrades.filter((t) => t.kind === tapeSide)
  }, [allTrades, tapeSide])

  const dnaReport = useMemo(
    () => buildTradeDnaReport(allTrades, walletSummaryQuery.data ?? null),
    [allTrades, walletSummaryQuery.data],
  )

  const pnlByMint = useMemo(() => {
    const map = new Map<string, TokenPnlItem>()
    for (const item of walletSummaryQuery.data?.tokenPnl ?? []) {
      map.set(item.mint, item)
    }
    return map
  }, [walletSummaryQuery.data?.tokenPnl])

  const sortedHoldings = useMemo(() => {
    const holdings = [...(walletSummaryQuery.data?.holdings ?? [])]
    if (bagsSort === 'gainers') {
      return holdings.sort((a, b) => {
        const aPct = evaluateActivePosition(a, pnlByMint.get(a.mint)).unrealizedPct
        const bPct = evaluateActivePosition(b, pnlByMint.get(b.mint)).unrealizedPct
        return bPct - aPct
      })
    }
    if (bagsSort === 'losers') {
      return holdings.sort((a, b) => {
        const aPct = evaluateActivePosition(a, pnlByMint.get(a.mint)).unrealizedPct
        const bPct = evaluateActivePosition(b, pnlByMint.get(b.mint)).unrealizedPct
        return aPct - bPct
      })
    }
    if (bagsSort === 'thin') {
      return holdings.sort((a, b) => a.liquidityUsd - b.liquidityUsd)
    }
    return holdings.sort((a, b) => b.valueUsd - a.valueUsd)
  }, [walletSummaryQuery.data?.holdings, bagsSort, pnlByMint])

  const activeProfile: WallyReactionProfile = focusOverride ?? dnaReport
  const activeHeadline = activeProfile.headline
  const activeSubtext = activeProfile.angles[angleIndex % 3] ?? activeProfile.roastLine

  function playReactionSfx(sfx: TradeSfx) {
    if (sfx === 'celebrate') {
      playCelebrateSound()
    } else if (sfx === 'chirp' || sfx === 'alert') {
      playChirpSound()
    } else {
      playTapSound()
    }
  }

  function applyWallyProfile(profile: WallyReactionProfile) {
    setFocusOverride(profile)
    setAngleIndex(0)
    setOneShotTrigger((prev) => ({ name: profile.animationPreset, nonce: (prev?.nonce ?? 0) + 1 }))
    triggerMoodHaptic(profile.mood)
    playReactionSfx(profile.sfx)
  }

  function handleTapWally() {
    const nextAngle = (angleIndex + 1) % 3
    setAngleIndex(nextAngle)
    setOneShotTrigger((prev) => {
      const nextNonce = (prev?.nonce ?? 0) + 1
      return { name: pickReactionAnimation(nextNonce), nonce: nextNonce }
    })
    triggerTapHaptic()
    playTapSound()
  }

  function handleSelectHolding(holding: WalletHolding) {
    if (selectedHoldingMint === holding.mint) {
      setSelectedHoldingMint(null)
      setFocusOverride(null)
      triggerChipHaptic()
      return
    }
    setSelectedHoldingMint(holding.mint)
    setSelectedTradeId(null)
    const evalPos = evaluateActivePosition(holding, pnlByMint.get(holding.mint))
    applyWallyProfile(evalPos)
  }

  function handleSelectTrade(trade: NormalizedWalletTrade) {
    if (selectedTradeId === trade.id) {
      setSelectedTradeId(null)
      setFocusOverride(null)
      triggerChipHaptic()
      return
    }
    setSelectedTradeId(trade.id)
    setSelectedHoldingMint(null)
    const outcome = evaluateTradeOutcome(trade)
    applyWallyProfile(outcome)
  }

  function handleCopyPool(poolAddress: string) {
    if (!poolAddress) return
    triggerChipHaptic()
    void Share.share({ message: poolAddress }).catch(() => {})
    toast.show({
      description: ellipsify(poolAddress),
      label: 'Pool Address Shared',
      placement: 'bottom',
      variant: 'default',
    })
  }

  function handleRefreshAll() {
    triggerChipHaptic()
    void walletSummaryQuery.refetch()
    void walletTradesQuery.refetch()
  }

  const totalVolumeUsd = dnaReport.buyVolumeUsd + dnaReport.sellVolumeUsd
  const realizedPnlUsd = walletSummaryQuery.data?.realizedPnlUsd ?? 0
  const unrealizedPnlUsd = walletSummaryQuery.data?.unrealizedPnlUsd ?? 0
  const buySharePct = totalVolumeUsd > 0 ? Math.round((dnaReport.buyVolumeUsd / totalVolumeUsd) * 100) : 50

  const cardSurface = {
    backgroundColor: primaryColor,
    borderColor: isDark ? borderColor : '#FFFFFF',
  }

  const isLoadingTrades = Boolean(readAddress) && walletTradesQuery.isLoading
  const isRefreshing = walletSummaryQuery.isFetching || walletTradesQuery.isFetching

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ paddingBottom: insets.bottom + 36, backgroundColor: pageBgColor }}
      refreshControl={<RefreshControl refreshing={isRefreshing && !isLoadingTrades} onRefresh={handleRefreshAll} />}
      showsVerticalScrollIndicator={false}
      style={{ backgroundColor: pageBgColor }}
    >
      {/* Stripped-Down Interactive Wally Header */}
      <View className="relative pb-3" style={{ paddingTop: insets.top + 8 }}>
        <SkyGradientBackdrop isDark={isDark} mood={activeProfile.mood} />

        {/* Top Bar */}
        <View className="flex-row items-center justify-between px-4 pb-1">
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            className="h-9 w-9 items-center justify-center rounded-full"
            onPress={() => {
              triggerChipHaptic()
              router.back()
            }}
            style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.72)' }}
          >
            <BackArrowIcon color={foregroundColor} />
          </Pressable>

          <View className="items-center">
            <Text className="text-base font-extrabold" style={{ color: foregroundColor }}>
              My Trades
            </Text>
            <Text className="text-[11px] font-semibold" style={{ color: mutedColor }}>
              {readAddress
                ? isDemoEnabled && !connectedAddress
                  ? 'Demo Trench Wallet'
                  : ellipsify(readAddress)
                : 'No Wallet'}
            </Text>
          </View>

          <Pressable
            accessibilityLabel="Refresh trades"
            accessibilityRole="button"
            className="h-9 w-9 items-center justify-center rounded-full"
            onPress={handleRefreshAll}
            style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.72)' }}
          >
            <DuotoneDownloadIcon color={foregroundColor} size={18} />
          </Pressable>
        </View>

        {/* Commentary Readout */}
        <View className="mx-4 mt-1 rounded-2xl px-4 py-3" style={{ backgroundColor: primaryColor }}>
          <View className="flex-row items-center justify-between gap-2">
            <Chip
              color={
                activeProfile.mood === 'celebrating'
                  ? 'success'
                  : activeProfile.mood === 'worried'
                    ? 'danger'
                    : 'accent'
              }
              size="sm"
              variant="soft"
            >
              <Chip.Label>{focusOverride ? `Angle ${(angleIndex % 3) + 1}/3` : dnaReport.archetype}</Chip.Label>
            </Chip>
            {focusOverride ? (
              <Pressable
                hitSlop={8}
                onPress={() => {
                  setFocusOverride(null)
                  setSelectedHoldingMint(null)
                  setSelectedTradeId(null)
                }}
              >
                <Text className="text-xs font-semibold" style={{ color: accentColor }}>
                  Reset
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Text className="mt-1.5 text-base font-extrabold leading-snug" style={{ color: foregroundColor }}>
            {activeHeadline}
          </Text>
          <Text className="mt-1 text-xs font-medium leading-relaxed" style={{ color: mutedColor }}>
            {activeSubtext}
          </Text>
        </View>

        {/* Compact Existing Wally3DView */}
        <Wally3DView
          animationName="Wally_Idle"
          cameraZ={4.1}
          enableMotionReactions={false}
          height={215}
          mood={activeProfile.mood}
          oneShotTrigger={oneShotTrigger}
          onPressWally={handleTapWally}
          showDebugChips={false}
          transparentBackground
        />

        {/* 4-Tile Scoreboard */}
        <View className="px-4" style={{ gap: 8 }}>
          <View className="flex-row" style={{ gap: 8 }}>
            <Card className="flex-1 p-3" style={[styles.scoreTile, cardSurface]}>
              <Text className="text-[11px] font-semibold" style={{ color: mutedColor }}>
                Realized PnL
              </Text>
              <AnimatedUsd
                className="mt-1 text-lg font-extrabold"
                compact
                signed
                style={{ color: realizedPnlUsd >= 0 ? '#10B981' : '#EF4444' }}
                value={realizedPnlUsd}
              />
            </Card>
            <Card className="flex-1 p-3" style={[styles.scoreTile, cardSurface]}>
              <Text className="text-[11px] font-semibold" style={{ color: mutedColor }}>
                Unrealized PnL
              </Text>
              <AnimatedUsd
                className="mt-1 text-lg font-extrabold"
                compact
                signed
                style={{ color: unrealizedPnlUsd >= 0 ? '#10B981' : '#EF4444' }}
                value={unrealizedPnlUsd}
              />
            </Card>
          </View>
          <View className="flex-row" style={{ gap: 8 }}>
            <Card className="flex-1 p-3" style={[styles.scoreTile, cardSurface]}>
              <Text className="text-[11px] font-semibold" style={{ color: mutedColor }}>
                Win Rate
              </Text>
              <AnimatedPercent
                className="mt-1 text-lg font-extrabold text-neutral-900 dark:text-white"
                decimals={0}
                value={dnaReport.winRatePct}
              />
            </Card>
            <Card className="flex-1 p-3" style={[styles.scoreTile, cardSurface]}>
              <Text className="text-[11px] font-semibold" style={{ color: mutedColor }}>
                {`${dnaReport.totalSwaps} Swaps Vol`}
              </Text>
              <AnimatedUsd
                className="mt-1 text-lg font-extrabold text-neutral-900 dark:text-white"
                compact
                value={totalVolumeUsd}
              />
            </Card>
          </View>
        </View>
      </View>

      {/* 3-Tab Segmented Deck */}
      <View className="px-4 pt-2" style={{ gap: 14 }}>
        <View
          className="flex-row rounded-2xl p-1"
          style={{ backgroundColor: isDark ? surfaceSecondaryColor : '#E2E8F0' }}
        >
          {(
            [
              { key: 'bags', label: 'Active Bags' },
              { key: 'tape', label: 'Swap Tape' },
              { key: 'dna', label: 'Trade DNA' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                className="flex-1 items-center rounded-xl py-2"
                onPress={() => {
                  triggerChipHaptic()
                  setActiveTab(tab.key)
                }}
                style={{
                  backgroundColor: active ? primaryColor : 'transparent',
                }}
              >
                <Text className="text-xs font-bold" style={{ color: active ? foregroundColor : mutedColor }}>
                  {tab.label}
                </Text>
              </Pressable>
            )
          })}
        </View>

        {/* Empty / No-Wallet State */}
        {!readAddress || (!isLoadingTrades && allTrades.length === 0 && activeTab !== 'bags') ? (
          <Card className="items-center gap-3 p-5" style={[styles.deckCard, cardSurface]}>
            <Text className="text-center text-base font-extrabold" style={{ color: foregroundColor }}>
              {!readAddress ? 'Connect a Wallet to Inspect Trades' : 'No Indexed Solana Swaps Found'}
            </Text>
            <Text className="text-center text-xs leading-relaxed" style={{ color: mutedColor }}>
              Preview the live Demo Trench Wallet to watch Wally dissect real Raydium, Meteora, and PumpSwap swaps.
            </Text>
            <Button
              onPress={() => {
                triggerChipHaptic()
                setDemoWalletEnabled(true)
              }}
              size="md"
            >
              <Button.Label>Preview Live Trench Trades</Button.Label>
            </Button>
          </Card>
        ) : null}

        {/* TAB 1: ACTIVE BAGS */}
        {activeTab === 'bags' ? (
          <View style={{ gap: 10 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2">
                {(
                  [
                    { key: 'largest', label: 'Largest' },
                    { key: 'gainers', label: 'Top Gainers' },
                    { key: 'losers', label: 'Top Losers' },
                    { key: 'thin', label: 'Thin Risk' },
                  ] as const
                ).map((s) => (
                  <Button
                    key={s.key}
                    onPress={() => {
                      triggerChipHaptic()
                      setBagsSort(s.key)
                    }}
                    size="sm"
                    variant={bagsSort === s.key ? 'primary' : 'outline'}
                  >
                    <Button.Label>{s.label}</Button.Label>
                  </Button>
                ))}
              </View>
            </ScrollView>

            {sortedHoldings.map((holding) => {
              const pnl = pnlByMint.get(holding.mint)
              const posEval = evaluateActivePosition(holding, pnl)
              const tier = classifyHoldingTier(holding)
              const isExpanded = selectedHoldingMint === holding.mint
              const depthLabel =
                tier === 'dead_dust' ? 'Dead Dust' : holding.liquidityUsd < 50_000 ? 'Thin <$50K' : 'Deep'

              return (
                <Pressable key={holding.mint} onPress={() => handleSelectHolding(holding)}>
                  <Card className="gap-2.5 p-4" style={[styles.deckCard, cardSurface]}>
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="flex-1">
                        <Text className="text-base font-extrabold" style={{ color: foregroundColor }}>
                          {holding.symbol}
                        </Text>
                        <Text className="text-xs font-medium" style={{ color: mutedColor }}>
                          {`${formatAmount(holding.balance)} · ${formatCompactUsd(holding.valueUsd)}`}
                        </Text>
                      </View>
                      <View className="items-end gap-1">
                        <Chip
                          color={
                            posEval.tag === 'Sniper'
                              ? 'success'
                              : posEval.tag === 'Thin Trap' || posEval.tag === 'Heavy Bag'
                                ? 'danger'
                                : posEval.tag === 'Protect Gains'
                                  ? 'warning'
                                  : 'default'
                          }
                          size="sm"
                          variant="soft"
                        >
                          <Chip.Label>{posEval.tag}</Chip.Label>
                        </Chip>
                        <Text className="text-[11px] font-semibold" style={{ color: mutedColor }}>
                          {depthLabel}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-row items-center justify-between">
                      <Text className="text-xs font-semibold" style={{ color: mutedColor }}>
                        {`Unrealized: ${posEval.unrealizedUsd >= 0 ? '+' : '-'}${formatCompactUsd(Math.abs(posEval.unrealizedUsd))}`}
                      </Text>
                      <Text className="text-xs font-semibold" style={{ color: mutedColor }}>
                        {`Realized: ${posEval.realizedUsd >= 0 ? '+' : '-'}${formatCompactUsd(Math.abs(posEval.realizedUsd))}`}
                      </Text>
                    </View>

                    {isExpanded ? (
                      <View
                        className="mt-1 flex-row flex-wrap gap-2 border-t pt-2.5"
                        style={{ borderTopColor: borderColor }}
                      >
                        <Button onPress={() => setAuditMint(holding.mint)} size="sm" variant="outline">
                          <Button.Label>Audit Token</Button.Label>
                        </Button>
                        <Button
                          onPress={() => {
                            triggerChipHaptic()
                            setTokenFilterMint(holding.mint)
                            setActiveTab('tape')
                          }}
                          size="sm"
                          variant="outline"
                        >
                          <Button.Label>Filter Swaps</Button.Label>
                        </Button>
                        <Button
                          onPress={() => void Linking.openURL(`https://solscan.io/token/${holding.mint}`)}
                          size="sm"
                          variant="ghost"
                        >
                          <Button.Label>Solscan</Button.Label>
                        </Button>
                      </View>
                    ) : null}
                  </Card>
                </Pressable>
              )
            })}
          </View>
        ) : null}

        {/* TAB 2: SWAP TAPE */}
        {activeTab === 'tape' ? (
          <View style={{ gap: 10 }}>
            {/* Window + Side + Anomalous Filters */}
            <View className="flex-row flex-wrap items-center gap-2">
              {(['24h', '7d', '30d'] as const).map((w) => (
                <Button
                  key={w}
                  onPress={() => {
                    triggerChipHaptic()
                    setTapeWindow(w)
                  }}
                  size="sm"
                  variant={tapeWindow === w ? 'primary' : 'outline'}
                >
                  <Button.Label>{w}</Button.Label>
                </Button>
              ))}
              {(['all', 'buy', 'sell'] as const).map((s) => (
                <Button
                  key={s}
                  onPress={() => {
                    triggerChipHaptic()
                    setTapeSide(s)
                  }}
                  size="sm"
                  variant={tapeSide === s ? 'secondary' : 'ghost'}
                >
                  <Button.Label>{s === 'all' ? 'All' : s === 'buy' ? 'Buys' : 'Sells'}</Button.Label>
                </Button>
              ))}
              <Button
                onPress={() => {
                  triggerChipHaptic()
                  setIncludeAnomalous((prev) => !prev)
                }}
                size="sm"
                variant={includeAnomalous ? 'primary' : 'outline'}
              >
                <Button.Label>Anomalous</Button.Label>
              </Button>
            </View>

            {tokenFilterMint ? (
              <View className="flex-row items-center">
                <Pressable
                  className="flex-row items-center gap-1.5 rounded-full px-3 py-1"
                  onPress={() => setTokenFilterMint(null)}
                  style={{ backgroundColor: isDark ? surfaceSecondaryColor : '#E2E8F0' }}
                >
                  <Text className="text-xs font-bold" style={{ color: foregroundColor }}>
                    {`Token: ${ellipsify(tokenFilterMint)}`}
                  </Text>
                  <DuotoneRemoveIcon color={mutedColor} size={14} />
                </Pressable>
              </View>
            ) : null}

            {isLoadingTrades ? (
              <Card className="gap-3 p-4" style={[styles.deckCard, cardSurface]}>
                <SkeletonGroup className="gap-3" isLoading variant="shimmer">
                  <SkeletonGroup.Item className="h-14 w-full rounded-xl" />
                  <SkeletonGroup.Item className="h-14 w-full rounded-xl" />
                  <SkeletonGroup.Item className="h-14 w-full rounded-xl" />
                </SkeletonGroup>
              </Card>
            ) : (
              filteredTrades.map((trade) => {
                const outcome = evaluateTradeOutcome(trade)
                const isTilt = dnaReport.tiltClusters.clusterTradeIds.has(trade.id)
                const isExpanded = selectedTradeId === trade.id
                const execPrice = outcome.primaryLeg.executionPriceUsd
                const spotPrice = outcome.primaryLeg.currentPriceUsd
                const maxPrice = Math.max(execPrice ?? 0, spotPrice ?? 0, 0.000001)
                const execRatio = execPrice ? Math.min(100, Math.round((execPrice / maxPrice) * 100)) : 50
                const spotRatio = spotPrice ? Math.min(100, Math.round((spotPrice / maxPrice) * 100)) : 50

                return (
                  <Pressable key={trade.id} onPress={() => handleSelectTrade(trade)}>
                    <Card className="gap-2.5 p-4" style={[styles.deckCard, cardSurface]}>
                      <View className="flex-row items-center justify-between gap-2">
                        <View className="flex-row items-center gap-1.5">
                          <Chip color={trade.kind === 'buy' ? 'success' : 'danger'} size="sm" variant="soft">
                            <Chip.Label>{trade.kind.toUpperCase()}</Chip.Label>
                          </Chip>
                          <Chip size="sm" variant="soft">
                            <Chip.Label>{trade.dex}</Chip.Label>
                          </Chip>
                          {isTilt ? (
                            <Chip color="warning" size="sm" variant="soft">
                              <Chip.Label>Tilt Cluster</Chip.Label>
                            </Chip>
                          ) : null}
                        </View>
                        <Text className="text-[11px] font-semibold" style={{ color: mutedColor }}>
                          {formatRelativeTime(trade.timestamp)}
                        </Text>
                      </View>

                      <View className="flex-row items-center justify-between gap-2">
                        <Text
                          className="flex-1 text-sm font-extrabold"
                          numberOfLines={1}
                          style={{ color: foregroundColor }}
                        >
                          {`${formatAmount(trade.fromToken.amount)} ${trade.fromToken.symbol} → ${formatAmount(trade.toToken.amount)} ${trade.toToken.symbol}`}
                        </Text>
                        <Text className="text-sm font-bold" style={{ color: foregroundColor }}>
                          {formatCompactUsd(trade.volumeUsd)}
                        </Text>
                      </View>

                      <View className="flex-row items-center justify-between">
                        <Chip
                          color={
                            outcome.verdict === 'sniper_entry' || outcome.verdict === 'dodged_rug'
                              ? 'success'
                              : outcome.verdict === 'underwater' || outcome.verdict === 'paper_hands'
                                ? 'danger'
                                : outcome.verdict === 'thin_ape'
                                  ? 'warning'
                                  : 'default'
                          }
                          size="sm"
                          variant="soft"
                        >
                          <Chip.Label>
                            {outcome.sinceTradePct !== null
                              ? `${outcome.sinceTradePct >= 0 ? '+' : ''}${Math.round(outcome.sinceTradePct)}% ${outcome.label}`
                              : outcome.label}
                          </Chip.Label>
                        </Chip>
                        <DuotoneNextIcon color={mutedColor} size={14} />
                      </View>

                      {isExpanded ? (
                        <View className="mt-1 gap-2.5 border-t pt-3" style={{ borderTopColor: borderColor }}>
                          <View className="gap-1">
                            <Text className="text-[11px] font-bold" style={{ color: mutedColor }}>
                              Execution vs. Spot Price
                            </Text>
                            <View className="gap-1">
                              <View
                                className="h-2 w-full overflow-hidden rounded-full"
                                style={{ backgroundColor: surfaceSecondaryColor }}
                              >
                                <View
                                  style={{
                                    width: `${execRatio}%`,
                                    height: '100%',
                                    backgroundColor: '#94A3B8',
                                  }}
                                />
                              </View>
                              <View
                                className="h-2 w-full overflow-hidden rounded-full"
                                style={{ backgroundColor: surfaceSecondaryColor }}
                              >
                                <View
                                  style={{
                                    width: `${spotRatio}%`,
                                    height: '100%',
                                    backgroundColor: accentColor,
                                  }}
                                />
                              </View>
                            </View>
                            <Text className="text-[11px]" style={{ color: mutedColor }}>
                              {`Pool Liquidity: ${outcome.primaryLeg.reserveUsd !== null ? formatCompactUsd(outcome.primaryLeg.reserveUsd) : 'N/A'}`}
                            </Text>
                          </View>

                          <View className="flex-row flex-wrap gap-2">
                            {trade.poolAddress ? (
                              <Button onPress={() => handleCopyPool(trade.poolAddress)} size="sm" variant="outline">
                                <Button.Label>{`Pool ${ellipsify(trade.poolAddress)}`}</Button.Label>
                              </Button>
                            ) : null}
                            <Button onPress={() => setAuditMint(outcome.primaryLeg.mint)} size="sm" variant="outline">
                              <Button.Label>Audit Token</Button.Label>
                            </Button>
                            <Button
                              onPress={() => void Linking.openURL(`https://solscan.io/tx/${trade.txHash}`)}
                              size="sm"
                              variant="ghost"
                            >
                              <Button.Label>View Tx on Solscan</Button.Label>
                            </Button>
                          </View>
                        </View>
                      ) : null}
                    </Card>
                  </Pressable>
                )
              })
            )}

            {walletTradesQuery.hasNextPage ? (
              <Button
                isDisabled={walletTradesQuery.isFetchingNextPage}
                onPress={() => void walletTradesQuery.fetchNextPage()}
                variant="outline"
              >
                <Button.Label>{walletTradesQuery.isFetchingNextPage ? 'Loading...' : 'Load Older Swaps'}</Button.Label>
              </Button>
            ) : null}
          </View>
        ) : null}

        {/* TAB 3: TRADE DNA */}
        {activeTab === 'dna' ? (
          <View style={{ gap: 12 }}>
            <Card className="gap-3 p-4" style={[styles.deckCard, cardSurface]}>
              <Text className="text-xs font-bold uppercase tracking-wider" style={{ color: mutedColor }}>
                Trader Archetype
              </Text>
              <Text className="text-xl font-extrabold" style={{ color: foregroundColor }}>
                {dnaReport.archetype}
              </Text>
              <Text className="text-xs leading-relaxed" style={{ color: mutedColor }}>
                {dnaReport.roastLine}
              </Text>

              <View className="flex-row gap-2 pt-1">
                <Button
                  className="flex-1"
                  isDisabled={!dnaReport.worstPlay}
                  onPress={() => {
                    if (!dnaReport.worstPlay) return
                    applyWallyProfile(dnaReport.worstPlay.outcome)
                  }}
                  size="sm"
                  variant="outline"
                >
                  <Button.Label>Roast Worst Move</Button.Label>
                </Button>
                <Button
                  className="flex-1"
                  isDisabled={!dnaReport.bestPlay}
                  onPress={() => {
                    if (!dnaReport.bestPlay) return
                    applyWallyProfile(dnaReport.bestPlay.outcome)
                  }}
                  size="sm"
                  variant="primary"
                >
                  <Button.Label>Flex Best Play</Button.Label>
                </Button>
              </View>
            </Card>

            {/* Buy vs Sell Split + Avg Trade Size + Win Rate */}
            <Card className="gap-3 p-4" style={[styles.deckCard, cardSurface]}>
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold" style={{ color: foregroundColor }}>
                  Buy vs. Sell Volume Split
                </Text>
                <Text className="text-xs font-semibold" style={{ color: mutedColor }}>
                  {`${buySharePct}% Buy / ${100 - buySharePct}% Sell`}
                </Text>
              </View>
              <View className="h-3 w-full flex-row overflow-hidden rounded-full" style={{ backgroundColor: '#EF4444' }}>
                <View style={{ width: `${buySharePct}%`, height: '100%', backgroundColor: '#10B981' }} />
              </View>
              <View className="flex-row justify-between">
                <Text className="text-xs font-semibold" style={{ color: mutedColor }}>
                  {`Avg Trade: ${formatCompactUsd(dnaReport.avgTradeUsd)}`}
                </Text>
                <Text className="text-xs font-semibold" style={{ color: mutedColor }}>
                  {`Win Rate: ${dnaReport.winRatePct}%`}
                </Text>
              </View>
            </Card>

            {/* Favorite DEX Breakdown */}
            <Card className="gap-3 p-4" style={[styles.deckCard, cardSurface]}>
              <Text className="text-sm font-bold" style={{ color: foregroundColor }}>
                Favorite DEX Breakdown
              </Text>
              {dnaReport.dexBreakdown.length === 0 ? (
                <Text className="text-xs" style={{ color: mutedColor }}>
                  No DEX volume recorded yet.
                </Text>
              ) : (
                dnaReport.dexBreakdown.map((item) => (
                  <View key={item.dex} className="gap-1">
                    <View className="flex-row justify-between">
                      <Text className="text-xs font-bold" style={{ color: foregroundColor }}>
                        {item.dex}
                      </Text>
                      <Text className="text-xs font-semibold" style={{ color: mutedColor }}>
                        {`${item.count} swaps (${item.sharePct}%) · ${formatCompactUsd(item.volumeUsd)}`}
                      </Text>
                    </View>
                    <View
                      className="h-2 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: surfaceSecondaryColor }}
                    >
                      <View style={{ width: `${item.sharePct}%`, height: '100%', backgroundColor: accentColor }} />
                    </View>
                  </View>
                ))
              )}
            </Card>

            {/* Tilt & Discipline Log */}
            <Card className="gap-2.5 p-4" style={[styles.deckCard, cardSurface]}>
              <Text className="text-sm font-bold" style={{ color: foregroundColor }}>
                Tilt &amp; Discipline Log
              </Text>
              {dnaReport.tiltClusters.clusters.length === 0 ? (
                <Chip color="success" size="sm" variant="soft">
                  <Chip.Label>Zero Tilt Detected — Steady Hands</Chip.Label>
                </Chip>
              ) : (
                dnaReport.tiltClusters.clusters.map((cluster, idx) => (
                  <View
                    key={`${cluster.startIso}-${idx}`}
                    className="rounded-xl p-2.5"
                    style={{ backgroundColor: surfaceSecondaryColor }}
                  >
                    <Text className="text-xs font-bold" style={{ color: '#F59E0B' }}>
                      {`${cluster.count} swaps in 15m · ${formatCompactUsd(cluster.totalVolumeUsd)}`}
                    </Text>
                    <Text className="text-[11px]" style={{ color: mutedColor }}>
                      {formatRelativeTime(cluster.startIso)}
                    </Text>
                  </View>
                ))
              )}
            </Card>
          </View>
        ) : null}

        <View className="pt-2">
          <CoinGeckoAttribution />
        </View>
      </View>

      <TokenAuditModal mint={auditMint} onClose={() => setAuditMint(null)} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scoreTile: {
    borderRadius: 20,
    borderWidth: 1.5,
  },
  deckCard: {
    borderRadius: 22,
    borderWidth: 1.5,
  },
})
