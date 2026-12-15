import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Chip } from 'heroui-native/chip'
import { useMemo, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCSSVariable, useUniwind } from 'uniwind'

import { ChipAnimatedNumber } from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { DuotoneDownloadIcon } from '@/components/icons/duotone'
import {
  useCryptoNews,
  useMarketPulse,
  useRecentSolanaActivity,
  useRentScan,
  useWalletSummary,
  useWalletTrades,
} from '@/features/caretaker/data-access/use-wally-data'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS } from '@/features/caretaker/demo-wallet'
import { evaluateWalletHealth } from '@/features/caretaker/health-engine'
import {
  buildBagInsights,
  buildTradeCoachReport,
  extractBagCoinFilters,
  selectBagNewsArticles,
} from '@/features/caretaker/insights-engine'
import { triggerChipHaptic } from '@/features/caretaker/lib/feedback'
import { InsightsBagsSection } from '@/features/caretaker/ui/insights-bags-section'
import { InsightsRadarSection } from '@/features/caretaker/ui/insights-radar-section'
import { InsightsTradeCoachCard } from '@/features/caretaker/ui/insights-trade-coach-card'
import { TokenAuditModal } from '@/features/caretaker/ui/token-audit-modal'

export default function InsightsScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { account } = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const [pageBgColor, foregroundColor, tintColor] = useCSSVariable(['--background', '--foreground', '--accent']) as [
    string,
    string,
    string,
  ]

  const connectedAddress = account ? String(account.address) : null
  const readAddress = connectedAddress ?? (isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : null)

  const [selectedCoinId, setSelectedCoinId] = useState<string | null>(null)
  const [auditMint, setAuditMint] = useState<string | null>(null)

  const walletSummaryQuery = useWalletSummary(readAddress)
  const marketPulseQuery = useMarketPulse()
  const rentScanQuery = useRentScan(connectedAddress)
  const activityQuery = useRecentSolanaActivity(readAddress)
  const walletTradesQuery = useWalletTrades(readAddress, { perPage: 50 })
  const walletTrades = useMemo(
    () => walletTradesQuery.data?.pages.flatMap((p) => p.trades) ?? [],
    [walletTradesQuery.data],
  )

  const coinFilters = useMemo(() => extractBagCoinFilters(walletSummaryQuery.data ?? null), [walletSummaryQuery.data])
  const activeCoinFilterId = coinFilters.some((f) => f.id === selectedCoinId) ? selectedCoinId : null
  const primaryBagCoinId = coinFilters.find((f) => f.id !== null)?.id ?? 'solana'
  const bagTargetCoinId = activeCoinFilterId ?? primaryBagCoinId

  const bagNewsQuery = useCryptoNews(bagTargetCoinId, 10)
  const allNewsQuery = useCryptoNews(null, 10)

  const evaluation = useMemo(
    () =>
      evaluateWalletHealth(walletSummaryQuery.data ?? null, rentScanQuery.data ?? null, marketPulseQuery.data ?? null),
    [walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data],
  )

  const bagInsights = useMemo(
    () =>
      buildBagInsights({
        walletSummary: walletSummaryQuery.data ?? null,
        evaluation,
        marketPulse: marketPulseQuery.data ?? null,
      }),
    [walletSummaryQuery.data, evaluation, marketPulseQuery.data],
  )

  const bagArticles = useMemo(
    () =>
      selectBagNewsArticles({
        selectedCoinId: activeCoinFilterId,
        bagCoinArticles: bagNewsQuery.data?.articles ?? [],
        allArticles: allNewsQuery.data?.articles ?? [],
        coinFilters,
      }),
    [activeCoinFilterId, bagNewsQuery.data?.articles, allNewsQuery.data?.articles, coinFilters],
  )

  const tradeCoachReport = useMemo(
    () =>
      buildTradeCoachReport({
        activity: activityQuery.data ?? [],
        trades: walletTrades,
        walletSummary: walletSummaryQuery.data ?? null,
        marketPulse: marketPulseQuery.data ?? null,
        evaluation,
      }),
    [activityQuery.data, walletTrades, walletSummaryQuery.data, marketPulseQuery.data, evaluation],
  )

  const isRefreshing =
    marketPulseQuery.isFetching ||
    bagNewsQuery.isFetching ||
    allNewsQuery.isFetching ||
    (Boolean(readAddress) && (walletSummaryQuery.isFetching || activityQuery.isFetching))

  function handleRefreshAll() {
    triggerChipHaptic()
    void marketPulseQuery.refetch()
    void bagNewsQuery.refetch()
    void allNewsQuery.refetch()
    if (readAddress) {
      void walletSummaryQuery.refetch()
      void activityQuery.refetch()
    }
    if (connectedAddress) {
      void rentScanQuery.refetch()
    }
  }

  const fearAndGreed = marketPulseQuery.data?.fearAndGreed ?? null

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
          <CoinGeckoAttribution align="start" size="sm" />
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
          <Button
            accessibilityLabel="Refresh insights"
            className="rounded-full"
            isDisabled={isRefreshing}
            isIconOnly
            onPress={handleRefreshAll}
            size="sm"
            variant="secondary"
          >
            <DuotoneDownloadIcon color={foregroundColor} size={18} />
          </Button>
        </View>
      </View>

      {/* 1. For Your Bags (AI Insights & HeroUI Tabs News: For Your Bags / All) */}
      <InsightsBagsSection
        allArticles={allNewsQuery.data?.articles ?? []}
        allNewsError={allNewsQuery.error}
        bagArticles={bagArticles}
        bagNewsError={bagNewsQuery.error}
        coinFilters={coinFilters}
        hasWalletContext={Boolean(readAddress)}
        insights={bagInsights}
        isAllNewsLoading={allNewsQuery.isLoading}
        isBagNewsLoading={bagNewsQuery.isLoading && (activeCoinFilterId !== null || allNewsQuery.isLoading)}
        isDark={isDark}
        onInspectMint={(mint) => setAuditMint(mint)}
        onRefreshAllNews={() => void allNewsQuery.refetch()}
        onRefreshBagNews={() => {
          void bagNewsQuery.refetch()
          void allNewsQuery.refetch()
        }}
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
        isLoading={
          Boolean(readAddress) &&
          (walletSummaryQuery.isLoading || (walletTradesQuery.isLoading && activityQuery.isLoading))
        }
        onPressViewAllTrades={() => router.push('/(tabs)/(wallet)/trades')}
        report={tradeCoachReport}
      />

      <TokenAuditModal mint={auditMint} onClose={() => setAuditMint(null)} />
    </ScrollView>
  )
}
