import { Button } from 'heroui-native/button'
import { Chip } from 'heroui-native/chip'
import { Spinner } from 'heroui-native/spinner'
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native'

import { AnimatedRelativeTime } from '@/components/animated-number'
import { DuotoneDownloadIcon, DuotoneMessagesIcon, DuotoneUpIcon } from '@/components/icons/duotone'
import { useCSSVariable } from 'uniwind'

import type { CryptoNewsItem } from '@/services/proxy-client'

export function CryptoNewsSection({
  articles,
  isLoading,
  isFetching,
  error,
  isDark,
  tintColor,
  onRefresh,
}: {
  articles: CryptoNewsItem[]
  isLoading: boolean
  isFetching: boolean
  error: unknown
  isDark: boolean
  tintColor: string
  onRefresh: () => void
}) {
  const [backgroundColor, borderColor, foregroundColor] = useCSSVariable(['--surface', '--border', '--foreground']) as [
    string,
    string,
    string,
  ]
  const cardSurface = {
    backgroundColor,
    borderColor: isDark ? borderColor : '#FFFFFF',
  }

  return (
    <View style={{ gap: 12 }}>
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-xl font-bold text-neutral-900 dark:text-white">Crypto News</Text>
          <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400">
            Latest headlines via CoinGecko News API
          </Text>
        </View>
        <Pressable
          accessibilityLabel="Refresh news"
          accessibilityRole="button"
          className="rounded-full p-2"
          disabled={isFetching}
          onPress={onRefresh}
          style={[styles.refreshPill, cardSurface]}
        >
          <DuotoneDownloadIcon color={foregroundColor} size={18} />
        </Pressable>
      </View>

      {isLoading ? (
        <View className="flex-row items-center gap-3 p-4" style={[styles.card, cardSurface]}>
          <Spinner color={tintColor} size="sm" />
          <Text className="font-normal text-sm text-neutral-500 dark:text-neutral-400">
            Fetching CoinGecko news feed...
          </Text>
        </View>
      ) : error ? (
        <View className="gap-2.5 p-4" style={[styles.card, cardSurface]}>
          <Text className="text-sm font-semibold text-rose-600 dark:text-rose-400">
            {error instanceof Error ? error.message : 'Unable to load crypto news'}
          </Text>
          <Button onPress={onRefresh} size="sm" variant="outline">
            <Button.Label>Retry News</Button.Label>
          </Button>
        </View>
      ) : articles.length === 0 ? (
        <View className="p-4" style={[styles.card, cardSurface]}>
          <Text className="font-normal text-sm text-neutral-500 dark:text-neutral-400">
            No news articles available right now.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {articles.slice(0, 6).map((article) => (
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
                  style={{ width: 64, height: 64 }}
                />
              ) : (
                <View
                  className="items-center justify-center rounded-xl bg-neutral-100 dark:bg-neutral-800"
                  style={{ width: 64, height: 64 }}
                >
                  <DuotoneMessagesIcon color={foregroundColor} size={24} />
                </View>
              )}

              <View className="flex-1 gap-1.5">
                <Text className="text-sm font-semibold leading-snug text-neutral-900 dark:text-white" numberOfLines={2}>
                  {article.title}
                </Text>
                <View className="flex-row items-center gap-2">
                  <View className="flex-1 flex-row items-center">
                    <Text className="font-medium text-xs text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
                      {`${article.sourceName} · `}
                    </Text>
                    <AnimatedRelativeTime
                      className="font-medium text-xs text-neutral-500 dark:text-neutral-400"
                      iso={article.postedAt}
                      numberOfLines={1}
                    />
                  </View>
                  {article.type === 'guide' ? (
                    <Chip color="accent" size="sm" variant="soft">
                      Guide
                    </Chip>
                  ) : null}
                </View>
              </View>

              <DuotoneUpIcon color={isDark ? '#71717A' : '#94A3B8'} size={16} />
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
    borderWidth: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 1,
  },
  refreshPill: {
    borderWidth: 1,
  },
})
