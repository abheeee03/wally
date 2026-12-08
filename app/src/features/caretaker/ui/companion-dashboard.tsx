import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useQueryClient } from '@tanstack/react-query'
import { type Account, useMobileWallet } from '@wallet-ui/react-native-kit'
import { Link, useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { useToast } from 'heroui-native/toast'
import { useMemo, useState } from 'react'
import { Text, View } from 'react-native'

import { CoinGeckoAttribution } from '@/components/CoinGeckoAttribution'
import { $isCelebrating, triggerCelebration } from '@/features/caretaker/celebration-store'
import { useMarketPulse, useRentScan, useWalletSummary } from '@/features/caretaker/data-access/use-wally-data'
import {
  $demoWalletEnabled,
  DEMO_TRENCH_WALLET_ADDRESS,
  DEMO_TRENCH_WALLET_LABEL,
  setDemoWalletEnabled,
} from '@/features/caretaker/demo-wallet'
import { evaluateWalletHealth } from '@/features/caretaker/health-engine'
import { buildDialogueChipReply, resolveCaretakerMood } from '@/features/caretaker/mood-mapper'
import type { DialogueChipKind } from '@/features/caretaker/types'
import { CaretakerMoodCard } from '@/features/caretaker/ui/caretaker-mood-card'
import { DialogueChips } from '@/features/caretaker/ui/dialogue-chips'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { executeDailyCheckInTransaction } from '@/features/rent/checkin-tx'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'

export function CompanionDashboard({
  account,
  wallet,
}: {
  account: Account | undefined
  wallet: ReturnType<typeof useMobileWallet>
}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { client } = useAppCluster()
  const { tintColor } = useTheme()
  const { toast } = useToast()

  const isDemoEnabled = useStore($demoWalletEnabled)
  const isCelebrating = useStore($isCelebrating)
  const [activeChip, setActiveChip] = useState<DialogueChipKind | null>(null)
  const [isCheckingIn, setIsCheckingIn] = useState(false)

  const connectedAddress = account ? String(account.address) : null
  const readAddress = isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : connectedAddress

  const { data: skrDomain } = useGetPrimarySkrDomain((account?.address ?? DEMO_TRENCH_WALLET_ADDRESS) as never)
  const displayName = account ? (skrDomain ?? account.label ?? ellipsify(account.address)) : 'anon'

  const walletSummaryQuery = useWalletSummary(readAddress)
  const marketPulseQuery = useMarketPulse()
  const rentScanQuery = useRentScan(connectedAddress)

  const evaluation = useMemo(
    () =>
      evaluateWalletHealth(walletSummaryQuery.data ?? null, rentScanQuery.data ?? null, marketPulseQuery.data ?? null),
    [walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data],
  )

  const moodResult = useMemo(
    () =>
      resolveCaretakerMood(
        {
          walletSummary: walletSummaryQuery.data ?? null,
          rentScan: rentScanQuery.data ?? null,
          marketPulse: marketPulseQuery.data ?? null,
          displayName,
          isCelebrating,
        },
        evaluation,
      ),
    [walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data, displayName, isCelebrating, evaluation],
  )

  const overrideReply = useMemo(() => {
    if (!activeChip) return null
    return buildDialogueChipReply(
      activeChip,
      walletSummaryQuery.data ?? null,
      rentScanQuery.data ?? null,
      marketPulseQuery.data ?? null,
      evaluation,
    )
  }, [activeChip, walletSummaryQuery.data, rentScanQuery.data, marketPulseQuery.data, evaluation])

  const isRefreshing = walletSummaryQuery.isFetching || marketPulseQuery.isFetching || rentScanQuery.isFetching

  function handleRefresh() {
    setActiveChip(null)
    void walletSummaryQuery.refetch()
    void marketPulseQuery.refetch()
    if (connectedAddress) {
      void rentScanQuery.refetch()
    }
  }

  function handleSelectChip(chip: DialogueChipKind) {
    setActiveChip((prev) => (prev === chip ? null : chip))
    if (chip === 'scan_rent' && connectedAddress) {
      void rentScanQuery.refetch()
    }
    if (chip === 'market_pulse') {
      void marketPulseQuery.refetch()
    }
  }

  async function handlePressCta() {
    if (moodResult.ctaAction === 'reclaim') {
      router.push('./reclaim')
      return
    }
    if (moodResult.ctaAction === 'inspect_risk') {
      router.push({
        pathname: './portfolio',
        params: moodResult.primaryRiskMint ? { inspectMint: moodResult.primaryRiskMint } : {},
      })
      return
    }
    if (moodResult.ctaAction === 'check_in') {
      if (!account) {
        toast.show({
          description: 'Connect your mobile wallet to sign a daily check-in transaction.',
          label: 'Wallet required for signing',
          placement: 'bottom',
          variant: 'warning',
        })
        return
      }
      setIsCheckingIn(true)
      try {
        const sig = await executeDailyCheckInTransaction({
          account,
          client,
          healthScore: evaluation.score,
          getTransactionSigner: wallet.getTransactionSigner,
        })
        triggerCelebration()
        void queryClient.invalidateQueries({ queryKey: ['get-balance'] })
        void queryClient.invalidateQueries({ queryKey: ['get-transaction-signatures'] })
        toast.show({
          description: `Check-in confirmed: ${ellipsify(sig)}`,
          label: 'Daily Check-In Sent',
          placement: 'bottom',
          variant: 'success',
        })
      } catch (error) {
        toast.show({
          description: formatError(error),
          label: 'Check-In Failed',
          placement: 'bottom',
          variant: 'danger',
        })
      } finally {
        setIsCheckingIn(false)
      }
    }
  }

  const totalUsd = walletSummaryQuery.data?.totalValueUsd ?? 0
  const unrealizedPnl = walletSummaryQuery.data?.unrealizedPnlUsd ?? 0
  const emptyCount = rentScanQuery.data?.emptyAccountCount ?? 0

  return (
    <View className="gap-5">
      {account ? (
        <WalletFeatureAccount account={account} disconnect={wallet.disconnect} />
      ) : (
        <Card className="gap-3 p-4">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-base font-bold text-foreground">{DEMO_TRENCH_WALLET_LABEL}</Text>
            <Chip color="warning" size="sm" variant="soft">
              PREVIEW DATA
            </Chip>
          </View>
          <Text className="text-xs text-muted">{ellipsify(DEMO_TRENCH_WALLET_ADDRESS)}</Text>
          <View className="flex-row gap-2">
            <View className="flex-1">
              <WalletUiConnectButton connect={wallet.connect} size="sm">
                Connect Wallet
              </WalletUiConnectButton>
            </View>
            <Button onPress={() => setDemoWalletEnabled(false)} size="sm" variant="outline">
              <Button.Label>Exit Preview</Button.Label>
            </Button>
          </View>
        </Card>
      )}

      {account && isDemoEnabled ? (
        <View className="flex-row items-center justify-between rounded-xl bg-amber-100 px-3 py-2 dark:bg-amber-950">
          <Text className="text-xs font-semibold text-amber-800 dark:text-amber-200">
            PREVIEW DATA · Showing active trench wallet
          </Text>
          <Text
            className="text-xs font-bold text-amber-900 underline dark:text-amber-100"
            onPress={() => setDemoWalletEnabled(false)}
          >
            Disable
          </Text>
        </View>
      ) : null}

      {walletSummaryQuery.error ? (
        <Card className="gap-2 border border-red-300 p-4 dark:border-red-900">
          <Text className="text-sm font-semibold text-red-600 dark:text-red-400">
            {walletSummaryQuery.error instanceof Error
              ? walletSummaryQuery.error.message
              : 'Failed to reach Wally proxy'}
          </Text>
        </Card>
      ) : null}

      <CaretakerMoodCard
        healthScore={evaluation.score}
        isActionPending={isCheckingIn}
        isLoading={isRefreshing}
        moodResult={moodResult}
        onClearOverride={() => setActiveChip(null)}
        onPressCta={() => void handlePressCta()}
        onRefresh={handleRefresh}
        overrideReply={overrideReply}
      />

      <DialogueChips activeChip={activeChip} onSelect={handleSelectChip} />

      <Card className="gap-4 p-5">
        <View className="flex-row items-center justify-between">
          <View className="gap-0.5">
            <Text className="text-xs text-muted">Portfolio Value</Text>
            <Text className="text-2xl font-bold text-foreground">{`$${totalUsd.toFixed(2)}`}</Text>
          </View>
          <View className="items-end gap-0.5">
            <Text className="text-xs text-muted">Unrealized PnL</Text>
            <Text
              className={`text-base font-semibold ${
                unrealizedPnl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
              }`}
            >
              {`${unrealizedPnl >= 0 ? '+' : '-'}$${Math.abs(unrealizedPnl).toFixed(2)}`}
            </Text>
          </View>
          <View className="items-end gap-0.5">
            <Text className="text-xs text-muted">Empty Accts</Text>
            <Text className="text-base font-semibold text-foreground">
              {connectedAddress ? String(emptyCount) : '—'}
            </Text>
          </View>
        </View>

        <View className="flex-row gap-2">
          <Link asChild href="./portfolio">
            <Button className="flex-1" variant="outline">
              <View className="flex-row items-center justify-center gap-1.5">
                <Ionicons color={tintColor} name="pie-chart-outline" size={16} />
                <Button.Label>Portfolio</Button.Label>
              </View>
            </Button>
          </Link>
          <Link asChild href="./reclaim">
            <Button className="flex-1" variant="outline">
              <View className="flex-row items-center justify-center gap-1.5">
                <Ionicons color={tintColor} name="flame-outline" size={16} />
                <Button.Label>Reclaim</Button.Label>
              </View>
            </Button>
          </Link>
        </View>

        {account ? (
          <Link asChild href="./activity">
            <Button size="sm" variant="ghost">
              <View className="flex-row items-center justify-center gap-1.5">
                <Ionicons color={tintColor} name="time-outline" size={16} />
                <Button.Label>Recent Activity</Button.Label>
              </View>
            </Button>
          </Link>
        ) : null}
      </Card>

      <CoinGeckoAttribution />
    </View>
  )
}
