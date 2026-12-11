import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Chip } from 'heroui-native/chip'
import { useMemo, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { ChipAnimatedNumber } from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import {
  useCryptoNews,
  useMarketPulse,
  useRecentSolanaActivity,
  useRentScan,
  useWalletSummary,
} from '@/features/caretaker/data-access/use-wally-data'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS } from '@/features/caretaker/demo-wallet'
import { evaluateWalletHealth } from '@/features/caretaker/health-engine'
import { buildBagInsights, buildTradeCoachReport, extractBagCoinFilters } from '@/features/caretaker/insights-engine'
import { triggerChipHaptic } from '@/features/caretaker/lib/feedback'
import { InsightsBagsSection } from '@/features/caretaker/ui/insights-bags-section'
import { InsightsRadarSection } from '@/features/caretaker/ui/insights-radar-section'
import { InsightsTradeCoachCard } from '@/features/caretaker/ui/insights-trade-coach-card'
import { TokenAuditModal } from '@/features/caretaker/ui/token-audit-modal'
import { Refresh } from '@/components/icons/other-icons'
import { useCSSVariable, useUniwind } from 'uniwind'

export default function InsightsScreen() {
  const insets = useSafeAreaInsets()
  const { account } = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const [pageBgColor, primaryColor, borderColor, tintColor] = useCSSVariable([
    '--background',
    '--surface',
    '--border',
    '--accent',
  ]) as [string, string, string, string]

  const connectedAddress = account ? String(account.address) : null
  const readAddress = connectedAddress ?? (isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : null)

  const [selectedCoinId, setSelectedCoinId] = useState<string | null>(null)
  const [auditMint, setAuditMint] = useState<string | null>(null)

  const walletSummaryQuery = useWalletSummary(readAddress)
  const marketPulseQuery = useMarketPulse()
  const rentScanQuery = useRentScan(connectedAddress)
  const newsQuery = useCryptoNews(selectedCoinId, 8)
  const activityQuery = useRecentSolanaActivity(readAddress)

  const evaluation = useMemo(
    () =>
      evaluateWalletHealth(walletSummaryQuery.data ?? null, rentScanQuery.data ?? null, marketPulseQuery.data ?? null),
    [walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data],
  )

  const coinFilters = useMemo(() => extractBagCoinFilters(walletSummaryQuery.data ?? null), [walletSummaryQuery.data])

  const activeCoinFilterId = coinFilters.some((f) => f.id === selectedCoinId) ? selectedCoinId : null

  const bagInsights = useMemo(
    () =>
      buildBagInsights({
        walletSummary: walletSummaryQuery.data ?? null,
        evaluation,
        marketPulse: marketPulseQuery.data ?? null,
      }),
    [walletSummaryQuery.data, evaluation, marketPulseQuery.data],
  )

  const tradeCoachReport = useMemo(
    () =>
      buildTradeCoachReport({
        activity: activityQuery.data ?? [],
        walletSummary: walletSummaryQuery.data ?? null,
        marketPulse: marketPulseQuery.data ?? null,
        evaluation,
      }),
    [activityQuery.data, walletSummaryQuery.data, marketPulseQuery.data, evaluation],
  )

  const isRefreshing =
    marketPulseQuery.isFetching ||
    newsQuery.isFetching ||
    (Boolean(readAddress) && (walletSummaryQuery.isFetching || activityQuery.isFetching))

  function handleRefreshAll() {
    triggerChipHaptic()
    void marketPulseQuery.refetch()
    void newsQuery.refetch()
    if (readAddress) {
      void walletSummaryQuery.refetch()
      void activityQuery.refetch()
    }
    if (connectedAddress) {
      void rentScanQuery.refetch()
    }
  }

  const fearAndGreed = marketPulseQuery.data?.fearAndGreed ?? null
  const cardSurface = {
    backgroundColor: primaryColor,
    borderColor,
  }

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{
        paddingTop: insets.top + 14,
        paddingHorizontal: 16,
        paddingBottom: 28,
        gap: 24,
        backgroundColor: pageBgColor,
      }}
      refreshControl={<RefreshControl onRefresh={handleRefreshAll} refreshing={isRefreshing} tintColor={tintColor} />}
      showsVerticalScrollIndicator={false}
      style={{ backgroundColor: pageBgColor }}
    >
      {/* Screen Header */}
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1">
          <Text className="text-3xl font-extrabold tracking-tight text-neutral-900 dark:text-white">Insights</Text>
          <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400">
            Smart bag intelligence, safe Solana movers &amp; trade coach
          </Text>
        </View>

        <View className="flex-row items-center gap-2">
          {fearAndGreed ? (
            <Chip
              color={fearAndGreed.value <= 25 ? 'danger' : fearAndGreed.value >= 70 ? 'warning' : 'default'}
              size="sm"
              variant="soft"
            >
              <View className="flex-row items-center">
                <Chip.Label>F&amp;G </Chip.Label>
                <ChipAnimatedNumber format={{ maximumFractionDigits: 0 }} value={fearAndGreed.value} />
              </View>
            </Chip>
          ) : null}
          <Pressable
            accessibilityLabel="Refresh insights"
            accessibilityRole="button"
            className="rounded-full border p-2"
            disabled={isRefreshing}
            onPress={handleRefreshAll}
            style={[styles.refreshBtn, cardSurface]}
          >
            <Refresh color={tintColor} size={18} />
          </Pressable>
        </View>
      </View>

      {/* 1. For Your Bags (AI Insights & News) */}
      <InsightsBagsSection
        articles={newsQuery.data?.articles ?? []}
        coinFilters={coinFilters}
        insights={bagInsights}
        isDark={isDark}
        isNewsLoading={newsQuery.isLoading}
        newsError={newsQuery.error}
        onInspectMint={(mint) => setAuditMint(mint)}
        onRefreshNews={() => void newsQuery.refetch()}
        onSelectCoinId={(coinId) => {
          triggerChipHaptic()
          setSelectedCoinId(coinId)
        }}
        selectedCoinId={activeCoinFilterId}
        tintColor={tintColor}
      />

      {/* 2. Safe Trench Radar (Solana Movers) */}
      <InsightsRadarSection
        isDark={isDark}
        isLoading={marketPulseQuery.isLoading}
        onInspectMint={(mint) => setAuditMint(mint)}
        pools={marketPulseQuery.data?.trendingPools ?? []}
        tintColor={tintColor}
      />

      {/* 3. Wally's Trade Coach */}
      <InsightsTradeCoachCard
        hasWalletContext={Boolean(readAddress)}
        isDark={isDark}
        isLoading={Boolean(readAddress) && (walletSummaryQuery.isLoading || activityQuery.isLoading)}
        report={tradeCoachReport}
      />

      {/* 4. CoinGecko Attribution Footer */}
      <View className="pt-1">
        <CoinGeckoAttribution />
      </View>

      <TokenAuditModal mint={auditMint} onClose={() => setAuditMint(null)} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  refreshBtn: {
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
})
