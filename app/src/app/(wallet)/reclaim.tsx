import { useStore } from '@nanostores/react'
import { useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { Spinner } from 'heroui-native/spinner'
import { useToast } from 'heroui-native/toast'
import { useMemo, useState } from 'react'
import { Text, View } from 'react-native'

import { AnimatedNumber, AnimatedSol, ButtonAnimatedSol, ChipAnimatedNumber } from '@/components/animated-number'
import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { triggerCelebration } from '@/features/caretaker/celebration-store'
import { useMarketPulse, useRentScan, useWalletSummary } from '@/features/caretaker/data-access/use-wally-data'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS } from '@/features/caretaker/demo-wallet'
import { evaluateWalletHealth } from '@/features/caretaker/health-engine'
import { maybePromptGuardAfterWin } from '@/features/notifications/use-notification-lifecycle'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { chunkRentAccounts, executeReclaimRentTransactions } from '@/features/rent/build-close-tx'
import { executeDailyCheckInTransaction } from '@/features/rent/checkin-tx'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useCSSVariable } from 'uniwind'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'

export default function ReclaimScreen() {
  const queryClient = useQueryClient()
  const { account, connect, getTransactionSigner } = useMobileWallet()
  const { client } = useAppCluster()
  const tintColor = useCSSVariable('--accent') as string
  const { toast } = useToast()

  const isDemoEnabled = useStore($demoWalletEnabled)
  const connectedAddress = account ? String(account.address) : null
  const readAddress = isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : connectedAddress

  const rentScanQuery = useRentScan(connectedAddress)
  const walletSummaryQuery = useWalletSummary(readAddress)
  const marketPulseQuery = useMarketPulse()

  const [isSubmitting, setIsSubmitting] = useState(false)

  const evaluation = useMemo(
    () =>
      evaluateWalletHealth(walletSummaryQuery.data ?? null, rentScanQuery.data ?? null, marketPulseQuery.data ?? null),
    [walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data],
  )

  const emptyAccounts = rentScanQuery.data?.emptyAccounts ?? []
  const reclaimableSol = rentScanQuery.data?.reclaimableSol ?? 0
  const batchCount = chunkRentAccounts(emptyAccounts).length

  async function handleReclaim() {
    if (!account || emptyAccounts.length === 0) return
    setIsSubmitting(true)
    try {
      const signatures = await executeReclaimRentTransactions({
        account,
        client,
        emptyAccounts,
        getTransactionSigner,
      })
      triggerCelebration()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wally-rent-scan'] }),
        queryClient.invalidateQueries({ queryKey: ['get-balance'] }),
        queryClient.invalidateQueries({ queryKey: ['get-transaction-signatures'] }),
      ])
      toast.show({
        description: `Reclaimed ${reclaimableSol.toFixed(4)} SOL across ${signatures.length} tx.`,
        label: 'SOL Rent Reclaimed',
        placement: 'bottom',
        variant: 'success',
      })
      void maybePromptGuardAfterWin(toast)
    } catch (error) {
      toast.show({
        description: formatError(error),
        label: 'Reclaim Failed',
        placement: 'bottom',
        variant: 'danger',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDailyCheckIn() {
    if (!account) return
    setIsSubmitting(true)
    try {
      const sig = await executeDailyCheckInTransaction({
        account,
        client,
        healthScore: evaluation.score,
        getTransactionSigner,
      })
      triggerCelebration()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['get-balance'] }),
        queryClient.invalidateQueries({ queryKey: ['get-transaction-signatures'] }),
      ])
      toast.show({
        description: `Signature: ${ellipsify(sig)}`,
        label: 'Daily Check-In Confirmed',
        placement: 'bottom',
        variant: 'success',
      })
      void maybePromptGuardAfterWin(toast)
    } catch (error) {
      toast.show({
        description: formatError(error),
        label: 'Check-In Failed',
        placement: 'bottom',
        variant: 'danger',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <ShellUiPage>
      {!account ? (
        <Card className="gap-4 p-5">
          <Text className="text-lg font-bold text-foreground">Connect Wallet to Reclaim Rent</Text>
          <Text className="font-normal text-sm text-muted">
            Rent scanning and CloseAccount transactions require signing with your connected mobile wallet.
          </Text>
          <WalletUiConnectButton connect={connect} size="lg">
            Connect Wallet
          </WalletUiConnectButton>
        </Card>
      ) : rentScanQuery.isLoading ? (
        <View className="items-center gap-3 py-12">
          <Spinner color={tintColor} size="lg" />
          <Text className="font-normal text-sm text-muted">Scanning SPL & Token-2022 accounts...</Text>
        </View>
      ) : (
        <View className="gap-5">
          <Card className="gap-3 p-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-bold text-foreground">Trapped SOL Rent</Text>
              <Chip color={emptyAccounts.length > 0 ? 'warning' : 'success'} size="sm" variant="soft">
                {emptyAccounts.length > 0 ? (
                  <ChipAnimatedNumber
                    format={{ maximumFractionDigits: 0 }}
                    suffix=" Empty"
                    value={emptyAccounts.length}
                  />
                ) : (
                  <Chip.Label>Spotless</Chip.Label>
                )}
              </Chip>
            </View>

            {emptyAccounts.length > 0 ? (
              <>
                <View className="flex-row flex-wrap items-center gap-x-1">
                  <Text className="font-normal text-sm text-muted">Found</Text>
                  <AnimatedNumber
                    className="text-sm font-bold text-foreground"
                    format={{ maximumFractionDigits: 0 }}
                    value={emptyAccounts.length}
                  />
                  <Text className="font-normal text-sm text-muted">
                    {`empty token account${emptyAccounts.length === 1 ? '' : 's'} locking`}
                  </Text>
                  <AnimatedSol className="text-sm font-bold text-foreground" decimals={4} value={reclaimableSol} />
                  <Text className="font-normal text-sm text-muted">across</Text>
                  <AnimatedNumber
                    className="text-sm font-bold text-foreground"
                    format={{ maximumFractionDigits: 0 }}
                    value={batchCount}
                  />
                  <Text className="font-normal text-sm text-muted">batch tx.</Text>
                </View>
                <Button isDisabled={isSubmitting} onPress={() => void handleReclaim()}>
                  {isSubmitting ? (
                    <Button.Label>Signing...</Button.Label>
                  ) : (
                    <View className="flex-row items-center gap-1.5">
                      <Button.Label>Reclaim</Button.Label>
                      <ButtonAnimatedSol decimals={4} value={reclaimableSol} />
                    </View>
                  )}
                </Button>
              </>
            ) : (
              <>
                <View className="flex-row flex-wrap items-center gap-x-1">
                  <Text className="font-normal text-sm text-muted">Wallet spotless!</Text>
                  <AnimatedNumber className="text-sm font-bold text-foreground" value={0} />
                  <Text className="font-normal text-sm text-muted">
                    trapped accounts. Send a lightweight Daily Caretaker Check-In Memo tx to verify signing end-to-end.
                  </Text>
                </View>
                <Button isDisabled={isSubmitting} onPress={() => void handleDailyCheckIn()}>
                  <Button.Label>{isSubmitting ? 'Signing...' : 'Daily Caretaker Check-In'}</Button.Label>
                </Button>
              </>
            )}
          </Card>

          {emptyAccounts.length > 0 ? (
            <View className="gap-2">
              <Text className="text-sm font-bold text-foreground">Empty Token Accounts</Text>
              {emptyAccounts.map((item) => (
                <Card className="flex-row items-center justify-between p-3.5" key={item.address}>
                  <View className="gap-0.5">
                    <Text className="text-sm font-semibold text-foreground">{ellipsify(item.address)}</Text>
                    <Text className="font-normal text-xs text-muted">{`Mint: ${ellipsify(item.mint)}`}</Text>
                  </View>
                  <Chip color="default" size="sm" variant="soft">
                    {item.isToken2022 ? 'Token-2022' : 'SPL'}
                  </Chip>
                </Card>
              ))}
            </View>
          ) : null}

          <Card className="gap-2 p-4">
            <Text className="text-sm font-bold text-foreground">CoinGecko Dust Classification</Text>
            <View className="flex-row flex-wrap items-center gap-x-1">
              <Text className="font-normal text-xs text-muted">Dead zero-liquidity dust (&lt;$500 liq):</Text>
              <AnimatedNumber
                className="text-xs font-semibold text-foreground"
                format={{ maximumFractionDigits: 0 }}
                value={evaluation.deadDustHoldings.length}
              />
              <Text className="font-normal text-xs text-muted">· Salvageable micro-bags:</Text>
              <AnimatedNumber
                className="text-xs font-semibold text-foreground"
                format={{ maximumFractionDigits: 0 }}
                value={evaluation.salvageableDustHoldings.length}
              />
            </View>
          </Card>

          <CoinGeckoAttribution />
        </View>
      )}
    </ShellUiPage>
  )
}
