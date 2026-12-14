import { useStore } from '@nanostores/react'
import { useQueryClient } from '@tanstack/react-query'
import { type Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { useToast } from 'heroui-native/toast'
import { useEffect, useMemo, useRef, useState } from 'react'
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

import { AnimatedNumber, AnimatedPercent, AnimatedSol, AnimatedUsd } from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { DuotoneIcon, type DuotoneIconName } from '@/components/icons/duotone'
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
import { updateAlertState } from '@/features/notifications/alert-state'
import { buildOpenedSnapshot } from '@/features/notifications/diff-engine'
import { syncDailyCheckInSchedule } from '@/features/notifications/notification-service'
import { maybePromptGuardAfterWin } from '@/features/notifications/use-notification-lifecycle'
import type { DialogueChipKind, WallyMood } from '@/features/caretaker/types'
import { CompanionSpeechBubble } from '@/features/caretaker/ui/companion-speech-bubble'
import { DialogueChips } from '@/features/caretaker/ui/dialogue-chips'
import { QuickActionTray } from '@/features/caretaker/ui/quick-action-tray'
import { TrendingPoolsSection } from '@/features/caretaker/ui/trending-pools-section'
import { Wally3DView } from '@/features/caretaker/ui/wally-3d-view'
import { WallyDetailSheet, type WallyDetailSheetMode } from '@/features/caretaker/ui/wally-detail-sheet'
import { SkyGradientBackdrop } from '@/features/caretaker/ui/wally-hero-backdrop'
import {
  getTapQuip,
  pickCompanionTapReaction,
  resolveWallyAnimation,
  type WallyAnimationName,
} from '@/features/caretaker/wally-animation'
import { getFearGreedBand, pickWallyLine, WALLY_DIALOGUE } from '@/features/caretaker/wally-dialogue'
import type { WallyMotionReaction } from '@/hooks/useGyroTilt'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useCSSVariable, useUniwind } from 'uniwind'

import { executeReclaimRentTransactions } from '@/features/rent/build-close-tx'
import { executeDailyCheckInTransaction } from '@/features/rent/checkin-tx'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'
import { syncWallyWidgetData } from '@/features/widget/sync-widget'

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
  icon: DuotoneIconName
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
          <DuotoneIcon color={item.iconColor} name={item.icon} size={20} />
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
  const pageBgColor = useCSSVariable('--background') as string
  const { toast } = useToast()
  const { playTapSound, playCelebrateSound, playChirpSound } = useWallyAudio()

  const isDemoEnabled = useStore($demoWalletEnabled)
  const isCelebrating = useStore($isCelebrating)
  const latestBriefReadout = useStore($latestBriefReadout)
  const briefIndex = useStore($briefIndex)
  const [activeChip, setActiveChip] = useState<DialogueChipKind | null>(null)
  const [chipTrigger, setChipTrigger] = useState<{ name: WallyAnimationName; nonce: string } | null>(null)
  const [motionReaction, setMotionReaction] = useState<WallyMotionReaction>(null)
  const [detailSheetMode, setDetailSheetMode] = useState<WallyDetailSheetMode | null>(null)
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
  const greetingKey = readAddress ?? 'anon'

  // Show "Hey <name>" first, then transition smoothly to market/caretaker headline
  useEffect(() => {
    const timer = setTimeout(() => {
      setHeadlineShownForKey(greetingKey)
    }, 1850)
    return () => clearTimeout(timer)
  }, [greetingKey])

  // Alternate between the resolved wallet state expression and wide-open Idle on a steady cycle
  useEffect(() => {
    if (!isInitialDataReady) return
    const interval = setInterval(() => {
      setStateCycleTick((t) => t + 1)
    }, 5200)
    return () => clearInterval(interval)
  }, [isInitialDataReady])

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

  // Play celebratory or mood expression once initial data arrives, alternating with Wally_Idle
  const autoStateTrigger = useMemo<{ name: WallyAnimationName; nonce: string } | null>(() => {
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
    if (showQuickActions && !isBriefScanning) return null
    if (preferTapTrigger && tapState) {
      return tapState.trigger
    }
    if (activeChip && chipTrigger) {
      return chipTrigger
    }
    return autoStateTrigger
  }, [showQuickActions, isBriefScanning, preferTapTrigger, tapState, activeChip, chipTrigger, autoStateTrigger])

  function triggerPetQuipReaction() {
    const nextCount = (tapState?.count ?? 0) + 1
    setActiveChip(null)
    setTapState({
      count: nextCount,
      trigger: { name: pickCompanionTapReaction(nextCount), nonce: nextCount },
    })
    setPreferTapTrigger(true)
    triggerTapHaptic()
    playTapSound()
  }

  function handleTapWally() {
    const nextOpen = !showQuickActions
    setShowQuickActions(nextOpen)
    if (nextOpen) {
      setPreferTapTrigger(false)
      triggerTapHaptic()
      playTapSound()
    } else {
      triggerPetQuipReaction()
    }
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

  function handlePressSweepRentAction() {
    triggerChipHaptic()
    setShowQuickActions(false)
    setDetailSheetMode('rent')
  }

  function handlePressMarketPulseAction() {
    triggerChipHaptic()
    setShowQuickActions(false)
    setDetailSheetMode('market_pulse')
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
    const nextChip = activeChip === chip ? null : chip
    setActiveChip(nextChip)
    setPreferTapTrigger(false)
    setShowQuickActions(false)
    triggerChipHaptic()

    if (nextChip) {
      const resolved = resolveWallyAnimation({
        mood: moodResult.mood,
        healthScore: evaluation.score,
        isScanningOrLoading: false,
        activeChip: nextChip,
        hasRentClaimable: emptyCount > 0,
        isExtremeFear: (fearAndGreed?.value ?? 50) <= 25,
      })
      const chipAnim: WallyAnimationName = resolved === 'Wally_Idle' ? 'Mixamo_Acknowledging' : resolved
      setChipTrigger({ name: chipAnim, nonce: `chip:${nextChip}:${Date.now()}` })
      if (nextChip === 'scan_rent' && emptyCount > 0) {
        setDetailSheetMode('rent')
      }
    } else {
      setChipTrigger(null)
    }

    if (chip === 'scan_rent' && connectedAddress) {
      void rentScanQuery.refetch()
    }
    if (chip === 'market_pulse') {
      void marketPulseQuery.refetch()
    }
  }

  async function handleReclaimRentFromSheet() {
    const emptyAccounts = rentScanQuery.data?.emptyAccounts ?? []
    if (!account || emptyAccounts.length === 0) return
    setIsCheckingIn(true)
    try {
      const signatures = await executeReclaimRentTransactions({
        account,
        client,
        emptyAccounts,
        getTransactionSigner: wallet.getTransactionSigner,
      })
      triggerCelebration()
      playCelebrateSound()
      setDetailSheetMode(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wally-rent-scan'] }),
        queryClient.invalidateQueries({ queryKey: ['get-balance'] }),
        queryClient.invalidateQueries({ queryKey: ['get-transaction-signatures'] }),
      ])
      toast.show({
        description: `Reclaimed ${reclaimableSol.toFixed(4)} SOL across ${signatures.length} tx.`,
        label: 'SOL Rent Reclaimed',
        placement: 'bottom',
        variant: 'success',
      })
      void maybePromptGuardAfterWin(toast)
    } catch (error) {
      toast.show({
        description: formatError(error),
        label: 'Reclaim Failed',
        placement: 'bottom',
        variant: 'danger',
      })
    } finally {
      setIsCheckingIn(false)
    }
  }

  async function handlePressCta() {
    if (moodResult.ctaAction === 'reclaim') {
      setDetailSheetMode('rent')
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
      shortMessage: moodResult.headline,
      updatedAt: new Date().toISOString(),
    })
  }, [
    isInitialDataReady,
    readAddress,
    connectedAddress,
    moodResult.mood,
    moodResult.headline,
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

    void updateAlertState((prevState) =>
      buildOpenedSnapshot({
        address: readAddress,
        prevState,
        walletSummary: walletSummaryQuery.data ?? null,
        rentScan: rentScanQuery.data ?? null,
        articles: newsQuery.data?.articles ?? [],
      }),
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

  const wallyDialogueLine = useMemo((): {
    headline: string
    subtext: string
    tagLabel: string | null
    canDismiss: boolean
    triggerKey: string
  } => {
    if (motionReaction === 'Wally_Shake_Mad') {
      return {
        headline: 'Whoa!! Easy fren!',
        subtext: 'Quit shaking me—my CoinGecko circuits are spinning!',
        tagLabel: 'Shaking',
        canDismiss: false,
        triggerKey: 'motion:shake',
      }
    }

    if (motionReaction === 'Wally_Tilt_Left' || motionReaction === 'Wally_Tilt_Right') {
      return {
        headline: 'Whoa, losing balance!',
        subtext: 'Level me out before I drop your SOL!',
        tagLabel: motionReaction === 'Wally_Tilt_Right' ? 'Tilted Right' : 'Tilted Left',
        canDismiss: false,
        triggerKey: `motion:${motionReaction}`,
      }
    }

    if (chipReply && activeChip) {
      const chipLabels: Record<DialogueChipKind, string> = {
        check_health: 'Check Health',
        scan_rent: 'Scan Rent',
        market_pulse: 'Market Pulse',
      }
      return {
        headline: chipReply.headline,
        subtext: chipReply.message,
        tagLabel: chipLabels[activeChip],
        canDismiss: true,
        triggerKey: `chip:${activeChip}:${chipReply.headline}`,
      }
    }

    if (isBriefScanning && latestBriefReadout) {
      return {
        headline: latestBriefReadout.heroHeadline,
        subtext: 'Scanning live CoinGecko insights & bag liquidity...',
        tagLabel: 'Scanning',
        canDismiss: false,
        triggerKey: `scan:${latestBriefReadout.id}`,
      }
    }

    if (showQuickActions) {
      return {
        headline: 'What you wana do mate?',
        subtext: briefSignal.hasRisk
          ? 'I spotted risk in your bags—tap Roast Me below or tap me again.'
          : 'Pick a quick action below, or tap me again for a quip.',
        tagLabel: 'Actions',
        canDismiss: false,
        triggerKey: 'quick-actions',
      }
    }

    if (preferTapTrigger && tapState) {
      const quip = getTapQuip(tapState.count)
      return {
        headline: quip.headline,
        subtext: quip.message,
        tagLabel: 'Pet Quip',
        canDismiss: true,
        triggerKey: `pet:${tapState.count}`,
      }
    }

    const isGreetingPhase =
      headlineShownForKey !== greetingKey && !latestBriefReadout && !showQuickActions && !isBriefScanning
    if (isGreetingPhase) {
      return {
        headline: wallyGreeting,
        subtext: isInitialDataReady
          ? 'Tap me, tilt your phone, or ask a question below.'
          : 'Syncing your Solana bags & live CoinGecko telemetry...',
        tagLabel: null,
        canDismiss: false,
        triggerKey: `greet:${readAddress ?? 'anon'}:${refreshEpoch}`,
      }
    }

    if (!isInitialDataReady) {
      return {
        headline: 'Checking your wallet...',
        subtext: 'Pulling live Solana balances, pool depth & Fear & Greed.',
        tagLabel: 'Syncing',
        canDismiss: false,
        triggerKey: `sync:${readAddress ?? 'anon'}:${refreshEpoch}`,
      }
    }

    if (latestBriefReadout) {
      return {
        headline: latestBriefReadout.heroHeadline,
        subtext: latestBriefReadout.heroSubtext,
        tagLabel: latestBriefReadout.mode === 'roast' ? 'Roast Me' : 'Brief Me',
        canDismiss: false,
        triggerKey: `brief:${latestBriefReadout.id}:${latestBriefReadout.heroHeadline}`,
      }
    }

    if (moodResult.mood === 'celebrating') {
      const line = pickWallyLine(WALLY_DIALOGUE.celebrating, { sol: reclaimableSol.toFixed(3) }, refreshEpoch)
      return {
        ...line,
        tagLabel: 'Celebrating',
        canDismiss: false,
        triggerKey: `cel:${line.headline}`,
      }
    }

    const thinToken = evaluation.thinLiquidityHoldings[0]
    if (thinToken) {
      const line = pickWallyLine(
        WALLY_DIALOGUE.risk.thinLiquidity,
        { symbol: thinToken.symbol, liq: formatCompactUsd(thinToken.liquidityUsd) },
        refreshEpoch,
      )
      return {
        ...line,
        tagLabel: 'Thin Pool',
        canDismiss: false,
        triggerKey: `thin:${thinToken.symbol}:${line.headline}`,
      }
    }

    const concentrated = evaluation.concentratedHoldings[0]
    if (concentrated && totalUsd > 0) {
      const pct = Math.round((concentrated.valueUsd / totalUsd) * 100)
      const line = pickWallyLine(
        WALLY_DIALOGUE.risk.highConcentration,
        { symbol: concentrated.symbol, pct },
        refreshEpoch,
      )
      return {
        ...line,
        tagLabel: 'Concentration',
        canDismiss: false,
        triggerKey: `conc:${concentrated.symbol}:${line.headline}`,
      }
    }

    if (evaluation.flags.some((f) => f.code === 'HEAVY_DRAWDOWN')) {
      const line = pickWallyLine(
        WALLY_DIALOGUE.risk.heavyDrawdown,
        { drawdown: formatCompactUsd(Math.abs(unrealizedPnl)) },
        refreshEpoch,
      )
      return {
        ...line,
        tagLabel: 'Drawdown',
        canDismiss: false,
        triggerKey: `drawdown:${line.headline}`,
      }
    }

    if (emptyCount > 0) {
      const line = pickWallyLine(
        WALLY_DIALOGUE.rent.found,
        { count: emptyCount, sol: reclaimableSol.toFixed(3) },
        refreshEpoch,
      )
      return {
        ...line,
        tagLabel: `${emptyCount} Empty ATAs`,
        canDismiss: false,
        triggerKey: `rent:${emptyCount}:${line.headline}`,
      }
    }

    if (moodResult.mood === 'sleeping') {
      const line = pickWallyLine(WALLY_DIALOGUE.sleeping, {}, refreshEpoch)
      return {
        ...line,
        tagLabel: null,
        canDismiss: false,
        triggerKey: `sleep:${line.headline}`,
      }
    }

    if (fearAndGreed && evaluation.flags.some((f) => f.code === 'MARKET_VOLATILITY')) {
      const band = getFearGreedBand(fearAndGreed.value)
      const line = pickWallyLine(WALLY_DIALOGUE.market[band], { fg: fearAndGreed.value }, refreshEpoch)
      return {
        ...line,
        tagLabel: `F&G ${fearAndGreed.value}`,
        canDismiss: false,
        triggerKey: `fg:${band}:${line.headline}`,
      }
    }

    const line = pickWallyLine(WALLY_DIALOGUE.healthy, { score: evaluation.score }, refreshEpoch)
    return {
      ...line,
      tagLabel: null,
      canDismiss: false,
      triggerKey: `healthy:${evaluation.score}:${line.headline}`,
    }
  }, [
    motionReaction,
    chipReply,
    activeChip,
    isBriefScanning,
    latestBriefReadout,
    showQuickActions,
    briefSignal.hasRisk,
    preferTapTrigger,
    tapState,
    headlineShownForKey,
    greetingKey,
    wallyGreeting,
    isInitialDataReady,
    readAddress,
    refreshEpoch,
    moodResult.mood,
    reclaimableSol,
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
      icon: 'wallet',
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
      icon: 'instant',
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
      icon: 'secure',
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
      icon: 'compass',
      iconColor: '#EF4444',
      valueSpec: fearAndGreed ? { kind: 'integer', value: fearAndGreed.value } : { kind: 'text', text: '—' },
      unitSpec: { kind: 'text', text: fearAndGreed ? shortenSentimentLabel(fearAndGreed.label) : 'F&G' },
      isLoading: isOverviewPulseLoading,
      onPress: handleRefreshAll,
    },
  ]

  const skyMood =
    !account && !isDemoEnabled
      ? 'sleeping'
      : isBriefScanning
        ? 'alert'
        : latestBriefReadout && !showQuickActions
          ? latestBriefReadout.wallyMood
          : moodResult.mood
  const targetAnimation: WallyAnimationName = 'Wally_Idle'

  // pageBgColor comes from useCSSVariable('--background') above

  const showBubbleAction = isInitialDataReady && !isBriefScanning && !motionReaction && !showQuickActions
  const bubbleActionMode: WallyDetailSheetMode = activeChip === 'scan_rent' && emptyCount > 0 ? 'rent' : 'market_pulse'

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ flexGrow: 1, backgroundColor: pageBgColor }}
      showsVerticalScrollIndicator={false}
      style={{ backgroundColor: pageBgColor }}
    >
      <View className="relative pb-6" style={{ paddingTop: insets.top + 12 }}>
        <SkyGradientBackdrop isDark={isDark} mood={skyMood} />

        {/* Interactive Companion Speech Bubble anchored above Wally */}
        <CompanionSpeechBubble
          actionLabel={showBubbleAction ? 'Tap to know more' : null}
          canDismiss={wallyDialogueLine.canDismiss}
          headline={wallyDialogueLine.headline}
          healthScore={isInitialDataReady ? evaluation.score : undefined}
          isDark={isDark}
          mood={skyMood}
          onDismiss={() => {
            setActiveChip(null)
            setChipTrigger(null)
            setPreferTapTrigger(false)
          }}
          onPressAction={() => {
            triggerChipHaptic()
            setDetailSheetMode(bubbleActionMode)
          }}
          onPressBubble={
            wallyDialogueLine.canDismiss
              ? () => {
                  setActiveChip(null)
                  setChipTrigger(null)
                  setPreferTapTrigger(false)
                }
              : triggerPetQuipReaction
          }
          subtext={wallyDialogueLine.subtext}
          tagLabel={wallyDialogueLine.tagLabel}
          triggerKey={wallyDialogueLine.triggerKey}
        />

        {/* Larger centered 3D Wally seamlessly floating over mood-reactive gradient */}
        <Animated.View style={wallyWiggleStyle}>
          <Wally3DView
            animationName={targetAnimation}
            cameraZ={3.9}
            height={325}
            mood={skyMood}
            onMotionReaction={setMotionReaction}
            oneShotTrigger={activeOneShotTrigger}
            onPressWally={handleTapWally}
            questionFace={showQuickActions && !isBriefScanning}
            showDebugChips={false}
            transparentBackground
          />
        </Animated.View>

        {/* Quick action tray triggered by tapping the 3D model; pushes chips & Overview down smoothly */}
        <QuickActionTray
          briefSignal={briefSignal}
          emptyCount={emptyCount}
          fearAndGreedValue={fearAndGreed?.value ?? null}
          isDark={isDark}
          isScanning={isBriefScanning}
          onClose={() => setShowQuickActions(false)}
          onPressBriefMe={handlePressBriefMe}
          onPressGuard={() => {
            triggerChipHaptic()
            setShowQuickActions(false)
            router.push('/settings')
          }}
          onPressMarketPulse={handlePressMarketPulseAction}
          onPressSweepRent={handlePressSweepRentAction}
          reclaimableSol={reclaimableSol}
          visible={showQuickActions}
        />

        {/* Dialogue chips directly under Wally so asking a question updates his bubble & pose in-place */}
        <View className="mb-4 px-4 pt-1">
          <DialogueChips activeChip={activeChip} onSelect={handleSelectChip} />
        </View>

        {/* Overview 2x2 boxes */}
        <View className="mt-1 px-4" style={{ gap: 8 }}>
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

      {/* Scrollable caretaker CTA & trending pools below Overview */}
      <View className="px-4 pb-10" style={{ gap: 20 }}>
        {moodResult.ctaLabel ? (
          <Button isDisabled={isCheckingIn} onPress={() => void handlePressCta()} size="md">
            <Button.Label>{isCheckingIn ? 'Working...' : moodResult.ctaLabel}</Button.Label>
          </Button>
        ) : null}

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
      </View>

      <WallyDetailSheet
        evaluation={evaluation}
        isConnected={Boolean(account)}
        isDark={isDark}
        isDemoEnabled={isDemoEnabled}
        isRentScanning={rentScanQuery.isLoading || rentScanQuery.isFetching}
        isSubmittingTx={isCheckingIn}
        marketPulse={marketPulseQuery.data ?? null}
        mode={detailSheetMode}
        onClose={() => setDetailSheetMode(null)}
        onConnectWallet={() => void wallet.connect()}
        onDailyCheckIn={() => void handlePressCta()}
        onInspectPoolMint={(mint) =>
          router.push({
            pathname: './portfolio',
            params: { inspectMint: mint },
          })
        }
        onOpenInsights={() => router.push('/insights')}
        onOpenPortfolio={() => router.push('./portfolio')}
        onReclaimRent={() => void handleReclaimRentFromSheet()}
        onSwitchMode={setDetailSheetMode}
        poolSafetyPct={poolSafetyPct}
        rentScan={rentScanQuery.data ?? null}
        walletSummary={walletSummaryQuery.data ?? null}
      />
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
