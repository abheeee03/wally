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

import { CustomizeIcon } from '@/components/icons/customize'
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
import { CryptoNewsSection } from '@/features/caretaker/ui/crypto-news-section'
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

interface OverviewMetricItem {
  key: string
  title: string
  icon: IoniconName
  iconColor: string
  value: string
  unit?: string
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

function OverviewMetricBox({ isDark, item }: { isDark: boolean; item: OverviewMetricItem }) {
  const [primaryColor, borderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  return (
    <Pressable
      accessibilityRole={item.onPress ? 'button' : 'summary'}
      className="flex-1 justify-between p-4"
      onPress={item.onPress}
      style={[
        styles.overviewBox,
        {
          backgroundColor: primaryColor,
          borderColor,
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
  const [pageBgColor, primaryColor, borderColor, tintColor] = useCSSVariable([
    '--background',
    '--surface',
    '--border',
    '--accent',
  ]) as [string, string, string, string]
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

    if (stateAnim === 'Idle' || stateAnim === 'Sleep') return null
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
      trigger: { name: 'Walk', nonce: nextCount },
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

  const { headline: wallyTalkHeadline, subtext: wallyTalkSubline } = useMemo(() => {
    if (!isInitialDataReady) {
      return { headline: 'Checking your wallet...', subtext: null as string | null }
    }

    if (isBriefScanning && latestBriefReadout) {
      return {
        headline: latestBriefReadout.heroHeadline,
        subtext: latestBriefReadout.heroSubtext,
      }
    }

    if (showQuickActions) {
      return {
        headline: 'What you wana do mate?',
        subtext: null as string | null,
      }
    }

    if (latestBriefReadout) {
      return {
        headline: latestBriefReadout.heroHeadline,
        subtext: latestBriefReadout.heroSubtext,
      }
    }

    if (moodResult.mood === 'celebrating') {
      return pickWallyLine(WALLY_DIALOGUE.celebrating, { sol: reclaimableSol.toFixed(3) }, refreshEpoch)
    }

    const thinToken = evaluation.thinLiquidityHoldings[0]
    if (thinToken) {
      return pickWallyLine(
        WALLY_DIALOGUE.risk.thinLiquidity,
        { symbol: thinToken.symbol, liq: formatCompactUsd(thinToken.liquidityUsd) },
        refreshEpoch,
      )
    }

    const concentrated = evaluation.concentratedHoldings[0]
    if (concentrated && totalUsd > 0) {
      const pct = Math.round((concentrated.valueUsd / totalUsd) * 100)
      return pickWallyLine(WALLY_DIALOGUE.risk.highConcentration, { symbol: concentrated.symbol, pct }, refreshEpoch)
    }

    if (evaluation.flags.some((f) => f.code === 'HEAVY_DRAWDOWN')) {
      return pickWallyLine(
        WALLY_DIALOGUE.risk.heavyDrawdown,
        { drawdown: formatCompactUsd(Math.abs(unrealizedPnl)) },
        refreshEpoch,
      )
    }

    if (emptyCount > 0) {
      return pickWallyLine(
        WALLY_DIALOGUE.rent.found,
        { count: emptyCount, sol: reclaimableSol.toFixed(3) },
        refreshEpoch,
      )
    }

    if (moodResult.mood === 'sleeping') {
      return pickWallyLine(WALLY_DIALOGUE.sleeping, {}, refreshEpoch)
    }

    if (fearAndGreed && evaluation.flags.some((f) => f.code === 'MARKET_VOLATILITY')) {
      const band = getFearGreedBand(fearAndGreed.value)
      return pickWallyLine(WALLY_DIALOGUE.market[band], { fg: fearAndGreed.value }, refreshEpoch)
    }

    return pickWallyLine(WALLY_DIALOGUE.healthy, { score: evaluation.score }, refreshEpoch)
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
      value: readAddress && walletSummaryQuery.data ? formatCompactUsd(totalUsd) : '—',
      unit: readAddress && walletSummaryQuery.data ? formatSignedUsd(unrealizedPnl) : undefined,
      unitColor: unrealizedPnl >= 0 ? (isDark ? '#34D399' : '#059669') : isDark ? '#FB7185' : '#E11D48',
      isLoading: isOverviewPortfolioLoading,
      onPress: () => router.push('./portfolio'),
    },
    {
      key: 'rent',
      title: 'Trapped Rent',
      icon: 'flame',
      iconColor: '#F59E0B',
      value: connectedAddress && rentScanQuery.data ? reclaimableSol.toFixed(3) : '—',
      unit: 'SOL',
      isLoading: isOverviewRentLoading,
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
      isLoading: isOverviewPortfolioLoading,
      onPress: () => router.push('./portfolio'),
    },
    {
      key: 'pulse',
      title: 'Market Pulse',
      icon: 'pulse',
      iconColor: '#EF4444',
      value: fearAndGreed ? `${fearAndGreed.value}` : '—',
      unit: fearAndGreed ? shortenSentimentLabel(fearAndGreed.label) : 'F&G',
      isLoading: isOverviewPulseLoading,
      onPress: handleRefreshAll,
    },
  ]

  const isInstantHeroSwap = showQuickActions || isBriefScanning || Boolean(latestBriefReadout)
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
  const targetAnimation: WallyAnimationName = isSleepingPhase ? 'Sleep' : 'Idle'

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

        {/* Top-right floating Customize button */}
        <Pressable
          accessibilityLabel="Customize Wally appearance"
          accessibilityRole="button"
          className="absolute right-4 z-10 flex-row items-center gap-1.5 rounded-full border px-3 py-1.5"
          onPress={() => {
            triggerChipHaptic()
            router.push('/customize')
          }}
          style={{
            backgroundColor: isDark ? 'rgba(35,35,37,0.85)' : 'rgba(255,255,255,0.88)',
            borderColor,
            top: insets.top + 12,
          }}
        >
          <CustomizeIcon color={tintColor} size={16} />
          <Text className="text-xs font-bold" style={{ color: isDark ? '#FAFAFA' : '#111827' }}>
            Customize
          </Text>
        </Pressable>

        {/* Top Wally Talks greeting — animated Zzz while sleeping, then staggered dialogue once API data loads */}
        {isSleepingPhase ? (
          <AnimatedZzzText isDark={isDark} />
        ) : (
          <View className="items-center justify-center px-6 pt-4" style={{ minHeight: 92 }}>
            <StaggeredTopLine
              className="text-base font-semibold"
              delayMs={150}
              style={{ color: isDark ? '#BAE6FD' : '#334155' }}
              text={wallyGreeting}
              triggerKey={`greet:${readAddress ?? 'anon'}:${refreshEpoch}:${wakeStartedNonce ?? '0'}`}
            />
            <StaggeredTopLine
              className="mt-1 text-center text-2xl font-extrabold tracking-tight"
              delayMs={isInstantHeroSwap ? 40 : 650}
              style={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
              text={wallyTalkHeadline}
              triggerKey={`head:${readAddress ?? 'anon'}:${refreshEpoch}:${wallyTalkHeadline}`}
            />
            {wallyTalkSubline ? (
              <StaggeredTopLine
                className="mt-1 text-center text-xs font-medium"
                delayMs={isInstantHeroSwap ? 160 : 1150}
                numberOfLines={2}
                style={{ color: isDark ? '#94A3B8' : '#475569' }}
                text={wallyTalkSubline}
                triggerKey={`sub:${readAddress ?? 'anon'}:${refreshEpoch}:${wallyTalkSubline}`}
              />
            ) : null}
          </View>
        )}

        {/* Larger centered 3D Wally seamlessly floating over gradient */}
        <Animated.View className="mt-1" style={wallyWiggleStyle}>
          <Wally3DView
            animationName={targetAnimation}
            cameraZ={3.65}
            height={325}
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
        <View className="mt-2 px-4" style={{ gap: 14 }}>
          <Text className="text-2xl font-bold text-neutral-900 dark:text-white">Overview</Text>

          <View className="flex-row" style={{ gap: 12 }}>
            <OverviewMetricBox isDark={isDark} item={overviewItems[0]!} />
            <OverviewMetricBox isDark={isDark} item={overviewItems[1]!} />
          </View>

          <View className="flex-row" style={{ gap: 12 }}>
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
              {`Health ${evaluation.score}/100`}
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
                  borderColor,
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

        <CryptoNewsSection
          articles={newsQuery.data?.articles ?? []}
          error={newsQuery.error}
          isDark={isDark}
          isFetching={newsQuery.isFetching}
          isLoading={newsQuery.isLoading}
          onRefresh={() => void newsQuery.refetch()}
          tintColor={tintColor}
        />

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
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 1,
  },
})
