import Ionicons from '@expo/vector-icons/Ionicons'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native'

import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { useTokenAudit } from '@/features/caretaker/data-access/use-wally-data'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ellipsify } from '@/features/wallet/util/ellipsify'

function AuditRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between border-b border-neutral-200 py-2.5 dark:border-neutral-800">
      <Text className="font-normal text-sm text-muted">{label}</Text>
      <Text className="text-sm font-semibold text-foreground">{value}</Text>
    </View>
  )
}

export function TokenAuditModal({ mint, onClose }: { mint: string | null; onClose: () => void }) {
  const { tintColor } = useTheme()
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
              <Ionicons color={tintColor} name="close-circle-outline" size={26} />
            </Pressable>
          </View>

          {isLoading ? (
            <View className="items-center gap-3 py-10">
              <ActivityIndicator color={tintColor} size="large" />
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
                    {`GT Score ${data.gtScore.toFixed(0)}/100`}
                  </Chip>
                ) : null}
              </View>

              <Card className="mb-4 px-4 py-1">
                <AuditRow label="Mint Address" value={ellipsify(data.mint)} />
                <AuditRow label="Mint Authority" value={data.mintAuthority ?? 'unknown'} />
                <AuditRow label="Freeze Authority" value={data.freezeAuthority ?? 'unknown'} />
                <AuditRow
                  label="Holders"
                  value={data.holdersCount !== null ? data.holdersCount.toLocaleString() : 'N/A'}
                />
                <AuditRow
                  label="Top 10 Holders"
                  value={data.top10HolderPercent !== null ? `${data.top10HolderPercent.toFixed(1)}%` : 'N/A'}
                />
                <AuditRow
                  label="Dev Holding"
                  value={data.developerHoldingPercent !== null ? `${data.developerHoldingPercent.toFixed(2)}%` : 'N/A'}
                />
              </Card>

              {data.topHolders.length > 0 ? (
                <View className="mb-4 gap-2">
                  <Text className="text-sm font-bold text-foreground">Top Holders</Text>
                  <Card className="gap-2 p-3">
                    {data.topHolders.slice(0, 5).map((holder) => (
                      <View className="flex-row items-center justify-between" key={holder.address}>
                        <Text className="font-normal text-xs text-muted">
                          {`#${holder.rank} ${holder.label ?? ellipsify(holder.address)}`}
                        </Text>
                        <Text className="text-xs font-semibold text-foreground">
                          {`${holder.percentage.toFixed(2)}%`}
                        </Text>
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
