import { Alert } from 'heroui-native/alert'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { SkeletonGroup } from 'heroui-native/skeleton-group'
import { StyleSheet, Text, View } from 'react-native'
import { useCSSVariable } from 'uniwind'

import { AnimatedNumber, AnimatedUsd } from '@/components/animated-number'
import type { TradeCoachReport } from '@/features/caretaker/insights-engine'

export function InsightsTradeCoachCard({
  report,
  hasWalletContext,
  isLoading,
  isDark,
  onPressViewAllTrades,
}: {
  report: TradeCoachReport
  hasWalletContext: boolean
  isLoading: boolean
  isDark: boolean
  onPressViewAllTrades?: () => void
}) {
  const [primaryColor, borderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  const cardSurface = {
    backgroundColor: primaryColor,
    borderColor: isDark ? borderColor : '#FFFFFF',
  }

  return (
    <View style={{ gap: 10 }}>
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-xl font-bold text-neutral-900 dark:text-white">Wally&apos;s Trade Coach</Text>
          <Text className="font-normal text-xs text-neutral-500 dark:text-neutral-400">
            7-day Solana swap cadence &amp; PnL discipline
          </Text>
        </View>
        {hasWalletContext ? (
          <Chip color={report.statusTone} size="sm" variant="soft">
            <Chip.Label>{report.statusLabel}</Chip.Label>
          </Chip>
        ) : null}
      </View>

      <Card className="gap-3 p-4" style={[styles.overviewCard, cardSurface]}>
        {!hasWalletContext ? (
          <Card.Description className="text-sm">
            Connect a wallet or enable Demo Wallet in Settings so Wally can audit your swap cadence and realized PnL.
          </Card.Description>
        ) : isLoading ? (
          <SkeletonGroup className="gap-2.5 py-1" isLoading variant="shimmer">
            <SkeletonGroup.Item className="h-5 w-4/5 rounded-md" />
            <SkeletonGroup.Item className="h-14 w-full rounded-2xl" />
          </SkeletonGroup>
        ) : (
          <>
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 flex-row flex-wrap items-center gap-x-1">
                <AnimatedNumber
                  className="text-sm font-bold text-neutral-900 dark:text-white"
                  format={{ maximumFractionDigits: 0 }}
                  value={report.txCount7d}
                />
                <Text className="text-sm font-bold text-neutral-900 dark:text-white">
                  {`Solana ${report.txCount7d === 1 ? 'swap/tx' : 'swaps/txs'} this week · Net realized`}
                </Text>
                <AnimatedUsd
                  className="text-sm font-bold text-neutral-900 dark:text-white"
                  compact
                  signed
                  value={report.realizedPnlUsd}
                />
              </View>
              <View className="flex-row items-center gap-1 pt-0.5">
                <Text className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Unrealized</Text>
                <AnimatedUsd
                  className="text-xs font-semibold text-neutral-500 dark:text-neutral-400"
                  signed
                  value={report.unrealizedPnlUsd}
                />
              </View>
            </View>

            <Alert status={report.statusTone}>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description className="text-xs font-semibold leading-5">{report.coachingLine}</Alert.Description>
              </Alert.Content>
            </Alert>

            {onPressViewAllTrades ? (
              <Button onPress={onPressViewAllTrades} size="sm" variant="outline">
                <Button.Label>View All Trades →</Button.Label>
              </Button>
            ) : null}
          </>
        )}
      </Card>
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
})
