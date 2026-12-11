import Ionicons from '@expo/vector-icons/Ionicons'
import { Chip } from 'heroui-native/chip'
import { StyleSheet, Text, View } from 'react-native'

import { AnimatedNumber, AnimatedUsd } from '@/components/animated-number'
import { useCSSVariable } from 'uniwind'

import type { TradeCoachReport } from '@/features/caretaker/insights-engine'

export function InsightsTradeCoachCard({
  report,
  hasWalletContext,
  isLoading,
  isDark,
}: {
  report: TradeCoachReport
  hasWalletContext: boolean
  isLoading: boolean
  isDark: boolean
}) {
  const [backgroundColor, borderColor] = useCSSVariable(['--surface', '--border']) as [string, string]
  const cardSurface = {
    backgroundColor,
    borderColor,
  }

  const calloutColors =
    report.statusTone === 'danger'
      ? {
          bg: isDark ? '#2A1215' : '#FFF1F2',
          border: isDark ? '#7F1D1D' : '#FECDD3',
          text: isDark ? '#FDA4AF' : '#BE123C',
          icon: '#E11D48',
        }
      : report.statusTone === 'warning'
        ? {
            bg: isDark ? '#2A1F0D' : '#FFFBEB',
            border: isDark ? '#78350F' : '#FDE68A',
            text: isDark ? '#FCD34D' : '#B45309',
            icon: '#D97706',
          }
        : {
            bg: isDark ? '#0D261B' : '#ECFDF5',
            border: isDark ? '#065F46' : '#A7F3D0',
            text: isDark ? '#6EE7B7' : '#047857',
            icon: '#059669',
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

      <View className="gap-3 p-4" style={[styles.card, cardSurface]}>
        {!hasWalletContext ? (
          <Text className="font-normal text-sm text-neutral-500 dark:text-neutral-400">
            Connect a wallet or enable Demo Wallet in Settings so Wally can audit your swap cadence and realized PnL.
          </Text>
        ) : isLoading ? (
          <View className="gap-2 py-1">
            <View className="h-5 w-4/5 rounded-md" style={{ backgroundColor: isDark ? '#27272A' : '#E2E8F0' }} />
            <View className="h-12 w-full rounded-xl" style={{ backgroundColor: isDark ? '#1F2937' : '#F1F5F9' }} />
          </View>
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

            <View
              className="flex-row items-start gap-2.5 rounded-2xl border px-3.5 py-3"
              style={{ backgroundColor: calloutColors.bg, borderColor: calloutColors.border }}
            >
              <Ionicons
                color={calloutColors.icon}
                name={report.statusTone === 'success' ? 'sparkles' : 'alert-circle'}
                size={18}
                style={{ marginTop: 1 }}
              />
              <Text className="flex-1 text-xs font-semibold leading-5" style={{ color: calloutColors.text }}>
                {report.coachingLine}
              </Text>
            </View>
          </>
        )}
      </View>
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
