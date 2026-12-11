import Ionicons from '@expo/vector-icons/Ionicons'
import { Chip } from 'heroui-native/chip'
import { Spinner } from 'heroui-native/spinner'
import { useMemo, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'

import { AnimatedPercent, AnimatedTokenPrice, AnimatedUsd } from '@/components/animated-number'
import { useCSSVariable } from 'uniwind'

import { classifyTrenchMover } from '@/features/caretaker/insights-engine'
import type { TrendingPoolItem } from '@/services/proxy-client'

type RadarFilter = 'safe' | 'all'
type RadarSort = 'momentum' | 'liquidity'

export function InsightsRadarSection({
  pools,
  isLoading,
  isDark,
  tintColor,
  onInspectMint,
}: {
  pools: TrendingPoolItem[]
  isLoading: boolean
  isDark: boolean
  tintColor: string
  onInspectMint: (mint: string) => void
}) {
  const [filterMode, setFilterMode] = useState<RadarFilter>('safe')
  const [sortBy, setSortBy] = useState<RadarSort>('momentum')

  const [backgroundColor, borderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  const cardSurface = {
    backgroundColor,
    borderColor,
  }

  const displayedPools = useMemo(() => {
    const withClass = pools.map((pool) => ({
      pool,
      verdict: classifyTrenchMover(pool),
    }))
    const filtered = filterMode === 'safe' ? withClass.filter((item) => item.pool.liquidityUsd >= 50_000) : withClass
    const sorted = [...filtered].sort((a, b) =>
      sortBy === 'liquidity'
        ? b.pool.liquidityUsd - a.pool.liquidityUsd
        : b.pool.priceChange24h - a.pool.priceChange24h,
    )
    return sorted.slice(0, 6)
  }, [pools, filterMode, sortBy])

  return (
    <View style={{ gap: 12 }}>
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1">
          <Text className="text-xl font-bold text-neutral-900 dark:text-white">Safe Trench Radar</Text>
          <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400">
            Solana 24h movers filtered for reserve depth · Tap to audit
          </Text>
        </View>
      </View>

      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <Pressable
            accessibilityRole="button"
            className="rounded-full border px-3 py-1.5"
            onPress={() => setFilterMode('safe')}
            style={{
              backgroundColor: filterMode === 'safe' ? (isDark ? '#064E3B' : '#ECFDF5') : cardSurface.backgroundColor,
              borderColor: filterMode === 'safe' ? (isDark ? '#10B981' : '#34D399') : cardSurface.borderColor,
            }}
          >
            <Text
              className="text-xs font-semibold"
              style={{
                color: filterMode === 'safe' ? (isDark ? '#6EE7B7' : '#047857') : isDark ? '#A1A1AA' : '#475569',
              }}
            >
              Safe ($50K+)
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            className="rounded-full border px-3 py-1.5"
            onPress={() => setFilterMode('all')}
            style={{
              backgroundColor: filterMode === 'all' ? (isDark ? '#1E293B' : '#E0F2FE') : cardSurface.backgroundColor,
              borderColor: filterMode === 'all' ? (isDark ? '#38BDF8' : '#7DD3FC') : cardSurface.borderColor,
            }}
          >
            <Text
              className="text-xs font-semibold"
              style={{
                color: filterMode === 'all' ? (isDark ? '#7DD3FC' : '#0369A1') : isDark ? '#A1A1AA' : '#475569',
              }}
            >
              All Movers
            </Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          className="flex-row items-center gap-1 rounded-full border px-2.5 py-1.5"
          onPress={() => setSortBy((prev) => (prev === 'momentum' ? 'liquidity' : 'momentum'))}
          style={cardSurface}
        >
          <Ionicons color={tintColor} name="swap-vertical" size={13} />
          <Text className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
            {sortBy === 'momentum' ? '24h %' : 'Depth'}
          </Text>
        </Pressable>
      </View>

      {isLoading ? (
        <View className="flex-row items-center gap-3 p-4" style={[styles.card, cardSurface]}>
          <Spinner color={tintColor} size="sm" />
          <Text className="font-normal text-sm text-neutral-500 dark:text-neutral-400">
            Scanning Solana movers via CoinGecko...
          </Text>
        </View>
      ) : displayedPools.length === 0 ? (
        <View className="gap-2 p-4" style={[styles.card, cardSurface]}>
          <Text className="font-normal text-sm text-neutral-500 dark:text-neutral-400">
            No Solana movers currently meet the $50K liquidity filter. Switch to All Movers to inspect risky pairs.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {displayedPools.map(({ pool, verdict }) => {
            const isPositive = pool.priceChange24h >= 0
            const chipColor = verdict.tier === 'safe' ? 'success' : verdict.tier === 'caution' ? 'warning' : 'danger'
            const symbol = pool.baseTokenSymbol ?? pool.name.split('/')[0]?.trim() ?? 'SOL'

            return (
              <Pressable
                accessibilityRole={pool.baseTokenMint ? 'button' : 'summary'}
                className="flex-row items-center gap-3 p-3.5"
                key={pool.poolAddress}
                onPress={() => {
                  if (pool.baseTokenMint) {
                    onInspectMint(pool.baseTokenMint)
                  }
                }}
                style={[styles.card, cardSurface]}
              >
                {pool.baseTokenImageUrl ? (
                  <Image
                    className="rounded-full bg-neutral-100 dark:bg-neutral-800"
                    resizeMode="cover"
                    source={{ uri: pool.baseTokenImageUrl }}
                    style={{ width: 38, height: 38 }}
                  />
                ) : (
                  <View
                    className="items-center justify-center rounded-full"
                    style={{
                      width: 38,
                      height: 38,
                      backgroundColor: isDark ? '#1E293B' : '#E0F2FE',
                    }}
                  >
                    <Text className="text-xs font-bold text-sky-600 dark:text-sky-300">{symbol.slice(0, 3)}</Text>
                  </View>
                )}

                <View className="flex-1 gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-sm font-bold text-neutral-900 dark:text-white" numberOfLines={1}>
                      {pool.name}
                    </Text>
                    <Chip color={chipColor} size="sm" variant="soft">
                      <Chip.Label>{verdict.badge}</Chip.Label>
                    </Chip>
                  </View>
                  <View className="flex-row items-center">
                    <AnimatedUsd
                      className="font-normal text-xs text-neutral-500 dark:text-neutral-400"
                      compact
                      smallDecimals={0}
                      suffix=" liq"
                      value={pool.liquidityUsd}
                    />
                    <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400"> · </Text>
                    <AnimatedUsd
                      className="font-normal text-xs text-neutral-500 dark:text-neutral-400"
                      compact
                      smallDecimals={0}
                      suffix=" 24h vol"
                      value={pool.volume24hUsd}
                    />
                  </View>
                </View>

                <View className="items-end gap-0.5">
                  <AnimatedTokenPrice
                    className="text-sm font-bold text-neutral-900 dark:text-white"
                    value={pool.priceUsd}
                  />
                  <AnimatedPercent
                    className="text-xs font-semibold"
                    decimals={1}
                    signed
                    style={{
                      color: isPositive ? (isDark ? '#34D399' : '#059669') : isDark ? '#FB7185' : '#E11D48',
                    }}
                    value={pool.priceChange24h}
                  />
                </View>

                {pool.baseTokenMint ? (
                  <Ionicons color={isDark ? '#71717A' : '#94A3B8'} name="chevron-forward" size={16} />
                ) : null}
              </Pressable>
            )
          })}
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
