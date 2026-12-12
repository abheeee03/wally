import Ionicons from '@expo/vector-icons/Ionicons'
import { Avatar } from 'heroui-native/avatar'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { PressableFeedback } from 'heroui-native/pressable-feedback'
import { Select } from 'heroui-native/select'
import { SkeletonGroup } from 'heroui-native/skeleton-group'
import { Tabs } from 'heroui-native/tabs'
import { useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useCSSVariable } from 'uniwind'

import { AnimatedPercent, AnimatedTokenPrice, AnimatedUsd } from '@/components/animated-number'
import { classifyTrenchMover } from '@/features/caretaker/insights-engine'
import { triggerChipHaptic } from '@/features/caretaker/lib/feedback'
import type { TrendingPoolItem } from '@/services/proxy-client'

type RadarFilter = 'safe' | 'all'
type RadarSort = 'momentum' | 'liquidity'

const SORT_OPTIONS: { value: RadarSort; label: string; description: string }[] = [
  { value: 'momentum', label: '24h %', description: 'Highest 24h price change first' },
  { value: 'liquidity', label: 'Depth', description: 'Deepest pool reserve USD first' },
]

export function InsightsRadarSection({
  pools,
  isLoading,
  isDark,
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

  const [primaryColor, borderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  const cardSurface = {
    backgroundColor: primaryColor,
    borderColor: isDark ? borderColor : '#FFFFFF',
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

  const activeSortOption = SORT_OPTIONS.find((opt) => opt.value === sortBy) ?? SORT_OPTIONS[0]!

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

      {/* Filter & Sort Controls powered by HeroUI Tabs + Select */}
      <View className="flex-row items-center justify-between gap-2">
        <Tabs
          className="flex-1"
          onValueChange={(value) => {
            triggerChipHaptic()
            setFilterMode(value as RadarFilter)
          }}
          value={filterMode}
          variant="primary"
        >
          <Tabs.List className="w-full self-stretch">
            <Tabs.Indicator />
            <Tabs.Trigger className="flex-1" value="safe">
              <Tabs.Label className="text-xs font-semibold">Safe ($50K+)</Tabs.Label>
            </Tabs.Trigger>
            <Tabs.Trigger className="flex-1" value="all">
              <Tabs.Label className="text-xs font-semibold">All Movers</Tabs.Label>
            </Tabs.Trigger>
          </Tabs.List>
        </Tabs>

        <Select
          onValueChange={(option) => {
            if (option) {
              triggerChipHaptic()
              setSortBy(option.value as RadarSort)
            }
          }}
          value={{ label: activeSortOption.label, value: activeSortOption.value }}
        >
          <Select.Trigger className="h-9 min-h-0 rounded-full px-3 py-1.5">
            <Select.Value className="text-xs font-semibold" placeholder="Sort" />
            <Select.TriggerIndicator />
          </Select.Trigger>
          <Select.Portal>
            <Select.Overlay />
            <Select.Content align="end" placement="bottom" presentation="popover" width={210}>
              <Select.ListLabel>Sort Movers</Select.ListLabel>
              {SORT_OPTIONS.map((option) => (
                <Select.Item key={option.value} label={option.label} value={option.value}>
                  <View className="flex-1 gap-0.5">
                    <Select.ItemLabel />
                    <Select.ItemDescription>{option.description}</Select.ItemDescription>
                  </View>
                  <Select.ItemIndicator />
                </Select.Item>
              ))}
            </Select.Content>
          </Select.Portal>
        </Select>
      </View>

      {isLoading ? (
        <View style={{ gap: 10 }}>
          {[0, 1, 2].map((idx) => (
            <Card className="p-4" key={idx} style={[styles.overviewCard, cardSurface]}>
              <SkeletonGroup className="flex-row items-center gap-3" isLoading variant="shimmer">
                <SkeletonGroup.Item className="h-10 w-10 rounded-full" />
                <View className="flex-1 gap-2">
                  <SkeletonGroup.Item className="h-4 w-2/3 rounded-md" />
                  <SkeletonGroup.Item className="h-3 w-1/2 rounded-md" />
                </View>
                <View className="items-end gap-1.5">
                  <SkeletonGroup.Item className="h-4 w-14 rounded-md" />
                  <SkeletonGroup.Item className="h-3 w-10 rounded-md" />
                </View>
              </SkeletonGroup>
            </Card>
          ))}
        </View>
      ) : displayedPools.length === 0 ? (
        <Card className="gap-3 p-4" style={[styles.overviewCard, cardSurface]}>
          <Card.Description className="text-sm">
            No Solana movers currently meet the $50K liquidity filter. Switch to All Movers to inspect risky pairs.
          </Card.Description>
          <Button
            onPress={() => {
              triggerChipHaptic()
              setFilterMode('all')
            }}
            size="sm"
            variant="secondary"
          >
            <Button.Label>Show All Movers</Button.Label>
          </Button>
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {displayedPools.map(({ pool, verdict }) => {
            const isPositive = pool.priceChange24h >= 0
            const chipColor = verdict.tier === 'safe' ? 'success' : verdict.tier === 'caution' ? 'warning' : 'danger'
            const symbol = pool.baseTokenSymbol ?? pool.name.split('/')[0]?.trim() ?? 'SOL'

            const poolCard = (
              <Card className="flex-row items-center gap-3 p-4" style={[styles.overviewCard, cardSurface]}>
                <Avatar alt={symbol} color="accent" size="sm" variant="soft">
                  {pool.baseTokenImageUrl ? <Avatar.Image source={{ uri: pool.baseTokenImageUrl }} /> : null}
                  <Avatar.Fallback>{symbol.slice(0, 3)}</Avatar.Fallback>
                </Avatar>

                <View className="flex-1 gap-1">
                  <View className="flex-row items-center gap-2">
                    <Card.Title className="text-sm font-bold" numberOfLines={1}>
                      {pool.name}
                    </Card.Title>
                    <Chip color={chipColor} size="sm" variant="soft">
                      <Chip.Label>{verdict.badge}</Chip.Label>
                    </Chip>
                  </View>
                  <View className="flex-row items-center">
                    <AnimatedUsd
                      className="font-normal text-xs text-muted"
                      compact
                      smallDecimals={0}
                      suffix=" liq"
                      value={pool.liquidityUsd}
                    />
                    <Text className="font-normal text-xs text-muted"> · </Text>
                    <AnimatedUsd
                      className="font-normal text-xs text-muted"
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
              </Card>
            )

            if (pool.baseTokenMint) {
              return (
                <PressableFeedback
                  accessibilityRole="button"
                  key={pool.poolAddress}
                  onPress={() => onInspectMint(pool.baseTokenMint!)}
                  style={styles.pressableRadius}
                >
                  {poolCard}
                </PressableFeedback>
              )
            }

            return <View key={pool.poolAddress}>{poolCard}</View>
          })}
        </View>
      )}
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
