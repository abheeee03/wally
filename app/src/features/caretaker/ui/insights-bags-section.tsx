import Ionicons from '@expo/vector-icons/Ionicons'
import { Button } from 'heroui-native/button'
import { Chip } from 'heroui-native/chip'
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ArrowUpRight } from '@/components/icons/other-icons'
import { useCSSVariable } from 'uniwind'

import type { BagCoinFilter, BagInsightItem } from '@/features/caretaker/insights-engine'
import type { CryptoNewsItem } from '@/services/proxy-client'

function formatRelativeTime(iso: string): string {
  const timestamp = Date.parse(iso)
  if (!Number.isFinite(timestamp)) return 'Recent'
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSeconds < 60) return 'Just now'
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  return `${diffDays}d ago`
}

export function InsightsBagsSection({
  insights,
  coinFilters,
  selectedCoinId,
  onSelectCoinId,
  articles,
  isNewsLoading,
  newsError,
  onRefreshNews,
  onInspectMint,
  isDark,
  tintColor,
}: {
  insights: BagInsightItem[]
  coinFilters: BagCoinFilter[]
  selectedCoinId: string | null
  onSelectCoinId: (coinId: string | null) => void
  articles: CryptoNewsItem[]
  isNewsLoading: boolean
  newsError: unknown
  onRefreshNews: () => void
  onInspectMint: (mint: string) => void
  isDark: boolean
  tintColor: string
}) {
  const [backgroundColor, borderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  const cardSurface = {
    backgroundColor,
    borderColor,
  }

  return (
    <View style={{ gap: 12 }}>
      <View>
        <Text className="text-xl font-bold text-neutral-900 dark:text-white">For Your Bags</Text>
        <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400">
          AI caretaker signals &amp; filtered CoinGecko News for your holdings
        </Text>
      </View>

      {/* Personalized bag signals */}
      <View style={{ gap: 8 }}>
        {insights.map((insight) => {
          const iconName =
            insight.tone === 'warning'
              ? 'warning-outline'
              : insight.tone === 'positive'
                ? 'trending-up-outline'
                : 'analytics-outline'
          const iconColor = insight.tone === 'warning' ? '#D97706' : insight.tone === 'positive' ? '#059669' : tintColor

          return (
            <Pressable
              accessibilityRole={insight.inspectMint ? 'button' : 'summary'}
              className="flex-row items-start gap-3 p-3.5"
              key={insight.id}
              onPress={() => {
                if (insight.inspectMint) {
                  onInspectMint(insight.inspectMint)
                }
              }}
              style={[styles.card, cardSurface]}
            >
              <View
                className="items-center justify-center rounded-xl"
                style={{
                  width: 34,
                  height: 34,
                  backgroundColor:
                    insight.tone === 'warning'
                      ? isDark
                        ? '#2A1F0D'
                        : '#FEF3C7'
                      : insight.tone === 'positive'
                        ? isDark
                          ? '#0D261B'
                          : '#D1FAE5'
                        : isDark
                          ? '#1E293B'
                          : '#E0F2FE',
                }}
              >
                <Ionicons color={iconColor} name={iconName} size={18} />
              </View>
              <View className="flex-1 gap-0.5">
                <Text className="text-sm font-bold text-neutral-900 dark:text-white">{insight.title}</Text>
                <Text className="font-normal text-xs leading-4 text-neutral-500 dark:text-neutral-400">
                  {insight.detail}
                </Text>
              </View>
              {insight.inspectMint ? (
                <Ionicons
                  color={isDark ? '#71717A' : '#94A3B8'}
                  name="chevron-forward"
                  size={16}
                  style={{ marginTop: 8 }}
                />
              ) : null}
            </Pressable>
          )
        })}
      </View>

      {/* Token filter pills for CoinGecko News API */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View className="flex-row items-center gap-2 py-0.5">
          {coinFilters.map((filter) => {
            const active = selectedCoinId === filter.id
            return (
              <Pressable
                accessibilityRole="button"
                className="rounded-full border px-3 py-1.5"
                key={filter.id ?? 'all'}
                onPress={() => onSelectCoinId(filter.id)}
                style={{
                  backgroundColor: active ? (isDark ? '#1E293B' : '#E0F2FE') : cardSurface.backgroundColor,
                  borderColor: active ? (isDark ? '#38BDF8' : '#7DD3FC') : cardSurface.borderColor,
                }}
              >
                <Text
                  className="text-xs font-semibold"
                  style={{ color: active ? (isDark ? '#7DD3FC' : '#0369A1') : isDark ? '#A1A1AA' : '#475569' }}
                >
                  {filter.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </ScrollView>

      {/* Filtered articles list */}
      {isNewsLoading ? (
        <View className="flex-row items-center gap-3 p-4" style={[styles.card, cardSurface]}>
          <ActivityIndicator color={tintColor} size="small" />
          <Text className="font-normal text-sm text-neutral-500 dark:text-neutral-400">
            Loading bag news from CoinGecko...
          </Text>
        </View>
      ) : newsError ? (
        <View className="gap-2.5 p-4" style={[styles.card, cardSurface]}>
          <Text className="text-sm font-semibold text-rose-600 dark:text-rose-400">
            {newsError instanceof Error ? newsError.message : 'Unable to load filtered news'}
          </Text>
          <Button onPress={onRefreshNews} size="sm" variant="outline">
            <Button.Label>Retry News</Button.Label>
          </Button>
        </View>
      ) : articles.length === 0 ? (
        <View className="p-4" style={[styles.card, cardSurface]}>
          <Text className="font-normal text-sm text-neutral-500 dark:text-neutral-400">
            No recent CoinGecko headlines matched that token yet. Try All Bags or SOL.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {articles.slice(0, 5).map((article) => (
            <Pressable
              accessibilityHint="Opens article in browser"
              accessibilityRole="link"
              className="flex-row items-center gap-3 p-3.5"
              key={`${article.url}-${article.postedAt}`}
              onPress={() => void Linking.openURL(article.url)}
              style={[styles.card, cardSurface]}
            >
              {article.imageUrl ? (
                <Image
                  className="rounded-xl bg-neutral-100 dark:bg-neutral-800"
                  resizeMode="cover"
                  source={{ uri: article.imageUrl }}
                  style={{ width: 52, height: 52 }}
                />
              ) : (
                <View
                  className="items-center justify-center rounded-xl"
                  style={{
                    width: 52,
                    height: 52,
                    backgroundColor: isDark ? '#1F2937' : '#EFF6FF',
                  }}
                >
                  <Ionicons color={tintColor} name="newspaper-outline" size={20} />
                </View>
              )}

              <View className="flex-1 gap-1">
                <Text className="text-sm font-bold leading-snug text-neutral-900 dark:text-white" numberOfLines={2}>
                  {article.title}
                </Text>
                <View className="flex-row items-center gap-2">
                  <Chip color={article.type === 'guide' ? 'accent' : 'default'} size="sm" variant="soft">
                    <Chip.Label>{article.type === 'guide' ? 'Guide' : article.sourceName}</Chip.Label>
                  </Chip>
                  <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
                    {formatRelativeTime(article.postedAt)}
                  </Text>
                </View>
              </View>

              <ArrowUpRight color={isDark ? '#71717A' : '#94A3B8'} size={16} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 1,
  },
})
