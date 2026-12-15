import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { useCSSVariable, useUniwind } from 'uniwind'

import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import {
  DuotoneAlertsIcon,
  DuotoneCompassIcon,
  DuotoneFeaturedIcon,
  DuotoneSecureIcon,
  DuotoneUpIcon,
} from '@/components/icons/duotone'
import { buildWallyBriefReadouts } from '@/features/caretaker/brief-me'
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
import { SkyGradientBackdrop } from '@/features/caretaker/ui/wally-hero-backdrop'
import { pickReactionAnimation, type WallyAnimationName } from '@/features/caretaker/wally-animation'

const SCAN_DURATION_MS = 850

function BackArrowIcon({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Path d="M15.5 19l-7-7 7-7" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} />
    </Svg>
  )
}

export default function BriefMeScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { account } = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const briefIndex = useStore($briefIndex)
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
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
  const [auditMint, setAuditMint] = useState<string | null>(null)
  const [tapTrigger, setTapTrigger] = useState<{ name: WallyAnimationName; nonce: string | number } | null>(null)
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestReadoutRef = useRef(activeReadout)

  useEffect(() => {
    latestReadoutRef.current = activeReadout
  }, [activeReadout])

  useEffect(() => {
    playChirpSound()

    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current)
    }
    scanTimerRef.current = setTimeout(() => {
      const targetReadout = latestReadoutRef.current
      setScanPhase('ready')
      triggerMoodHaptic(targetReadout.wallyMood)
      setLatestBriefReadout(targetReadout)
    }, SCAN_DURATION_MS)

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

  function handleNextReadout() {
    triggerChipHaptic()
    advanceBriefIndex()
    setTapTrigger(null)
    setScanPhase('scanning')
    setScanEpoch((prev) => prev + 1)
  }

  function handleTapWally() {
    if (scanPhase === 'scanning') return
    triggerTapHaptic()
    playTapSound()
    const nextAnim = pickReactionAnimation(Date.now())
    setTapTrigger({ name: nextAnim, nonce: `tap:${Date.now()}` })
  }

  const isScanning = scanPhase === 'scanning'
  const activeMood = isScanning ? 'alert' : activeReadout.wallyMood
  const activeBaseAnim: WallyAnimationName = isScanning ? 'Mixamo_Nervously_Look_Around' : activeReadout.wallyAnimation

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
      <View className="relative flex-1 justify-between">
        <View className="relative pb-2">
          <SkyGradientBackdrop isDark={isDark} mood={activeMood} />

          {/* Back button only — icon only, no border or circle */}
          <View className="px-4" style={{ paddingTop: insets.top + 8 }}>
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => {
                triggerTapHaptic()
                router.back()
              }}
              style={({ pressed }) => [styles.backButton, { opacity: pressed ? 0.6 : 1 }]}
            >
              <BackArrowIcon color={foregroundColor} size={24} />
            </Pressable>
          </View>

          {/* Top Intel header text */}
          <View className="items-center justify-center px-6 pt-3" style={styles.headerTextSlot}>
            {isScanning ? (
              <Animated.View entering={FadeIn.duration(180)} key={`scan:${scanEpoch}`} style={styles.textBlock}>
                <Text
                  style={[
                    styles.scanningTitle,
                    {
                      color: isDark ? '#F8FAFC' : '#0F172A',
                    },
                  ]}
                >
                  Scanning market intel...
                </Text>
              </Animated.View>
            ) : (
              <Animated.View
                entering={FadeIn.duration(260)}
                key={`ready:${scanEpoch}:${activeReadout.id}`}
                style={styles.textBlock}
              >
                <Text
                  style={[
                    styles.headline,
                    {
                      color: isDark ? '#F8FAFC' : '#0F172A',
                    },
                  ]}
                >
                  {activeReadout.heroHeadline}
                </Text>

                <Text
                  style={[
                    styles.subtext,
                    {
                      color: isDark ? '#CBD5E1' : '#334155',
                    },
                  ]}
                >
                  {activeReadout.heroSubtext}
                </Text>
              </Animated.View>
            )}
          </View>

          {/* 3D Wally Stage — clean background, no circles, no shake */}
          <View className="mt-1 w-full">
            <Wally3DView
              animationName={activeBaseAnim}
              cameraZ={3.55}
              enableMotionReactions={false}
              height={295}
              mood={activeMood}
              oneShotTrigger={tapTrigger}
              onPressWally={handleTapWally}
              showDebugChips={false}
              transparentBackground
            />
          </View>
        </View>

        {/* Redesigned Intel Panel */}
        <View className="gap-4 px-4 pt-1">
          <View
            style={[
              styles.intelCard,
              {
                backgroundColor: primaryColor,
                borderColor,
              },
            ]}
          >
            {readouts.length > 1 ? (
              <View style={styles.deckRow}>
                <View style={styles.dotsRow}>
                  {readouts.map((item, idx) => {
                    const isActive = idx === activeIndex
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.dot,
                          {
                            backgroundColor: isActive ? accentColor : borderColor,
                            width: isActive ? 20 : 6,
                          },
                        ]}
                      />
                    )
                  })}
                </View>
                <Text style={[styles.deckCounter, { color: mutedColor }]}>
                  {`Intel ${activeIndex + 1} of ${readouts.length}`}
                </Text>
              </View>
            ) : null}

            {/* Static Stat Boxes (no box entrance animation) */}
            {!isScanning ? (
              <View style={styles.statsRow}>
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
                          : foregroundColor

                  return (
                    <View
                      key={stat.label}
                      style={[
                        styles.statBox,
                        {
                          backgroundColor: surfaceSecondaryColor,
                          borderColor,
                        },
                      ]}
                    >
                      <Text numberOfLines={1} style={[styles.statLabel, { color: mutedColor }]}>
                        {stat.label}
                      </Text>
                      <Text
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                        numberOfLines={1}
                        style={[styles.statValue, { color: valueColor }]}
                      >
                        {stat.value}
                      </Text>
                    </View>
                  )
                })}
              </View>
            ) : null}

            {/* Actions */}
            <View style={styles.actionsStack}>
              <Button isDisabled={isScanning} onPress={handleNextReadout} size="lg" variant="primary">
                <View className="flex-row items-center gap-2">
                  {activeReadout.mode === 'roast' ? (
                    <DuotoneAlertsIcon color="#FFFFFF" size={18} />
                  ) : (
                    <DuotoneFeaturedIcon color="#FFFFFF" size={18} />
                  )}
                  <Button.Label>{readouts.length > 1 ? 'Next Readout' : 'Scan Again'}</Button.Label>
                </View>
              </Button>

              {!isScanning && activeReadout.inspectMint ? (
                <Button
                  onPress={() => {
                    triggerChipHaptic()
                    setAuditMint(activeReadout.inspectMint!)
                  }}
                  size="md"
                  variant="secondary"
                >
                  <View className="flex-row items-center gap-2">
                    <DuotoneSecureIcon color={foregroundColor} size={17} />
                    <Button.Label>Audit Pool &amp; Top Holders</Button.Label>
                  </View>
                </Button>
              ) : null}

              {!isScanning && activeReadout.articleUrl ? (
                <Button
                  onPress={() => {
                    triggerChipHaptic()
                    void Linking.openURL(activeReadout.articleUrl!)
                  }}
                  size="md"
                  variant="secondary"
                >
                  <View className="flex-row items-center gap-2">
                    <DuotoneUpIcon color={foregroundColor} size={17} />
                    <Button.Label>Read Full Article</Button.Label>
                  </View>
                </Button>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  triggerChipHaptic()
                  router.push('/insights')
                }}
                style={({ pressed }) => [
                  styles.insightsLink,
                  {
                    backgroundColor: surfaceSecondaryColor,
                    borderColor,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <DuotoneCompassIcon color={foregroundColor} size={17} />
                <Text style={[styles.insightsLinkText, { color: foregroundColor }]}>Open Full Market Insights</Text>
              </Pressable>
            </View>
          </View>

          <CoinGeckoAttribution />
        </View>
      </View>

      <TokenAuditModal mint={auditMint} onClose={() => setAuditMint(null)} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  backButton: {
    alignItems: 'center',
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  headerTextSlot: {
    minHeight: 124,
  },
  textBlock: {
    alignItems: 'center',
    width: '100%',
  },
  scanningTitle: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 20,
    lineHeight: 28,
    maxWidth: 320,
    textAlign: 'center',
    width: '100%',
  },
  headline: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 22,
    letterSpacing: -0.3,
    lineHeight: 30,
    maxWidth: 340,
    textAlign: 'center',
    width: '100%',
  },
  subtext: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    maxWidth: 344,
    textAlign: 'center',
    width: '100%',
  },
  intelCard: {
    borderRadius: 24,
    borderWidth: 1,
    gap: 14,
    padding: 16,
  },
  deckRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dotsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  dot: {
    borderRadius: 999,
    height: 6,
  },
  deckCounter: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statBox: {
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  statLabel: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 11,
    lineHeight: 15,
  },
  statValue: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 16,
    lineHeight: 22,
    marginTop: 4,
  },
  actionsStack: {
    gap: 10,
  },
  insightsLink: {
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    paddingVertical: 13,
  },
  insightsLinkText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
  },
})
