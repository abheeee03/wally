import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useQueryClient } from '@tanstack/react-query'
import { type Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Chip } from 'heroui-native/chip'
import { useToast } from 'heroui-native/toast'
import { type ComponentProps, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  AnimatedNumber,
  AnimatedPercent,
  AnimatedSol,
  AnimatedUsd,
  ChipAnimatedNumber,
} from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { getBriefSignalSummary, pickWallyBriefReadout } from '@/features/caretaker/brief-me'
import { $briefIndex, $latestBriefReadout, setLatestBriefReadout } from '@/features/caretaker/brief-me-store'
import { $isCelebrating, triggerCelebration } from '@/features/caretaker/celebration-store'
import {
  useCryptoNews,
  useMarketPulse,
  useRentScan,
  useWalletSummary,
} from '@/features/caretaker/data-access/use-wally-data'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS } from '@/features/caretaker/demo-wallet'
import { evaluateWalletHealth } from '@/features/caretaker/health-engine'
import {
  triggerChipHaptic,
  triggerMoodHaptic,
  triggerTapHaptic,
  useWallyAudio,
} from '@/features/caretaker/lib/feedback'
import { buildDialogueChipReply, resolveCaretakerMood } from '@/features/caretaker/mood-mapper'
import { getAlertState, setAlertState } from '@/features/notifications/alert-state'
import { buildOpenedSnapshot } from '@/features/notifications/diff-engine'
import { syncDailyCheckInSchedule } from '@/features/notifications/notification-service'
import { maybePromptGuardAfterWin } from '@/features/notifications/use-notification-lifecycle'
import type { DialogueChipKind, WallyMood } from '@/features/caretaker/types'
import { DialogueChips } from '@/features/caretaker/ui/dialogue-chips'
import { QuickActionTray } from '@/features/caretaker/ui/quick-action-tray'
import { TrendingPoolsSection } from '@/features/caretaker/ui/trending-pools-section'
import { Wally3DView } from '@/features/caretaker/ui/wally-3d-view'
import { AnimatedZzzText, SkyGradientBackdrop, StaggeredTopLine } from '@/features/caretaker/ui/wally-hero-backdrop'
import {
  pickReactionAnimation,
  resolveWallyAnimation,
  type WallyAnimationName,
} from '@/features/caretaker/wally-animation'
import { getFearGreedBand, pickWallyLine, WALLY_DIALOGUE } from '@/features/caretaker/wally-dialogue'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useCSSVariable, useUniwind } from 'uniwind'

import { executeDailyCheckInTransaction } from '@/features/rent/checkin-tx'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'
import { syncWallyWidgetData } from '@/features/widget/sync-widget'

type IoniconName = ComponentProps<typeof Ionicons>['name']

type OverviewMetricValue =
  | { kind: 'text'; text: string }
  | { kind: 'compactUsd'; value: number }
  | { kind: 'sol'; value: number; decimals: number }
  | { kind: 'percent'; value: number }
  | { kind: 'integer'; value: number }

type OverviewMetricUnit = { kind: 'text'; text: string } | { kind: 'signedCompactUsd'; value: number }

interface OverviewMetricItem {
  key: string
  title: string
  icon: IoniconName
  iconColor: string
  valueSpec: OverviewMetricValue
  unitSpec?: OverviewMetricUnit
  unitColor?: string
  isLoading?: boolean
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

function OverviewBoxSkeleton({ isDark }: { isDark: boolean }) {
  const pulse = useSharedValue(0.45)

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }),
        withTiming(0.45, { duration: 700, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    )
  }, [pulse])

  const shimmerStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }))

  const skeletonColor = useCSSVariable('--surface-tertiary') as string

  return (
    <Animated.View className="mt-2.5 flex-row items-center gap-2" style={shimmerStyle}>
      <View className="h-5 w-5 rounded-full" style={{ backgroundColor: skeletonColor }} />
      <View className="h-6 flex-1 rounded-lg" style={{ backgroundColor: skeletonColor, maxWidth: 96 }} />
    </Animated.View>
  )
}

function OverviewMetricValueView({ spec }: { spec: OverviewMetricValue }) {
  const className = 'text-2xl font-bold text-neutral-900 dark:text-white'
  switch (spec.kind) {
    case 'text':
      return (
        <Text className="text-2xl font-bold leading-none text-neutral-900 dark:text-white" numberOfLines={1}>
          {spec.text}
        </Text>
      )
    case 'compactUsd':
      return <AnimatedUsd className={className} compact thresholdK={10_000} value={spec.value} />
    case 'sol':
      return <AnimatedSol className={className} decimals={spec.decimals} suffix="" value={spec.value} />
    case 'percent':
      return <AnimatedPercent className={className} decimals={0} value={spec.value} />
    case 'integer':
      return <AnimatedNumber className={className} format={{ maximumFractionDigits: 0 }} value={spec.value} />
  }
}

function OverviewMetricUnitView({ spec, color }: { spec: OverviewMetricUnit; color: string }) {
  if (spec.kind === 'text') {
    return (
      <Text className="pb-0.5 text-xs font-semibold" numberOfLines={1} style={{ color }}>
        {spec.text}
      </Text>
    )
  }

  return (
    <View className="pb-0.5">
      <AnimatedUsd
        className="text-xs font-semibold"
        compact
        signed
        style={{ color }}
        thresholdK={1_000}
        value={spec.value}
      />
    </View>
  )
}

function OverviewMetricBox({ isDark, item }: { isDark: boolean; item: OverviewMetricItem }) {
  const [primaryColor, borderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  const unitColor = item.unitColor ?? (isDark ? '#A1A1AA' : '#64748B')
  return (
    <Pressable
      accessibilityRole={item.onPress ? 'button' : 'summary'}
      className="flex-1 justify-between p-4"
      onPress={item.onPress}
      style={[
        styles.overviewBox,
        {
          backgroundColor: primaryColor,
          borderColor: isDark ? borderColor : '#FFFFFF',
          minHeight: 84,
        },
      ]}
    >
      <Text className="text-xs font-semibold text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
        {item.title}
      </Text>
      {item.isLoading ? (
        <OverviewBoxSkeleton isDark={isDark} />
      ) : (
        <View className="mt-2.5 flex-row items-center gap-2">
          <Ionicons color={item.iconColor} name={item.icon} size={20} />
          <View className="flex-1 flex-row items-end gap-1">
            <OverviewMetricValueView spec={item.valueSpec} />
            {item.unitSpec ? <OverviewMetricUnitView color={unitColor} spec={item.unitSpec} /> : null}
          </View>
        </View>
      )}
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
  const queryClient = useQueryClient()
  const { client } = useAppCluster()
  const insets = useSafeAreaInsets()
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const [pageBgColor, primaryColor, borderColor] = useCSSVariable(['--background', '--surface', '--border']) as [
    string,
    string,
    string,
  ]
  const { toast } = useToast()
  const { playTapSound, playCelebrateSound, playChirpSound } = useWallyAudio()

  const isDemoEnabled = useStore($demoWalletEnabled)
  const isCelebrating = useStore($isCelebrating)
  const latestBriefReadout = useStore($latestBriefReadout)
  const briefIndex = useStore($briefIndex)
  const [activeChip, setActiveChip] = useState<DialogueChipKind | null>(null)
  const [showQuickActions, setShowQuickActions] = useState(false)
  const [isBriefScanning, setIsBriefScanning] = useState(false)
  const [wiggleNonce, setWiggleNonce] = useState(0)
  const [tapState, setTapState] = useState<{
    count: number
    trigger: { name: WallyAnimationName; nonce: number }
  } | null>(null)
  const [preferTapTrigger, setPreferTapTrigger] = useState(false)
  const [refreshEpoch, setRefreshEpoch] = useState(0)
  const [isCheckingIn, setIsCheckingIn] = useState(false)
  const [sleepDoneForKey, setSleepDoneForKey] = useState<string | null>(null)
  const [wakeDoneForKey, setWakeDoneForKey] = useState<string | null>(null)
  const [stateCycleTick, setStateCycleTick] = useState(0)
  const [headlineShownForKey, setHeadlineShownForKey] = useState<string | null>(null)
  const briefNavTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const wiggleRotate = useSharedValue(0)
  const wiggleScale = useSharedValue(1)

  useEffect(() => {
    if (wiggleNonce === 0) return
    wiggleRotate.value = withSequence(
      withTiming(-6, { duration: 75, easing: Easing.inOut(Easing.quad) }),
      withTiming(6, { duration: 90, easing: Easing.inOut(Easing.quad) }),
      withTiming(-4.5, { duration: 85, easing: Easing.inOut(Easing.quad) }),
      withTiming(4.5, { duration: 85, easing: Easing.inOut(Easing.quad) }),
      withTiming(0, { duration: 90, easing: Easing.out(Easing.quad) }),
    )
    wiggleScale.value = withSequence(
      withTiming(1.04, { duration: 150, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 240, easing: Easing.out(Easing.quad) }),
    )
  }, [wiggleNonce, wiggleRotate, wiggleScale])

  useEffect(() => {
    return () => {
      if (briefNavTimerRef.current) {
        clearTimeout(briefNavTimerRef.current)
        briefNavTimerRef.current = null
      }
    }
  }, [])

  const wallyWiggleStyle = useAnimatedStyle(() => ({
    transform: [{ rotateZ: `${wiggleRotate.value}deg` }, { scale: wiggleScale.value }],
  }))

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
  const newsQuery = useCryptoNews(null, 8)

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
  const sleepKey = readAddress ?? 'anon'
  const hasSleepBeatElapsed = sleepDoneForKey === sleepKey
  const hasFinishedWakeTransition = wakeDoneForKey === sleepKey
  const isSleepingPhase = !isInitialDataReady || !hasSleepBeatElapsed
  const wakeStartedNonce = isSleepingPhase ? null : `wake:${sleepKey}`

  useEffect(() => {
    const timer = setTimeout(() => {
      setSleepDoneForKey(sleepKey)
    }, 2200)
    return () => clearTimeout(timer)
  }, [sleepKey])

  useEffect(() => {
    if (!wakeStartedNonce) return
    const timer = setTimeout(() => {
      setWakeDoneForKey(sleepKey)
    }, 2700)
    return () => clearTimeout(timer)
  }, [wakeStartedNonce, sleepKey])

  // Show "Hey <name>" first when waking up, then transition smoothly to market/caretaker headline
  useEffect(() => {
    if (isSleepingPhase) return
    const timer = setTimeout(() => {
      setHeadlineShownForKey(sleepKey)
    }, 1850)
    return () => clearTimeout(timer)
  }, [isSleepingPhase, sleepKey])

  // Alternate between the resolved wallet state expression and wide-open Idle on a steady cycle
  useEffect(() => {
    if (isSleepingPhase || !hasFinishedWakeTransition || !isInitialDataReady) return
    const interval = setInterval(() => {
      setStateCycleTick((t) => t + 1)
    }, 5200)
    return () => clearInterval(interval)
  }, [isSleepingPhase, hasFinishedWakeTransition, isInitialDataReady])

  // Return to the alternating wallet state cycle shortly after a manual tap reaction
  useEffect(() => {
    if (!preferTapTrigger) return
    const timer = setTimeout(() => {
      setPreferTapTrigger(false)
    }, 3400)
    return () => clearTimeout(timer)
  }, [preferTapTrigger, tapState?.count])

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

  // Stay in Sleep while charging / fetching initial data; trigger WakeUp -> Idle once data arrives, then optional mood expression.
  const autoStateTrigger = useMemo<{ name: WallyAnimationName; nonce: string } | null>(() => {
    if (isSleepingPhase) return null

    if (!hasFinishedWakeTransition) {
      return wakeStartedNonce
        ? {
            name: 'WakeUp',
            nonce: wakeStartedNonce,
          }
        : null
    }

    if (isCelebrating) {
      return {
        name: 'Mixamo_Excited',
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

    if (stateAnim === 'Idle' || stateAnim === 'Wally_Idle' || stateAnim === 'Sleep') {
      return null
    }
    return {
      name: stateAnim,
      nonce: `state:${readAddress ?? 'anon'}:${refreshEpoch}:${stateAnim}:${stateCycleTick}`,
    }
  }, [
    isSleepingPhase,
    hasFinishedWakeTransition,
    wakeStartedNonce,
    isCelebrating,
    isInitialDataReady,
    readAddress,
    refreshEpoch,
    stateCycleTick,
    moodResult.mood,
    evaluation.score,
    rentScanQuery.data?.emptyAccountCount,
    marketPulseQuery.data?.fearAndGreed.value,
  ])

  const activeOneShotTrigger = useMemo<{ name: WallyAnimationName; nonce: number | string } | null>(() => {
    if (isSleepingPhase) return null
    if (showQuickActions && !isBriefScanning) return null
    if (preferTapTrigger && tapState) {
      return tapState.trigger
    }
    return autoStateTrigger
  }, [isSleepingPhase, showQuickActions, isBriefScanning, preferTapTrigger, tapState, autoStateTrigger])

  function handleTapWally() {
    if (isSleepingPhase) {
      if (isInitialDataReady) {
        setSleepDoneForKey(sleepKey)
      }
      triggerTapHaptic()
      return
    }
    const nextOpen = !showQuickActions
    setShowQuickActions(nextOpen)
    if (nextOpen) {
      setPreferTapTrigger(false)
    } else {
      const nextCount = (tapState?.count ?? 0) + 1
      setTapState({
        count: nextCount,
        trigger: { name: pickReactionAnimation(nextCount), nonce: nextCount },
      })
      setPreferTapTrigger(true)
    }
    triggerTapHaptic()
    playTapSound()
  }

  function handlePressBriefMe() {
    if (isBriefScanning) return
    const nextReadout = pickWallyBriefReadout({
      walletSummary: walletSummaryQuery.data ?? null,
      evaluation,
      marketPulse: marketPulseQuery.data ?? null,
      articles: newsQuery.data?.articles ?? [],
      rentScan: rentScanQuery.data ?? null,
      index: briefIndex,
    })

    setLatestBriefReadout(nextReadout)
    setIsBriefScanning(true)
    setPreferTapTrigger(true)
    const nextCount = (tapState?.count ?? 0) + 1
    setTapState({
      count: nextCount,
      trigger: { name: 'Mixamo_Nervously_Look_Around', nonce: nextCount },
    })
    setWiggleNonce((n) => n + 1)
    triggerChipHaptic()
    playChirpSound()

    if (briefNavTimerRef.current) {
      clearTimeout(briefNavTimerRef.current)
    }
    briefNavTimerRef.current = setTimeout(() => {
      setIsBriefScanning(false)
      setShowQuickActions(false)
      router.push('./brief-me')
    }, 550)
  }

  function handlePressPlaceholderAction(label: string) {
    triggerChipHaptic()
    toast.show({
      description: `${label} is coming soon — tap Brief Me for a live CoinGecko & bag readout.`,
      label: `${label} (Placeholder)`,
      placement: 'bottom',
      variant: 'default',
    })
  }

  function handleRefreshAll() {
    setPreferTapTrigger(false)
    setLatestBriefReadout(null)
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

  function handleSelectChip(chip: DialogueChipKind) {
    setActiveChip((prev) => (prev === chip ? null : chip))
    triggerChipHaptic()
    if (chip === 'scan_rent' && connectedAddress) {
      void rentScanQuery.refetch()
    }
    if (chip === 'market_pulse') {
      void marketPulseQuery.refetch()
    }
  }

  async function handlePressCta() {
    if (moodResult.ctaAction === 'reclaim') {
      router.push('./reclaim')
      return
    }
    if (moodResult.ctaAction === 'inspect_risk') {
      router.push({
        pathname: './portfolio',
        params: moodResult.primaryRiskMint ? { inspectMint: moodResult.primaryRiskMint } : {},
      })
      return
    }
    if (moodResult.ctaAction === 'check_in') {
      if (!account) {
        toast.show({
          description: 'Connect your mobile wallet to sign a daily check-in transaction.',
          label: 'Wallet required for signing',
          placement: 'bottom',
          variant: 'warning',
        })
        return
      }
      setIsCheckingIn(true)
      try {
        const sig = await executeDailyCheckInTransaction({
          account,
          client,
          healthScore: evaluation.score,
          getTransactionSigner: wallet.getTransactionSigner,
        })
        triggerCelebration()
        void queryClient.invalidateQueries({ queryKey: ['get-balance'] })
        void queryClient.invalidateQueries({ queryKey: ['get-transaction-signatures'] })
        toast.show({
          description: `Check-in confirmed: ${ellipsify(sig)}`,
          label: 'Daily Check-In Sent',
          placement: 'bottom',
          variant: 'success',
        })
        void maybePromptGuardAfterWin(toast)
      } catch (error) {
        toast.show({
          description: formatError(error),
          label: 'Check-In Failed',
          placement: 'bottom',
          variant: 'danger',
        })
      } finally {
        setIsCheckingIn(false)
      }
    }
  }

  const chipReply = useMemo(() => {
    if (!activeChip) return null
    return buildDialogueChipReply(
      activeChip,
      walletSummaryQuery.data ?? null,
      rentScanQuery.data ?? null,
      marketPulseQuery.data ?? null,
      evaluation,
    )
  }, [activeChip, walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data, evaluation])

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

  useEffect(() => {
    if (!isInitialDataReady || !readAddress) return

    const poolSafe = poolSafetyPct === null ? true : poolSafetyPct >= 80
    const poolSafetyText = poolSafetyPct !== null ? `${poolSafetyPct}% ${poolSafe ? 'Safe' : 'Risk'}` : '100% Safe'

    void syncWallyWidgetData({
      connected: true,
      mood: moodResult.mood,
      displayName,
      portfolioUsd: walletSummaryQuery.data ? formatCompactUsd(totalUsd) : '—',
      pnlText: walletSummaryQuery.data ? formatSignedUsd(unrealizedPnl) : '+$0.00',
      pnlPositive: unrealizedPnl >= 0,
      trappedRentSol: connectedAddress && rentScanQuery.data ? reclaimableSol.toFixed(3) : '—',
      poolSafetyText,
      poolSafe,
      fearGreedValue: fearAndGreed ? fearAndGreed.value : null,
      fearGreedLabel: fearAndGreed ? shortenSentimentLabel(fearAndGreed.label) : 'F&G',
      updatedAt: new Date().toISOString(),
    })
  }, [
    isInitialDataReady,
    readAddress,
    connectedAddress,
    moodResult.mood,
    displayName,
    walletSummaryQuery.data,
    rentScanQuery.data,
    totalUsd,
    unrealizedPnl,
    reclaimableSol,
    poolSafetyPct,
    fearAndGreed,
  ])

  // Refresh local alert snapshot whenever user inspects live data so Wally never nags about viewed state
  useEffect(() => {
    if (!isInitialDataReady || !readAddress) return

    void getAlertState()
      .then((prevState) =>
        setAlertState(
          buildOpenedSnapshot({
            address: readAddress,
            prevState,
            walletSummary: walletSummaryQuery.data ?? null,
            rentScan: rentScanQuery.data ?? null,
            articles: newsQuery.data?.articles ?? [],
          }),
        ),
      )
      .then(() => syncDailyCheckInSchedule())
      .catch(() => {})
  }, [isInitialDataReady, readAddress, walletSummaryQuery.data, rentScanQuery.data, newsQuery.data?.articles])

  const wallyGreeting = useMemo(() => {
    if (account) {
      if (skrDomain || account.label) {
        return WALLY_DIALOGUE.greeting.withDomain.replace('{name}', skrDomain ?? account.label ?? displayName)
      }
      return WALLY_DIALOGUE.greeting.default
    }
    if (isDemoEnabled) {
      return WALLY_DIALOGUE.greeting.demo
    }
    return WALLY_DIALOGUE.greeting.default
  }, [account, skrDomain, displayName, isDemoEnabled])

  const briefSignal = useMemo(
    () =>
      getBriefSignalSummary({
        evaluation,
        marketPulse: marketPulseQuery.data ?? null,
        articles: newsQuery.data?.articles ?? [],
      }),
    [evaluation, marketPulseQuery.data, newsQuery.data?.articles],
  )

  const wallyTalkHeadline = useMemo(() => {
    if (!isInitialDataReady) {
      return 'Checking your wallet...'
    }

    if (isBriefScanning && latestBriefReadout) {
      return latestBriefReadout.heroHeadline
    }

    if (showQuickActions) {
      return 'What you wana do mate?'
    }

    if (latestBriefReadout) {
      return latestBriefReadout.heroHeadline
    }

    if (moodResult.mood === 'celebrating') {
      return pickWallyLine(WALLY_DIALOGUE.celebrating, { sol: reclaimableSol.toFixed(3) }, refreshEpoch).headline
    }

    const thinToken = evaluation.thinLiquidityHoldings[0]
    if (thinToken) {
      return pickWallyLine(
        WALLY_DIALOGUE.risk.thinLiquidity,
        { symbol: thinToken.symbol, liq: formatCompactUsd(thinToken.liquidityUsd) },
        refreshEpoch,
      ).headline
    }

    const concentrated = evaluation.concentratedHoldings[0]
    if (concentrated && totalUsd > 0) {
      const pct = Math.round((concentrated.valueUsd / totalUsd) * 100)
      return pickWallyLine(WALLY_DIALOGUE.risk.highConcentration, { symbol: concentrated.symbol, pct }, refreshEpoch)
        .headline
    }

    if (evaluation.flags.some((f) => f.code === 'HEAVY_DRAWDOWN')) {
      return pickWallyLine(
        WALLY_DIALOGUE.risk.heavyDrawdown,
        { drawdown: formatCompactUsd(Math.abs(unrealizedPnl)) },
        refreshEpoch,
      ).headline
    }

    if (emptyCount > 0) {
      return pickWallyLine(
        WALLY_DIALOGUE.rent.found,
        { count: emptyCount, sol: reclaimableSol.toFixed(3) },
        refreshEpoch,
      ).headline
    }

    if (moodResult.mood === 'sleeping') {
      return pickWallyLine(WALLY_DIALOGUE.sleeping, {}, refreshEpoch).headline
    }

    if (fearAndGreed && evaluation.flags.some((f) => f.code === 'MARKET_VOLATILITY')) {
      const band = getFearGreedBand(fearAndGreed.value)
      return pickWallyLine(WALLY_DIALOGUE.market[band], { fg: fearAndGreed.value }, refreshEpoch).headline
    }

    return pickWallyLine(WALLY_DIALOGUE.healthy, { score: evaluation.score }, refreshEpoch).headline
  }, [
    isInitialDataReady,
    isBriefScanning,
    showQuickActions,
    latestBriefReadout,
    moodResult.mood,
    reclaimableSol,
    refreshEpoch,
    evaluation.thinLiquidityHoldings,
    evaluation.concentratedHoldings,
    evaluation.flags,
    evaluation.score,
    totalUsd,
    unrealizedPnl,
    emptyCount,
    fearAndGreed,
  ])

  const isOverviewPortfolioLoading =
    !isInitialDataReady || (Boolean(readAddress) && (walletSummaryQuery.isLoading || walletSummaryQuery.isFetching))
  const isOverviewRentLoading =
    !isInitialDataReady || (Boolean(connectedAddress) && (rentScanQuery.isLoading || rentScanQuery.isFetching))
  const isOverviewPulseLoading = !isInitialDataReady || marketPulseQuery.isLoading || marketPulseQuery.isFetching

  const overviewItems: OverviewMetricItem[] = [
    {
      key: 'portfolio',
      title: 'Portfolio (PnL)',
      icon: 'pie-chart',
      iconColor: '#2563EB',
      valueSpec:
        readAddress && walletSummaryQuery.data ? { kind: 'compactUsd', value: totalUsd } : { kind: 'text', text: '—' },
      unitSpec: readAddress && walletSummaryQuery.data ? { kind: 'signedCompactUsd', value: unrealizedPnl } : undefined,
      unitColor: unrealizedPnl >= 0 ? (isDark ? '#34D399' : '#059669') : isDark ? '#FB7185' : '#E11D48',
      isLoading: isOverviewPortfolioLoading,
      onPress: () => router.push('./portfolio'),
    },
    {
      key: 'rent',
      title: 'Trapped Rent',
      icon: 'flame',
      iconColor: '#F59E0B',
      valueSpec:
        connectedAddress && rentScanQuery.data
          ? { kind: 'sol', value: reclaimableSol, decimals: 3 }
          : { kind: 'text', text: '—' },
      unitSpec: { kind: 'text', text: 'SOL' },
      isLoading: isOverviewRentLoading,
      onPress: () => router.push('./reclaim'),
    },
    {
      key: 'safety',
      title: 'Pool Safety',
      icon: 'shield-checkmark',
      iconColor: poolSafetyPct !== null && poolSafetyPct < 80 ? '#EF4444' : '#10B981',
      valueSpec: poolSafetyPct !== null ? { kind: 'percent', value: poolSafetyPct } : { kind: 'text', text: '—' },
      unitSpec: poolSafetyPct !== null ? { kind: 'text', text: poolSafetyPct >= 80 ? 'Safe' : 'Risk' } : undefined,
      unitColor:
        poolSafetyPct !== null && poolSafetyPct < 80
          ? isDark
            ? '#FB7185'
            : '#E11D48'
          : isDark
            ? '#34D399'
            : '#059669',
      isLoading: isOverviewPortfolioLoading,
      onPress: () => router.push('./portfolio'),
    },
    {
      key: 'pulse',
      title: 'Market Pulse',
      icon: 'pulse',
      iconColor: '#EF4444',
      valueSpec: fearAndGreed ? { kind: 'integer', value: fearAndGreed.value } : { kind: 'text', text: '—' },
      unitSpec: { kind: 'text', text: fearAndGreed ? shortenSentimentLabel(fearAndGreed.label) : 'F&G' },
      isLoading: isOverviewPulseLoading,
      onPress: handleRefreshAll,
    },
  ]

  const isHeroHeadlinePhase =
    !isSleepingPhase &&
    (headlineShownForKey === sleepKey || showQuickActions || isBriefScanning || Boolean(latestBriefReadout))
  const skyMood =
    !account && !isDemoEnabled
      ? 'sleeping'
      : isSleepingPhase
        ? 'sleeping'
        : isBriefScanning
          ? 'alert'
          : latestBriefReadout && !showQuickActions
            ? latestBriefReadout.wallyMood
            : moodResult.mood
  const targetAnimation: WallyAnimationName = isSleepingPhase ? 'Sleep' : 'Wally_Idle'

  // pageBgColor comes from useCSSVariable('--background') above

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ flexGrow: 1, backgroundColor: pageBgColor }}
      showsVerticalScrollIndicator={false}
      style={{ backgroundColor: pageBgColor }}
    >
      <View className="relative pb-6" style={{ paddingTop: insets.top + 16 }}>
        <SkyGradientBackdrop isDark={isDark} />

        {/* Top Wally Talks greeting — first Hey <name>, then animates to market/caretaker headline */}
        {isSleepingPhase ? (
          <AnimatedZzzText isDark={isDark} />
        ) : (
          <View className="items-center justify-center px-6 pt-4" style={{ minHeight: 80 }}>
            {!isHeroHeadlinePhase ? (
              <StaggeredTopLine
                className="text-center text-2xl font-extrabold tracking-tight"
                delayMs={120}
                style={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
                text={wallyGreeting}
                triggerKey={`greet:${readAddress ?? 'anon'}:${refreshEpoch}:${wakeStartedNonce ?? '0'}`}
              />
            ) : (
              <StaggeredTopLine
                className="text-center text-2xl font-extrabold tracking-tight"
                delayMs={40}
                style={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
                text={wallyTalkHeadline}
                triggerKey={`head:${readAddress ?? 'anon'}:${refreshEpoch}:${wallyTalkHeadline}`}
              />
            )}
          </View>
        )}

        {/* Larger centered 3D Wally seamlessly floating over gradient */}
        <Animated.View className="mt-1" style={wallyWiggleStyle}>
          <Wally3DView
            animationName={targetAnimation}
            cameraZ={3.9}
            height={350}
            mood={skyMood}
            oneShotTrigger={activeOneShotTrigger}
            onPressWally={handleTapWally}
            questionFace={showQuickActions && !isBriefScanning && !isSleepingPhase}
            showDebugChips={false}
            transparentBackground
          />
        </Animated.View>

        {/* Quick action tray triggered by tapping the 3D model; pushes Overview down smoothly */}
        {!isSleepingPhase ? (
          <QuickActionTray
            briefSignal={briefSignal}
            isDark={isDark}
            isScanning={isBriefScanning}
            onClose={() => setShowQuickActions(false)}
            onPressBriefMe={handlePressBriefMe}
            onPressPlaceholder={handlePressPlaceholderAction}
            visible={showQuickActions}
          />
        ) : null}

        {/* Overview 2x2 boxes */}
        <View className="mt-2 px-4" style={{ gap: 8 }}>
          <View className="flex-row" style={{ gap: 8 }}>
            <OverviewMetricBox isDark={isDark} item={overviewItems[0]!} />
            <OverviewMetricBox isDark={isDark} item={overviewItems[1]!} />
          </View>

          <View className="flex-row" style={{ gap: 8 }}>
            <OverviewMetricBox isDark={isDark} item={overviewItems[2]!} />
            <OverviewMetricBox isDark={isDark} item={overviewItems[3]!} />
          </View>

          <View className="pt-1">
            <CoinGeckoAttribution />
          </View>
        </View>
      </View>

      {/* Scrollable plan sections & live CoinGecko Crypto News below Overview */}
      <View className="px-4 pb-10" style={{ gap: 24 }}>
        {/* Caretaker quick dialogue chips + health score + contextual CTA */}
        <View style={{ gap: 12 }}>
          <View className="flex-row items-center justify-between">
            <Text className="text-xl font-bold text-neutral-900 dark:text-white">Caretaker Actions</Text>
            <Chip color={evaluation.score >= 60 ? 'success' : 'danger'} size="sm" variant="soft">
              <View className="flex-row items-center">
                <Chip.Label>Health </Chip.Label>
                <ChipAnimatedNumber format={{ maximumFractionDigits: 0 }} suffix="/100" value={evaluation.score} />
              </View>
            </Chip>
          </View>

          <DialogueChips activeChip={activeChip} onSelect={handleSelectChip} />

          {chipReply ? (
            <View
              className="gap-1.5 p-4"
              style={[
                styles.overviewBox,
                {
                  backgroundColor: primaryColor,
                  borderColor: isDark ? borderColor : '#FFFFFF',
                },
              ]}
            >
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-sm font-bold text-neutral-900 dark:text-white">{chipReply.headline}</Text>
                <Pressable accessibilityRole="button" onPress={() => setActiveChip(null)}>
                  <Text className="text-xs font-semibold text-blue-600 dark:text-blue-400">Dismiss</Text>
                </Pressable>
              </View>
              <Text className="font-normal text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
                {chipReply.message}
              </Text>
            </View>
          ) : null}

          {moodResult.ctaLabel ? (
            <Button isDisabled={isCheckingIn} onPress={() => void handlePressCta()} size="md">
              <Button.Label>{isCheckingIn ? 'Working...' : moodResult.ctaLabel}</Button.Label>
            </Button>
          ) : null}
        </View>

        <TrendingPoolsSection
          isDark={isDark}
          onInspectPoolMint={(mint) =>
            router.push({
              pathname: './portfolio',
              params: { inspectMint: mint },
            })
          }
          pools={marketPulseQuery.data?.trendingPools ?? []}
        />

        <CoinGeckoAttribution />
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  overviewBox: {
    borderRadius: 24,
    borderWidth: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 1,
  },
})
