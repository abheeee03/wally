import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { type Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { type ComponentProps, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { $isCelebrating } from '@/features/caretaker/celebration-store'
import { useMarketPulse, useRentScan, useWalletSummary } from '@/features/caretaker/data-access/use-wally-data'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS, setDemoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { evaluateWalletHealth } from '@/features/caretaker/health-engine'
import {
  triggerChipHaptic,
  triggerMoodHaptic,
  triggerTapHaptic,
  useWallyAudio,
} from '@/features/caretaker/lib/feedback'
import { resolveCaretakerMood } from '@/features/caretaker/mood-mapper'
import type { WallyMood } from '@/features/caretaker/types'
import { Wally3DView } from '@/features/caretaker/ui/wally-3d-view'
import {
  getTapQuip,
  pickReactionAnimation,
  resolveWallyAnimation,
  type WallyAnimationName,
} from '@/features/caretaker/wally-animation'
import { ClusterUiSelect } from '@/features/cluster/ui/cluster-ui-select'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { ellipsify } from '@/features/wallet/util/ellipsify'

type IoniconName = ComponentProps<typeof Ionicons>['name']

interface OverviewMetricItem {
  key: string
  title: string
  icon: IoniconName
  iconColor: string
  value: string
  unit?: string
  unitColor?: string
  onPress?: () => void
}

function formatCompactUsd(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (Math.abs(value) >= 10_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${value.toFixed(2)}`
}

function formatSignedUsd(value: number): string {
  const prefix = value >= 0 ? '+' : '-'
  const abs = Math.abs(value)
  if (abs >= 1_000) return `${prefix}$${(abs / 1_000).toFixed(1)}K`
  return `${prefix}$${abs.toFixed(2)}`
}

function shortenSentimentLabel(label: string): string {
  const normalized = label.trim().toLowerCase()
  if (normalized.includes('fear')) return 'Fear'
  if (normalized.includes('greed')) return 'Greed'
  if (normalized.includes('neutral')) return 'Neutral'
  return label
}

function OverviewMetricBox({ isDark, item }: { isDark: boolean; item: OverviewMetricItem }) {
  return (
    <Pressable
      accessibilityRole={item.onPress ? 'button' : 'summary'}
      className="flex-1 justify-between p-4"
      onPress={item.onPress}
      style={[
        styles.overviewBox,
        {
          backgroundColor: isDark ? '#141418' : '#FFFFFF',
          borderColor: isDark ? '#27272A' : '#E6EEF6',
        },
      ]}
    >
      <Text className="text-xs font-semibold text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
        {item.title}
      </Text>
      <View className="mt-2.5 flex-row items-center gap-2">
        <Ionicons color={item.iconColor} name={item.icon} size={20} />
        <View className="flex-1 flex-row items-end gap-1">
          <Text className="text-2xl font-bold leading-none text-neutral-900 dark:text-white" numberOfLines={1}>
            {item.value}
          </Text>
          {item.unit ? (
            <Text
              className="pb-0.5 text-xs font-semibold"
              numberOfLines={1}
              style={{ color: item.unitColor ?? (isDark ? '#A1A1AA' : '#64748B') }}
            >
              {item.unit}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  )
}

export function CompanionDashboard({
  account,
  wallet,
}: {
  account: Account | undefined
  wallet: ReturnType<typeof useMobileWallet>
}) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { isDark } = useTheme()
  const { playTapSound, playCelebrateSound } = useWallyAudio()

  const isDemoEnabled = useStore($demoWalletEnabled)
  const isCelebrating = useStore($isCelebrating)
  const [tapQuip, setTapQuip] = useState<string | null>(null)
  const [tapState, setTapState] = useState<{
    count: number
    trigger: { name: WallyAnimationName; nonce: number }
  } | null>(null)
  const [preferTapTrigger, setPreferTapTrigger] = useState(false)
  const [refreshEpoch, setRefreshEpoch] = useState(0)

  const connectedAddress = account ? String(account.address) : null
  const readAddress = connectedAddress ?? (isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : null)

  const { data: skrDomain } = useGetPrimarySkrDomain((account?.address ?? DEMO_TRENCH_WALLET_ADDRESS) as never)
  const displayName = account
    ? (skrDomain ?? account.label ?? ellipsify(account.address))
    : isDemoEnabled
      ? 'Trencher'
      : 'fren'

  const walletSummaryQuery = useWalletSummary(readAddress)
  const marketPulseQuery = useMarketPulse()
  const rentScanQuery = useRentScan(connectedAddress)

  const evaluation = useMemo(
    () =>
      evaluateWalletHealth(walletSummaryQuery.data ?? null, rentScanQuery.data ?? null, marketPulseQuery.data ?? null),
    [walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data],
  )

  const moodResult = useMemo(
    () =>
      resolveCaretakerMood(
        {
          walletSummary: walletSummaryQuery.data ?? null,
          rentScan: rentScanQuery.data ?? null,
          marketPulse: marketPulseQuery.data ?? null,
          displayName,
          isCelebrating,
        },
        evaluation,
      ),
    [walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data, displayName, isCelebrating, evaluation],
  )

  const isWalletLoading = Boolean(readAddress) && walletSummaryQuery.isLoading
  const isRentLoading = Boolean(connectedAddress) && rentScanQuery.isLoading
  const isPulseLoading = marketPulseQuery.isLoading
  const isInitialDataReady = !isWalletLoading && !isRentLoading && !isPulseLoading

  const prevMoodRef = useRef<WallyMood>(moodResult.mood)
  useEffect(() => {
    if (prevMoodRef.current !== moodResult.mood) {
      prevMoodRef.current = moodResult.mood
      triggerMoodHaptic(moodResult.mood)
      if (moodResult.mood === 'celebrating') {
        playCelebrateSound()
      }
    }
  }, [moodResult.mood, playCelebrateSound])

  // First keep Wally in Idle while loading; once wallet/market data arrives, play state expression once then return to Idle.
  const autoStateTrigger = useMemo<{ name: WallyAnimationName; nonce: string } | null>(() => {
    if (isCelebrating) {
      return {
        name: 'Wave',
        nonce: `cel:${readAddress ?? 'anon'}:${refreshEpoch}`,
      }
    }
    if (!isInitialDataReady) return null

    const stateAnim = resolveWallyAnimation({
      mood: moodResult.mood,
      healthScore: evaluation.score,
      isScanningOrLoading: false,
      activeChip: null,
      hasRentClaimable: (rentScanQuery.data?.emptyAccountCount ?? 0) > 0,
      isExtremeFear: (marketPulseQuery.data?.fearAndGreed.value ?? 50) <= 25,
    })

    if (stateAnim === 'Idle') return null
    return {
      name: stateAnim,
      nonce: `state:${readAddress ?? 'anon'}:${refreshEpoch}:${stateAnim}`,
    }
  }, [
    isCelebrating,
    isInitialDataReady,
    readAddress,
    refreshEpoch,
    moodResult.mood,
    evaluation.score,
    rentScanQuery.data?.emptyAccountCount,
    marketPulseQuery.data?.fearAndGreed.value,
  ])

  const activeOneShotTrigger = useMemo<{ name: WallyAnimationName; nonce: number | string } | null>(() => {
    if (preferTapTrigger && tapState) {
      return tapState.trigger
    }
    return autoStateTrigger
  }, [preferTapTrigger, tapState, autoStateTrigger])

  function handleTapWally() {
    const nextCount = (tapState?.count ?? 0) + 1
    setTapQuip(getTapQuip(nextCount).message)
    setTapState({
      count: nextCount,
      trigger: { name: pickReactionAnimation(nextCount), nonce: nextCount },
    })
    setPreferTapTrigger(true)
    triggerTapHaptic()
    playTapSound()
  }

  function handleRefreshAll() {
    setTapQuip(null)
    setPreferTapTrigger(false)
    setRefreshEpoch((e) => e + 1)
    triggerChipHaptic()
    void marketPulseQuery.refetch()
    if (readAddress) {
      void walletSummaryQuery.refetch()
    }
    if (connectedAddress) {
      void rentScanQuery.refetch()
    }
  }

  const totalUsd = walletSummaryQuery.data?.totalValueUsd ?? 0
  const unrealizedPnl = walletSummaryQuery.data?.unrealizedPnlUsd ?? 0
  const emptyCount = rentScanQuery.data?.emptyAccountCount ?? 0
  const reclaimableSol = rentScanQuery.data?.reclaimableSol ?? 0
  const fearAndGreed = marketPulseQuery.data?.fearAndGreed ?? null

  const thinUsd = evaluation.thinLiquidityHoldings.reduce((sum, holding) => sum + holding.valueUsd, 0)
  const poolSafetyPct =
    readAddress && walletSummaryQuery.data
      ? totalUsd > 0
        ? Math.max(0, Math.round(((totalUsd - thinUsd) / totalUsd) * 100))
        : evaluation.thinLiquidityHoldings.length === 0
          ? 100
          : 0
      : null

  const wallyTalkHeadline = useMemo(() => {
    if (tapQuip) return tapQuip
    if (!account && !isDemoEnabled) {
      return isPulseLoading ? 'Waking up...' : 'Connect wallet to check in'
    }
    if (!isInitialDataReady) {
      return 'Checking your wallet...'
    }
    switch (moodResult.mood) {
      case 'celebrating':
        return 'All swept & spotless'
      case 'happy':
        return 'We are doing good'
      case 'alert':
        return emptyCount > 0 ? `Found ${emptyCount} empty accts` : 'Market pulse is heated'
      case 'worried': {
        const thinToken = evaluation.thinLiquidityHoldings[0]
        return thinToken ? `Watch ${thinToken.symbol} pool` : 'Portfolio needs care'
      }
      case 'sleeping':
        return 'All quiet on Solana'
      default:
        return 'We are doing good'
    }
  }, [
    tapQuip,
    account,
    isDemoEnabled,
    isPulseLoading,
    isInitialDataReady,
    moodResult.mood,
    emptyCount,
    evaluation.thinLiquidityHoldings,
  ])

  const overviewItems: OverviewMetricItem[] = [
    {
      key: 'portfolio',
      title: 'Portfolio (PnL)',
      icon: 'pie-chart',
      iconColor: '#2563EB',
      value: readAddress && walletSummaryQuery.data ? formatCompactUsd(totalUsd) : '—',
      unit: readAddress && walletSummaryQuery.data ? formatSignedUsd(unrealizedPnl) : undefined,
      unitColor: unrealizedPnl >= 0 ? (isDark ? '#34D399' : '#059669') : isDark ? '#FB7185' : '#E11D48',
      onPress: () => router.push('./portfolio'),
    },
    {
      key: 'rent',
      title: 'Trapped Rent',
      icon: 'flame',
      iconColor: '#F59E0B',
      value: connectedAddress && rentScanQuery.data ? reclaimableSol.toFixed(3) : '—',
      unit: 'SOL',
      onPress: () => router.push('./reclaim'),
    },
    {
      key: 'safety',
      title: 'Pool Safety',
      icon: 'shield-checkmark',
      iconColor: poolSafetyPct !== null && poolSafetyPct < 80 ? '#EF4444' : '#10B981',
      value: poolSafetyPct !== null ? `${poolSafetyPct}%` : '—',
      unit: poolSafetyPct !== null ? (poolSafetyPct >= 80 ? 'Safe' : 'Risk') : undefined,
      unitColor:
        poolSafetyPct !== null && poolSafetyPct < 80
          ? isDark
            ? '#FB7185'
            : '#E11D48'
          : isDark
            ? '#34D399'
            : '#059669',
      onPress: () => router.push('./portfolio'),
    },
    {
      key: 'pulse',
      title: 'Market Pulse',
      icon: 'pulse',
      iconColor: '#EF4444',
      value: fearAndGreed ? `${fearAndGreed.value}` : '—',
      unit: fearAndGreed ? shortenSentimentLabel(fearAndGreed.label) : 'F&G',
      onPress: handleRefreshAll,
    },
  ]

  const skyMood = !account && !isDemoEnabled ? 'sleeping' : moodResult.mood

  const pageBgColor = isDark ? '#09090B' : '#F4F8FC'

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ flexGrow: 1, backgroundColor: pageBgColor }}
      showsVerticalScrollIndicator={false}
      style={{ backgroundColor: pageBgColor }}
    >
      <View className="relative pb-6">
        {/* Pastel gradient backdrop inspired by companion overview aesthetic */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg height="100%" width="100%">
            <Defs>
              <LinearGradient id="wallySkyGradient" x1="0%" x2="85%" y1="0%" y2="100%">
                <Stop offset="0%" stopColor={isDark ? '#0F2942' : '#7BC4FA'} stopOpacity="1" />
                <Stop offset="48%" stopColor={isDark ? '#111827' : '#C8EAFA'} stopOpacity="1" />
                <Stop offset="100%" stopColor={isDark ? '#09090B' : '#F4F8FC'} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect fill="url(#wallySkyGradient)" height="100%" width="100%" />
          </Svg>
        </View>

        {/* Minimal translucent top controls */}
        <View className="flex-row items-center justify-between px-4 pb-2" style={{ paddingTop: insets.top + 8 }}>
          {account ? (
            <Pressable
              accessibilityRole="button"
              className="flex-row items-center gap-1.5 rounded-full"
              onPress={() => router.push('./activity')}
              style={[styles.topPill, { backgroundColor: isDark ? 'rgba(24,24,27,0.85)' : 'rgba(255,255,255,0.88)' }]}
            >
              <Ionicons color={isDark ? '#E5E7EB' : '#1E293B'} name="wallet-outline" size={14} />
              <Text className="text-xs font-semibold text-neutral-800 dark:text-neutral-100">{displayName}</Text>
            </Pressable>
          ) : isDemoEnabled ? (
            <Pressable
              accessibilityRole="button"
              className="flex-row items-center gap-1.5 rounded-full"
              onPress={() => setDemoWalletEnabled(false)}
              style={[styles.topPill, { backgroundColor: isDark ? 'rgba(69,26,3,0.9)' : 'rgba(254,243,199,0.94)' }]}
            >
              <Text className="text-xs font-semibold text-amber-900 dark:text-amber-200">Preview · Exit</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              className="flex-row items-center gap-1.5 rounded-full"
              onPress={() => void wallet.connect()}
              style={[styles.topPill, { backgroundColor: isDark ? 'rgba(24,24,27,0.85)' : 'rgba(255,255,255,0.88)' }]}
            >
              <Ionicons color={isDark ? '#E5E7EB' : '#1E293B'} name="wallet-outline" size={14} />
              <Text className="text-xs font-semibold text-neutral-800 dark:text-neutral-100">Connect</Text>
            </Pressable>
          )}

          <ClusterUiSelect contentWidth={260} triggerClassName="rounded-full bg-white/65 px-3 py-1.5" />
        </View>

        {/* Top Wally Talks greeting */}
        <View className="items-center px-6 pt-3">
          <Text className="text-base font-semibold" style={{ color: isDark ? '#BAE6FD' : '#334155' }}>
            {`Hey ${displayName},`}
          </Text>
          <Text
            className="mt-0.5 text-center text-2xl font-extrabold tracking-tight"
            style={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
          >
            {wallyTalkHeadline}
          </Text>
        </View>

        {/* Centered 3D Wally seamlessly floating over gradient */}
        <View className="-my-2">
          <Wally3DView
            animationName="Idle"
            height={235}
            mood={skyMood}
            oneShotTrigger={activeOneShotTrigger}
            onPressWally={handleTapWally}
            showDebugChips={false}
            transparentBackground
          />
        </View>

        {/* Overview 2x2 boxes */}
        <View className="gap-3 px-4">
          <Text className="text-lg font-semibold text-neutral-900 dark:text-white">Overview</Text>

          <View className="flex-row gap-3">
            <OverviewMetricBox isDark={isDark} item={overviewItems[0]!} />
            <OverviewMetricBox isDark={isDark} item={overviewItems[1]!} />
          </View>

          <View className="flex-row gap-3">
            <OverviewMetricBox isDark={isDark} item={overviewItems[2]!} />
            <OverviewMetricBox isDark={isDark} item={overviewItems[3]!} />
          </View>

          {!account && !isDemoEnabled ? (
            <View className="mt-2 gap-2">
              <WalletUiConnectButton connect={wallet.connect} size="lg">
                Connect Wallet
              </WalletUiConnectButton>
              <Button onPress={() => setDemoWalletEnabled(true)} variant="outline">
                <Button.Label>Preview Active Trench Wallet</Button.Label>
              </Button>
            </View>
          ) : null}
        </View>
      </View>

      {/* Blank scrollable space reserved for future additions */}
      <View style={{ minHeight: 680 }} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  topPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  overviewBox: {
    borderRadius: 24,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 1,
  },
})
