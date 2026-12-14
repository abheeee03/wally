import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Chip } from 'heroui-native/chip'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { AnimatedNumber, AnimatedPercent, AnimatedSol, AnimatedUsd } from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { buildWallyBriefReadouts, type BriefNumericSpec } from '@/features/caretaker/brief-me'
import { $briefIndex, advanceBriefIndex, setLatestBriefReadout } from '@/features/caretaker/brief-me-store'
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
import { TokenAuditModal } from '@/features/caretaker/ui/token-audit-modal'
import { Wally3DView } from '@/features/caretaker/ui/wally-3d-view'
import { SkyGradientBackdrop, StaggeredTopLine } from '@/features/caretaker/ui/wally-hero-backdrop'
import { pickReactionAnimation, type WallyAnimationName } from '@/features/caretaker/wally-animation'
import {
  DuotoneAlertsIcon,
  DuotoneCompassIcon,
  DuotoneDownloadIcon,
  DuotoneFeaturedIcon,
  DuotoneSecureIcon,
  DuotoneUpIcon,
} from '@/components/icons/duotone'
import { useCSSVariable, useUniwind } from 'uniwind'

export default function BriefMeScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { account } = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const briefIndex = useStore($briefIndex)
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const [pageBgColor, primaryColor, borderColor, foregroundColor, tintColor] = useCSSVariable([
    '--background',
    '--surface',
    '--border',
    '--foreground',
    '--accent',
  ]) as [string, string, string, string, string]
  const { playChirpSound, playTapSound } = useWallyAudio()

  const connectedAddress = account ? String(account.address) : null
  const readAddress = connectedAddress ?? (isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : null)

  const walletSummaryQuery = useWalletSummary(readAddress)
  const marketPulseQuery = useMarketPulse()
  const rentScanQuery = useRentScan(connectedAddress)
  const newsQuery = useCryptoNews(null, 8)

  const evaluation = useMemo(
    () =>
      evaluateWalletHealth(walletSummaryQuery.data ?? null, rentScanQuery.data ?? null, marketPulseQuery.data ?? null),
    [walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data],
  )

  const readouts = useMemo(
    () =>
      buildWallyBriefReadouts({
        walletSummary: walletSummaryQuery.data ?? null,
        evaluation,
        marketPulse: marketPulseQuery.data ?? null,
        articles: newsQuery.data?.articles ?? [],
        rentScan: rentScanQuery.data ?? null,
      }),
    [walletSummaryQuery.data, evaluation, marketPulseQuery.data, newsQuery.data?.articles, rentScanQuery.data],
  )

  const activeIndex = Math.abs(briefIndex) % readouts.length
  const activeReadout = readouts[activeIndex]!

  const [scanPhase, setScanPhase] = useState<'scanning' | 'ready'>('scanning')
  const [scanEpoch, setScanEpoch] = useState(0)
  const [wiggleNonce, setWiggleNonce] = useState(1)
  const [auditMint, setAuditMint] = useState<string | null>(null)
  const [tapTrigger, setTapTrigger] = useState<{ name: WallyAnimationName; nonce: string | number } | null>({
    name: 'Walk',
    nonce: 'scan:0',
  })
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestReadoutRef = useRef(activeReadout)

  useEffect(() => {
    latestReadoutRef.current = activeReadout
  }, [activeReadout])

  const wiggleRotate = useSharedValue(0)
  const wiggleScale = useSharedValue(1)
  const radarPulse = useSharedValue(0.85)
  const radarOpacity = useSharedValue(0.35)

  useEffect(() => {
    if (wiggleNonce === 0) return
    wiggleRotate.value = withSequence(
      withTiming(-6.5, { duration: 75, easing: Easing.inOut(Easing.quad) }),
      withTiming(6.5, { duration: 90, easing: Easing.inOut(Easing.quad) }),
      withTiming(-5, { duration: 85, easing: Easing.inOut(Easing.quad) }),
      withTiming(5, { duration: 85, easing: Easing.inOut(Easing.quad) }),
      withTiming(-2.5, { duration: 75, easing: Easing.inOut(Easing.quad) }),
      withTiming(0, { duration: 90, easing: Easing.out(Easing.quad) }),
    )
    wiggleScale.value = withSequence(
      withTiming(1.05, { duration: 160, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 280, easing: Easing.out(Easing.quad) }),
    )
  }, [wiggleNonce, wiggleRotate, wiggleScale])

  useEffect(() => {
    radarPulse.value = withRepeat(
      withSequence(
        withTiming(1.16, { duration: 1000, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.88, { duration: 1000, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    )
    radarOpacity.value = withRepeat(
      withSequence(
        withTiming(0.55, { duration: 1000, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.18, { duration: 1000, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    )
  }, [radarOpacity, radarPulse])

  useEffect(() => {
    playChirpSound()

    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current)
    }
    scanTimerRef.current = setTimeout(() => {
      const targetReadout = latestReadoutRef.current
      setScanPhase('ready')
      setTapTrigger({
        name: targetReadout.wallyAnimation,
        nonce: `reveal:${scanEpoch}:${targetReadout.id}`,
      })
      triggerMoodHaptic(targetReadout.wallyMood)
      setLatestBriefReadout(targetReadout)
    }, 900)

    return () => {
      if (scanTimerRef.current) {
        clearTimeout(scanTimerRef.current)
        scanTimerRef.current = null
      }
    }
  }, [scanEpoch, playChirpSound])

  useEffect(() => {
    if (scanPhase === 'ready') {
      setLatestBriefReadout(activeReadout)
    }
  }, [activeReadout, scanPhase])

  const wallyWiggleStyle = useAnimatedStyle(() => ({
    transform: [{ rotateZ: `${wiggleRotate.value}deg` }, { scale: wiggleScale.value }],
  }))

  const radarRingStyle = useAnimatedStyle(() => ({
    opacity: radarOpacity.value,
    transform: [{ scale: radarPulse.value }],
  }))

  function startNewScan(nextEpoch: number) {
    setScanPhase('scanning')
    setTapTrigger({ name: 'Walk', nonce: `scan:${nextEpoch}` })
    setWiggleNonce((n) => n + 1)
    setScanEpoch(nextEpoch)
  }

  function handleNextReadout() {
    triggerChipHaptic()
    advanceBriefIndex()
    startNewScan(scanEpoch + 1)
  }

  function handleRescan() {
    triggerChipHaptic()
    void marketPulseQuery.refetch()
    void newsQuery.refetch()
    if (readAddress) {
      void walletSummaryQuery.refetch()
    }
    startNewScan(scanEpoch + 1)
  }

  function handleTapWally() {
    if (scanPhase === 'scanning') return
    triggerTapHaptic()
    playTapSound()
    setWiggleNonce((n) => n + 1)
    const nextAnim = pickReactionAnimation(Date.now())
    setTapTrigger({ name: nextAnim, nonce: `tap:${Date.now()}` })
  }

  const isScanning = scanPhase === 'scanning'
  const activeMood = isScanning ? 'alert' : activeReadout.wallyMood
  const activeBaseAnim: WallyAnimationName = isScanning ? 'Mixamo_Nervously_Look_Around' : activeReadout.wallyAnimation
  const auraColor = isScanning ? '#F59E0B' : activeReadout.mode === 'roast' ? '#EF4444' : tintColor

  const chipColor = isScanning ? 'warning' : activeReadout.mode === 'roast' ? 'danger' : 'accent'

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{
        flexGrow: 1,
        backgroundColor: pageBgColor,
        paddingBottom: insets.bottom + 24,
      }}
      showsVerticalScrollIndicator={false}
      style={{ backgroundColor: pageBgColor }}
    >
      <View className="relative pb-4 pt-4">
        <SkyGradientBackdrop isDark={isDark} mood={activeMood} />

        {/* Status badge & animated Wally Gen-Z readout */}
        <View className="items-center px-6 pt-2" style={{ minHeight: 132 }}>
          <Chip color={chipColor} size="sm" variant="soft">
            <Chip.Label>
              {isScanning ? 'Scanning CoinGecko /insights...' : `${activeReadout.badge} · ${activeReadout.sourceTag}`}
            </Chip.Label>
          </Chip>

          <View className="mt-3 items-center">
            <StaggeredTopLine
              className="text-center text-2xl font-extrabold tracking-tight"
              delayMs={50}
              style={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
              text={isScanning ? 'Sniffing pools & CoinGecko alpha...' : activeReadout.heroHeadline}
              triggerKey={`brief-head:${scanPhase}:${scanEpoch}:${activeReadout.id}`}
            />
            <StaggeredTopLine
              className="mt-2 text-center text-sm font-medium leading-relaxed"
              delayMs={180}
              style={{ color: isDark ? '#CBD5E1' : '#334155' }}
              text={
                isScanning
                  ? 'Checking your thin-pool exposure, liquidity depth, and /insights feed.'
                  : activeReadout.heroSubtext
              }
              triggerKey={`brief-sub:${scanPhase}:${scanEpoch}:${activeReadout.id}`}
            />
          </View>
        </View>

        {/* Wally 3D stage with scanning aura & wiggle */}
        <View className="relative mt-1 items-center justify-center">
          <Animated.View
            pointerEvents="none"
            style={[
              radarRingStyle,
              {
                position: 'absolute',
                width: 220,
                height: 220,
                borderRadius: 999,
                borderWidth: 2,
                borderColor: auraColor,
                backgroundColor: `${auraColor}18`,
              },
            ]}
          />

          <Animated.View className="w-full" style={wallyWiggleStyle}>
            <Wally3DView
              animationName={activeBaseAnim}
              cameraZ={3.55}
              height={320}
              mood={activeMood}
              oneShotTrigger={tapTrigger}
              onPressWally={handleTapWally}
              showDebugChips={false}
              transparentBackground
            />
          </Animated.View>
        </View>
      </View>

      {/* Metrics & Action Controls */}
      <View className="px-4 pt-2" style={{ gap: 16 }}>
        {!isScanning ? (
          <Animated.View
            className="flex-row"
            entering={FadeInDown.duration(320).springify().damping(17)}
            style={{ gap: 10 }}
          >
            {activeReadout.stats.map((stat) => {
              const valueColor =
                stat.tone === 'danger'
                  ? isDark
                    ? '#FB7185'
                    : '#E11D48'
                  : stat.tone === 'warning'
                    ? isDark
                      ? '#FBBF24'
                      : '#D97706'
                    : stat.tone === 'success'
                      ? isDark
                        ? '#34D399'
                        : '#059669'
                      : isDark
                        ? '#F8FAFC'
                        : '#0F172A'

              return (
                <View
                  className="flex-1 p-3.5"
                  key={stat.label}
                  style={[
                    styles.statCard,
                    {
                      backgroundColor: primaryColor,
                      borderColor,
                    },
                  ]}
                >
                  <Text className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
                    {stat.label}
                  </Text>
                  <BriefStatValue numeric={stat.numeric} text={stat.value} valueColor={valueColor} />
                </View>
              )
            })}
          </Animated.View>
        ) : null}

        {/* Primary interactive controls */}
        <View style={{ gap: 10 }}>
          <View className="flex-row" style={{ gap: 10 }}>
            <Button className="flex-1" isDisabled={isScanning} onPress={handleNextReadout} size="md" variant="primary">
              <View className="flex-row items-center gap-1.5">
                {activeReadout.mode === 'roast' ? (
                  <DuotoneAlertsIcon color="#FFFFFF" size={16} />
                ) : (
                  <DuotoneFeaturedIcon color="#FFFFFF" size={16} />
                )}
                <Button.Label>{readouts.length > 1 ? 'Next Readout' : 'Scan Again'}</Button.Label>
              </View>
            </Button>

            <Button className="flex-1" isDisabled={isScanning} onPress={handleRescan} size="md" variant="outline">
              <View className="flex-row items-center gap-1.5">
                <DuotoneDownloadIcon color={foregroundColor} size={16} />
                <Button.Label>Re-scan Live</Button.Label>
              </View>
            </Button>
          </View>

          {activeReadout.inspectMint ? (
            <Button
              onPress={() => {
                triggerChipHaptic()
                setAuditMint(activeReadout.inspectMint!)
              }}
              size="md"
              variant="secondary"
            >
              <View className="flex-row items-center gap-1.5">
                <DuotoneSecureIcon color={foregroundColor} size={16} />
                <Button.Label>Audit Pool &amp; Top Holders</Button.Label>
              </View>
            </Button>
          ) : null}

          {activeReadout.articleUrl ? (
            <Button
              onPress={() => {
                triggerChipHaptic()
                void Linking.openURL(activeReadout.articleUrl!)
              }}
              size="md"
              variant="secondary"
            >
              <View className="flex-row items-center gap-1.5">
                <DuotoneUpIcon color={foregroundColor} size={16} />
                <Button.Label>Read Full Article</Button.Label>
              </View>
            </Button>
          ) : null}

          <Pressable
            accessibilityRole="button"
            className="items-center justify-center rounded-2xl border py-3"
            onPress={() => {
              triggerChipHaptic()
              router.push('/insights')
            }}
            style={{
              backgroundColor: primaryColor,
              borderColor,
            }}
          >
            <View className="flex-row items-center gap-1.5">
              <DuotoneCompassIcon color={foregroundColor} size={16} />
              <Text className="text-sm font-semibold text-neutral-900 dark:text-white">
                Open Full CoinGecko /insights
              </Text>
            </View>
          </Pressable>
        </View>

        <View className="pt-1">
          <CoinGeckoAttribution />
        </View>
      </View>

      <TokenAuditModal mint={auditMint} onClose={() => setAuditMint(null)} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  statCard: {
    borderRadius: 20,
    borderWidth: 1,
  },
})

function BriefStatValue({
  numeric,
  text,
  valueColor,
}: {
  numeric?: BriefNumericSpec
  text: string
  valueColor: string
}) {
  if (!numeric) {
    return (
      <Text className="mt-1 text-base font-bold" numberOfLines={1} style={{ color: valueColor }}>
        {text}
      </Text>
    )
  }

  const className = 'mt-1 text-base font-bold'
  const style = { color: valueColor }

  switch (numeric.kind) {
    case 'compactUsd':
      return (
        <AnimatedUsd
          className={className}
          compact
          signed={numeric.signed}
          smallDecimals={0}
          style={style}
          value={numeric.value}
        />
      )
    case 'percent':
      return (
        <AnimatedPercent
          className={className}
          decimals={numeric.decimals}
          signed={numeric.signed}
          style={style}
          value={numeric.value}
        />
      )
    case 'sol':
      return <AnimatedSol className={className} decimals={numeric.decimals} style={style} value={numeric.value} />
    case 'integer':
      return (
        <AnimatedNumber
          className={className}
          format={{ maximumFractionDigits: 0 }}
          style={style}
          suffix={numeric.suffix}
          value={numeric.value}
        />
      )
  }
}
