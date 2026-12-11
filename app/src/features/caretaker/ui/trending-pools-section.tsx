import Ionicons from '@expo/vector-icons/Ionicons'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { AnimatedPercent, AnimatedTokenPrice, AnimatedUsd } from '@/components/animated-number'
import { useCSSVariable } from 'uniwind'

import type { TrendingPoolItem } from '@/services/proxy-client'

export function TrendingPoolsSection({
  pools,
  isDark,
  onInspectPoolMint,
}: {
  pools: TrendingPoolItem[]
  isDark: boolean
  onInspectPoolMint: (mint: string) => void
}) {
  const [backgroundColor, borderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  if (pools.length === 0) return null

  const cardSurface = {
    backgroundColor,
    borderColor: isDark ? borderColor : '#FFFFFF',
  }

  return (
    <View style={{ gap: 12 }}>
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-xl font-bold text-neutral-900 dark:text-white">Trending Solana Pools</Text>
          <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400">
            Top 24h momentum · Tap to inspect security
          </Text>
        </View>
      </View>

      <View style={{ gap: 10 }}>
        {pools.slice(0, 4).map((pool) => {
          const isPositive = pool.priceChange24h >= 0
          return (
            <Pressable
              accessibilityRole={pool.baseTokenMint ? 'button' : 'summary'}
              className="flex-row items-center justify-between gap-3 p-4"
              key={pool.poolAddress}
              onPress={() => {
                if (pool.baseTokenMint) {
                  onInspectPoolMint(pool.baseTokenMint)
                }
              }}
              style={[styles.card, cardSurface]}
            >
              <View className="flex-1 gap-0.5">
                <Text className="text-sm font-bold text-neutral-900 dark:text-white" numberOfLines={1}>
                  {pool.name}
                </Text>
                <View className="flex-row items-center">
                  <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
                    {`${pool.baseTokenName ?? pool.baseTokenSymbol ?? 'Solana Pool'} · `}
                  </Text>
                  <AnimatedUsd
                    className="font-normal text-xs text-neutral-500 dark:text-neutral-400"
                    compact
                    kDecimals={0}
                    mDecimals={1}
                    smallDecimals={0}
                    suffix=" liq"
                    value={pool.liquidityUsd}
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
                  style={{ color: isPositive ? (isDark ? '#34D399' : '#059669') : isDark ? '#FB7185' : '#E11D48' }}
                  suffix="% (24h)"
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
})
