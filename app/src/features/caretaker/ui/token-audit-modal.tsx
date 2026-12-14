import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { Spinner } from 'heroui-native/spinner'
import type { ReactNode } from 'react'
import { Modal, Pressable, ScrollView, Text, View } from 'react-native'

import { AnimatedNumber, AnimatedPercent, ChipAnimatedNumber } from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { DuotoneRemoveIcon } from '@/components/icons/duotone'
import { useTokenAudit } from '@/features/caretaker/data-access/use-wally-data'
import { useCSSVariable } from 'uniwind'
import { ellipsify } from '@/features/wallet/util/ellipsify'

function AuditRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View className="flex-row items-center justify-between border-b border-neutral-200 py-2.5 dark:border-neutral-800">
      <Text className="font-normal text-sm text-muted">{label}</Text>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Text className="text-sm font-semibold text-foreground">{value}</Text>
      ) : (
        value
      )}
    </View>
  )
}

export function TokenAuditModal({ mint, onClose }: { mint: string | null; onClose: () => void }) {
  const [foregroundColor, tintColor] = useCSSVariable(['--foreground', '--accent']) as [string, string]
  const { data, isLoading, error, refetch } = useTokenAudit(mint)

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={Boolean(mint)}>
      <View className="flex-1 justify-end bg-black/50">
        <View className="max-h-[85%] rounded-t-3xl bg-white p-5 dark:bg-neutral-950">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-lg font-bold text-foreground">
              {data ? `${data.name} (${data.symbol})` : 'Token Security Audit'}
            </Text>
            <Pressable accessibilityLabel="Close audit" accessibilityRole="button" onPress={onClose}>
              <DuotoneRemoveIcon color={foregroundColor} size={22} />
            </Pressable>
          </View>

          {isLoading ? (
            <View className="items-center gap-3 py-10">
              <Spinner color={tintColor} size="lg" />
              <Text className="font-normal text-sm text-muted">Fetching CoinGecko token security & holders...</Text>
            </View>
          ) : error ? (
            <Card className="gap-3 p-4">
              <Text className="text-sm font-semibold text-red-600 dark:text-red-400">
                {error instanceof Error ? error.message : 'Could not load token audit'}
              </Text>
              <Button onPress={() => void refetch()} size="sm" variant="outline">
                <Button.Label>Retry</Button.Label>
              </Button>
            </Card>
          ) : data ? (
            <ScrollView className="gap-4" showsVerticalScrollIndicator={false}>
              <View className="mb-3 flex-row flex-wrap gap-2">
                <Chip color={data.gtVerified ? 'success' : 'warning'} size="sm" variant="soft">
                  {data.gtVerified ? 'GT Verified' : 'Unverified'}
                </Chip>
                <Chip color={data.isHoneypot === true ? 'danger' : 'default'} size="sm" variant="soft">
                  {`Honeypot: ${String(data.isHoneypot)}`}
                </Chip>
                {data.gtScore !== null ? (
                  <Chip color="accent" size="sm" variant="soft">
                    <View className="flex-row items-center">
                      <Chip.Label>GT Score </Chip.Label>
                      <ChipAnimatedNumber format={{ maximumFractionDigits: 0 }} suffix="/100" value={data.gtScore} />
                    </View>
                  </Chip>
                ) : null}
              </View>

              <Card className="mb-4 px-4 py-1">
                <AuditRow label="Mint Address" value={ellipsify(data.mint)} />
                <AuditRow label="Mint Authority" value={data.mintAuthority ?? 'unknown'} />
                <AuditRow label="Freeze Authority" value={data.freezeAuthority ?? 'unknown'} />
                <AuditRow
                  label="Holders"
                  value={
                    data.holdersCount !== null ? (
                      <AnimatedNumber
                        className="text-sm font-semibold text-foreground"
                        format={{ maximumFractionDigits: 0 }}
                        value={data.holdersCount}
                      />
                    ) : (
                      'N/A'
                    )
                  }
                />
                <AuditRow
                  label="Top 10 Holders"
                  value={
                    data.top10HolderPercent !== null ? (
                      <AnimatedPercent
                        className="text-sm font-semibold text-foreground"
                        decimals={1}
                        value={data.top10HolderPercent}
                      />
                    ) : (
                      'N/A'
                    )
                  }
                />
                <AuditRow
                  label="Dev Holding"
                  value={
                    data.developerHoldingPercent !== null ? (
                      <AnimatedPercent
                        className="text-sm font-semibold text-foreground"
                        decimals={2}
                        value={data.developerHoldingPercent}
                      />
                    ) : (
                      'N/A'
                    )
                  }
                />
              </Card>

              {data.topHolders.length > 0 ? (
                <View className="mb-4 gap-2">
                  <Text className="text-sm font-bold text-foreground">Top Holders</Text>
                  <Card className="gap-2 p-3">
                    {data.topHolders.slice(0, 5).map((holder) => (
                      <View className="flex-row items-center justify-between" key={holder.address}>
                        <View className="flex-row items-center">
                          <AnimatedNumber
                            animateOnMount={false}
                            className="font-normal text-xs text-muted"
                            format={{ maximumFractionDigits: 0 }}
                            prefix="#"
                            value={holder.rank}
                          />
                          <Text className="font-normal text-xs text-muted">
                            {` ${holder.label ?? ellipsify(holder.address)}`}
                          </Text>
                        </View>
                        <AnimatedPercent
                          className="text-xs font-semibold text-foreground"
                          decimals={2}
                          value={holder.percentage}
                        />
                      </View>
                    ))}
                  </Card>
                </View>
              ) : null}

              <CoinGeckoAttribution />
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  )
}
