import Ionicons from '@expo/vector-icons/Ionicons'
import { Alert } from 'heroui-native/alert'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { PressableFeedback } from 'heroui-native/pressable-feedback'
import { SkeletonGroup } from 'heroui-native/skeleton-group'
import { Tabs } from 'heroui-native/tabs'
import { TagGroup } from 'heroui-native/tag-group'
import { useState } from 'react'
import { Image, Linking, StyleSheet, Text, View } from 'react-native'
import { useCSSVariable } from 'uniwind'

import { AnimatedRelativeTime } from '@/components/animated-number'
import { ArrowUpRight, Refresh } from '@/components/icons/other-icons'
import type { BagCoinFilter, BagInsightItem } from '@/features/caretaker/insights-engine'
import { triggerChipHaptic } from '@/features/caretaker/lib/feedback'
import type { CryptoNewsItem } from '@/services/proxy-client'

type NewsTab = 'bags' | 'all'

const ALL_BAGS_TAG_ID = '__all_bags__'

function NewsCardSkeleton({ cardSurface }: { cardSurface: { backgroundColor: string; borderColor: string } }) {
  return (
    <View style={{ gap: 10 }}>
      {[0, 1, 2].map((idx) => (
        <Card className="p-4" key={idx} style={[styles.overviewCard, cardSurface]}>
          <SkeletonGroup className="flex-row items-center gap-3" isLoading variant="shimmer">
            <SkeletonGroup.Item className="h-14 w-14 rounded-2xl" />
            <View className="flex-1 gap-2">
              <SkeletonGroup.Item className="h-4 w-11/12 rounded-md" />
              <SkeletonGroup.Item className="h-4 w-3/4 rounded-md" />
              <SkeletonGroup.Item className="h-3 w-1/3 rounded-md" />
            </View>
          </SkeletonGroup>
        </Card>
      ))}
    </View>
  )
}

function NewsArticleCard({
  article,
  cardSurface,
  isDark,
  tintColor,
}: {
  article: CryptoNewsItem
  cardSurface: { backgroundColor: string; borderColor: string }
  isDark: boolean
  tintColor: string
}) {
  return (
    <PressableFeedback
      accessibilityHint="Opens article in browser"
      accessibilityRole="link"
      onPress={() => void Linking.openURL(article.url)}
      style={styles.pressableRadius}
    >
      <Card className="flex-row items-center gap-3 p-4" style={[styles.overviewCard, cardSurface]}>
        {article.imageUrl ? (
          <Image
            className="rounded-2xl bg-neutral-100 dark:bg-neutral-800"
            resizeMode="cover"
            source={{ uri: article.imageUrl }}
            style={{ width: 56, height: 56 }}
          />
        ) : (
          <View
            className="items-center justify-center rounded-2xl"
            style={{
              width: 56,
              height: 56,
              backgroundColor: isDark ? '#1F2937' : '#EFF6FF',
            }}
          >
            <Ionicons color={tintColor} name="newspaper-outline" size={22} />
          </View>
        )}

        <View className="flex-1 gap-1.5">
          <Card.Title className="text-sm font-bold leading-snug" numberOfLines={2}>
            {article.title}
          </Card.Title>
          <View className="flex-row flex-wrap items-center gap-2">
            <Chip color={article.type === 'guide' ? 'accent' : 'default'} size="sm" variant="soft">
              <Chip.Label>{article.type === 'guide' ? 'Guide' : article.sourceName}</Chip.Label>
            </Chip>
            <AnimatedRelativeTime className="font-normal text-xs text-muted" iso={article.postedAt} numberOfLines={1} />
          </View>
        </View>

        <ArrowUpRight color={isDark ? '#71717A' : '#94A3B8'} size={16} />
      </Card>
    </PressableFeedback>
  )
}

function NewsListBody({
  articles,
  isLoading,
  error,
  onRetry,
  emptyMessage,
  emptyActionLabel,
  onEmptyAction,
  cardSurface,
  isDark,
  tintColor,
}: {
  articles: CryptoNewsItem[]
  isLoading: boolean
  error: unknown
  onRetry: () => void
  emptyMessage: string
  emptyActionLabel?: string
  onEmptyAction?: () => void
  cardSurface: { backgroundColor: string; borderColor: string }
  isDark: boolean
  tintColor: string
}) {
  if (isLoading) {
    return <NewsCardSkeleton cardSurface={cardSurface} />
  }

  if (error) {
    return (
      <Alert status="danger">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>Unable to load CoinGecko news</Alert.Title>
          <Alert.Description>{error instanceof Error ? error.message : 'Please retry in a moment.'}</Alert.Description>
          <View className="pt-2">
            <Button onPress={onRetry} size="sm" variant="outline">
              <Button.Label>Retry News</Button.Label>
            </Button>
          </View>
        </Alert.Content>
      </Alert>
    )
  }

  if (articles.length === 0) {
    return (
      <Card className="gap-3 p-4" style={[styles.overviewCard, cardSurface]}>
        <Card.Description className="text-sm">{emptyMessage}</Card.Description>
        {emptyActionLabel && onEmptyAction ? (
          <Button onPress={onEmptyAction} size="sm" variant="secondary">
            <Button.Label>{emptyActionLabel}</Button.Label>
          </Button>
        ) : null}
      </Card>
    )
  }

  return (
    <View style={{ gap: 10 }}>
      {articles.slice(0, 6).map((article) => (
        <NewsArticleCard
          article={article}
          cardSurface={cardSurface}
          isDark={isDark}
          key={`${article.url}-${article.postedAt}`}
          tintColor={tintColor}
        />
      ))}
    </View>
  )
}

export function InsightsBagsSection({
  insights,
  coinFilters,
  selectedCoinId,
  onSelectCoinId,
  bagArticles,
  allArticles,
  isBagNewsLoading,
  isAllNewsLoading,
  bagNewsError,
  allNewsError,
  hasWalletContext,
  onRefreshBagNews,
  onRefreshAllNews,
  onInspectMint,
  isDark,
  tintColor,
}: {
  insights: BagInsightItem[]
  coinFilters: BagCoinFilter[]
  selectedCoinId: string | null
  onSelectCoinId: (coinId: string | null) => void
  bagArticles: CryptoNewsItem[]
  allArticles: CryptoNewsItem[]
  isBagNewsLoading: boolean
  isAllNewsLoading: boolean
  bagNewsError: unknown
  allNewsError: unknown
  hasWalletContext: boolean
  onRefreshBagNews: () => void
  onRefreshAllNews: () => void
  onInspectMint: (mint: string) => void
  isDark: boolean
  tintColor: string
}) {
  const [newsTab, setNewsTab] = useState<NewsTab>('bags')
  const [primaryColor, borderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  const cardSurface = {
    backgroundColor: primaryColor,
    borderColor: isDark ? borderColor : '#FFFFFF',
  }

  const activeTagKey = selectedCoinId ?? ALL_BAGS_TAG_ID

  return (
    <View style={{ gap: 22 }}>
      {/* 1. Personalized bag signals */}
      <View style={{ gap: 12 }}>
        <View>
          <Text className="text-xl font-bold text-neutral-900 dark:text-white">For Your Bags</Text>
          <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400">
            AI caretaker signals for your holdings
          </Text>
        </View>

        <View style={{ gap: 10 }}>
          {insights.map((insight) => {
            const iconName =
              insight.tone === 'warning'
                ? 'warning-outline'
                : insight.tone === 'positive'
                  ? 'trending-up-outline'
                  : 'analytics-outline'
            const iconColor =
              insight.tone === 'warning' ? '#D97706' : insight.tone === 'positive' ? '#059669' : tintColor

            const cardContent = (
              <Card className="flex-row items-start gap-3 p-4" style={[styles.overviewCard, cardSurface]}>
                <View
                  className="items-center justify-center rounded-xl"
                  style={{
                    width: 36,
                    height: 36,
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
                  <Card.Title className="text-sm font-bold">{insight.title}</Card.Title>
                  <Card.Description className="text-xs leading-4">{insight.detail}</Card.Description>
                </View>
                {insight.inspectMint ? (
                  <Ionicons
                    color={isDark ? '#71717A' : '#94A3B8'}
                    name="chevron-forward"
                    size={16}
                    style={{ marginTop: 8 }}
                  />
                ) : null}
              </Card>
            )

            if (insight.inspectMint) {
              return (
                <PressableFeedback
                  accessibilityRole="button"
                  key={insight.id}
                  onPress={() => onInspectMint(insight.inspectMint!)}
                  style={styles.pressableRadius}
                >
                  {cardContent}
                </PressableFeedback>
              )
            }

            return <View key={insight.id}>{cardContent}</View>
          })}
        </View>
      </View>

      {/* 2. CoinGecko News with HeroUI Tabs ("For Your Bags" & "All") */}
      <View style={{ gap: 12 }}>
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1">
            <Text className="text-xl font-bold text-neutral-900 dark:text-white">Crypto News</Text>
            <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400">
              {newsTab === 'bags'
                ? hasWalletContext
                  ? 'CoinGecko News filtered for tokens in your wallet'
                  : 'Showing Solana bag news · connect wallet for custom bags'
                : 'Global CoinGecko News wire across crypto'}
            </Text>
          </View>
          <Button
            accessibilityLabel="Refresh news"
            className="rounded-full"
            isIconOnly
            onPress={() => {
              triggerChipHaptic()
              if (newsTab === 'bags') {
                onRefreshBagNews()
              } else {
                onRefreshAllNews()
              }
            }}
            size="sm"
            variant="ghost"
          >
            <Refresh color={tintColor} size={16} />
          </Button>
        </View>

        <Tabs
          onValueChange={(nextTab) => {
            triggerChipHaptic()
            setNewsTab(nextTab as NewsTab)
          }}
          value={newsTab}
          variant="primary"
        >
          <Tabs.List className="w-full self-stretch">
            <Tabs.Indicator />
            <Tabs.Trigger className="flex-1" value="bags">
              <Tabs.Label className="text-sm font-semibold">For Your Bags</Tabs.Label>
            </Tabs.Trigger>
            <Tabs.Trigger className="flex-1" value="all">
              <Tabs.Label className="text-sm font-semibold">All</Tabs.Label>
            </Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content className="gap-3 pt-1" value="bags">
            {/* Token filter pills powered by HeroUI TagGroup */}
            <TagGroup
              onSelectionChange={(keys) => {
                const nextKey = Array.from(keys)[0]
                if (!nextKey || nextKey === ALL_BAGS_TAG_ID) {
                  onSelectCoinId(null)
                } else {
                  onSelectCoinId(String(nextKey))
                }
              }}
              selectedKeys={[activeTagKey]}
              selectionMode="single"
              size="sm"
              variant="surface"
            >
              <TagGroup.List>
                {coinFilters.map((filter) => {
                  const tagId = filter.id ?? ALL_BAGS_TAG_ID
                  return (
                    <TagGroup.Item id={tagId} key={tagId}>
                      <TagGroup.ItemLabel>{filter.label}</TagGroup.ItemLabel>
                    </TagGroup.Item>
                  )
                })}
              </TagGroup.List>
            </TagGroup>

            <NewsListBody
              articles={bagArticles}
              cardSurface={cardSurface}
              emptyActionLabel="Browse All News"
              emptyMessage="No recent CoinGecko headlines matched that token yet. Try All Bags or switch to All."
              error={bagNewsError}
              isDark={isDark}
              isLoading={isBagNewsLoading}
              onEmptyAction={() => setNewsTab('all')}
              onRetry={onRefreshBagNews}
              tintColor={tintColor}
            />
          </Tabs.Content>

          <Tabs.Content className="gap-3 pt-1" value="all">
            <NewsListBody
              articles={allArticles}
              cardSurface={cardSurface}
              emptyMessage="No global CoinGecko news headlines available right now."
              error={allNewsError}
              isDark={isDark}
              isLoading={isAllNewsLoading}
              onRetry={onRefreshAllNews}
              tintColor={tintColor}
            />
          </Tabs.Content>
        </Tabs>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  overviewCard: {
    borderRadius: 24,
    borderWidth: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 1,
  },
  pressableRadius: {
    borderRadius: 24,
  },
})
