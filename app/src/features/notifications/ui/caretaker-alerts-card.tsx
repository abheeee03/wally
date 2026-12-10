import { BellIconAlerted, BellIconCrossed } from '@/components/icons/other-icons'
import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { useToast } from 'heroui-native/toast'
import { useEffect, useState } from 'react'
import { Switch, Text, View } from 'react-native'

import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS } from '@/features/caretaker/demo-wallet'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import {
  DEFAULT_ALERT_PREFS,
  getAlertPrefs,
  setAlertPrefs,
  type AlertPrefs,
} from '@/features/notifications/alert-state'
import {
  disableBackgroundGuard,
  enableBackgroundGuard,
  runGuardScan,
} from '@/features/notifications/background-monitor'
import {
  ensureNotificationPermission,
  scheduleTestAlertNotification,
  syncDailyCheckInSchedule,
} from '@/features/notifications/notification-service'
import { useCSSVariable } from 'uniwind'

export function CaretakerAlertsCard() {
  const tintColor = useCSSVariable('--accent') as string
  const { toast } = useToast()
  const { account } = useMobileWallet()
  const { cluster } = useAppCluster()
  const isDemoEnabled = useStore($demoWalletEnabled)

  const [prefs, setPrefs] = useState<AlertPrefs>(DEFAULT_ALERT_PREFS)
  const [isScanning, setIsScanning] = useState(false)
  const [lastScanResult, setLastScanResult] = useState<string | null>(null)
  const [testAlertKind, setTestAlertKind] = useState<'rent' | 'risk'>('rent')

  const connectedAddress = account ? String(account.address) : null
  const activeAddress = connectedAddress ?? (isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : null)

  useEffect(() => {
    void getAlertPrefs().then(setPrefs)
  }, [])

  async function handleToggleMasterGuard(nextValue: boolean) {
    if (nextValue) {
      const { granted } = await enableBackgroundGuard()
      const updated = await getAlertPrefs()
      setPrefs(updated)
      if (!granted) {
        toast.show({
          description: 'Allow notifications in Android system settings to wake Wally in the background.',
          label: 'Notification Permission Needed',
          placement: 'bottom',
          variant: 'warning',
        })
      }
      return
    }
    await disableBackgroundGuard()
    setPrefs(await getAlertPrefs())
  }

  async function handleUpdatePref(partial: Partial<AlertPrefs>) {
    const updated = await setAlertPrefs(partial)
    setPrefs(updated)
    if ('dailyCheckInEnabled' in partial) {
      await syncDailyCheckInSchedule()
    }
  }

  async function handleSendTestAlert() {
    const kindToSend = testAlertKind
    const scheduledId = await scheduleTestAlertNotification(kindToSend)
    if (!scheduledId) {
      toast.show({
        description: 'Notification permission was denied. Enable notifications for Wally in Android settings.',
        label: 'Cannot Schedule Test Alert',
        placement: 'bottom',
        variant: 'warning',
      })
      return
    }
    setTestAlertKind((prev) => (prev === 'rent' ? 'risk' : 'rent'))
    toast.show({
      description: `Dropping ${kindToSend === 'rent' ? 'Free SOL Rent' : 'Thin-Pool Risk'} banner in 3s — minimize app or tap when it drops!`,
      label: 'Test Alert Scheduled (3s)',
      placement: 'bottom',
      variant: 'success',
    })
  }

  async function handleRunGuardScanNow() {
    setIsScanning(true)
    try {
      await ensureNotificationPermission()
      const result = await runGuardScan({
        bypassCooldowns: true,
        targetOverride: activeAddress
          ? {
              address: activeAddress,
              rpcUrl: cluster.url,
              displayName: account?.label ?? (isDemoEnabled ? 'Trencher' : 'Wally'),
              hasConnectedWallet: Boolean(connectedAddress),
            }
          : null,
      })
      setLastScanResult(result.statusMessage)
    } finally {
      setIsScanning(false)
    }
  }

  return (
    <Card className="gap-4 p-5">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1 flex-row items-center gap-2">
          {prefs.backgroundGuardEnabled ? (
            <BellIconAlerted color={tintColor} size={22} />
          ) : (
            <BellIconCrossed color={tintColor} size={22} />
          )}
          <Card.Title className="flex-1 text-lg font-bold">Caretaker Alerts</Card.Title>
        </View>
        <Chip color={prefs.backgroundGuardEnabled ? 'success' : 'default'} size="sm" variant="soft">
          <Chip.Label>{prefs.backgroundGuardEnabled ? 'Guard On' : 'Guard Off'}</Chip.Label>
        </Chip>
      </View>

      <Card.Description className="leading-relaxed">
        On-device WorkManager monitor comparing CoinGecko &amp; Solana RPC snapshots with anti-spam cooldowns.
      </Card.Description>

      {/* Master Switch */}
      <View className="flex-row items-center justify-between gap-2 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
        <View className="flex-1 gap-0.5">
          <Text className="text-sm font-semibold text-foreground">Background Guard</Text>
          <Text className="font-normal text-xs text-muted">Runs headless every 15–30 min &amp; syncs widget</Text>
        </View>
        <Switch onValueChange={(v) => void handleToggleMasterGuard(v)} value={prefs.backgroundGuardEnabled} />
      </View>

      {/* 4 Category Switches */}
      <View className="gap-2.5">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="flex-1 text-sm text-foreground">Thin-Pool &amp; Drawdown Risks</Text>
          <Switch
            onValueChange={(v) => void handleUpdatePref({ riskAlertsEnabled: v })}
            value={prefs.riskAlertsEnabled}
          />
        </View>

        <View className="flex-row items-center justify-between gap-2">
          <Text className="flex-1 text-sm text-foreground">Trapped SOL Rent</Text>
          <Switch
            onValueChange={(v) => void handleUpdatePref({ rentAlertsEnabled: v })}
            value={prefs.rentAlertsEnabled}
          />
        </View>

        <View className="flex-row items-center justify-between gap-2">
          <Text className="flex-1 text-sm text-foreground">CoinGecko Bag Insights</Text>
          <Switch onValueChange={(v) => void handleUpdatePref({ bagIntelEnabled: v })} value={prefs.bagIntelEnabled} />
        </View>

        <View className="flex-row items-center justify-between gap-2">
          <Text className="flex-1 text-sm text-foreground">Daily Check-In Reminder (9:30 AM)</Text>
          <Switch
            onValueChange={(v) => void handleUpdatePref({ dailyCheckInEnabled: v })}
            value={prefs.dailyCheckInEnabled}
          />
        </View>

        <View className="flex-row items-center justify-between gap-2 border-t border-neutral-200 pt-2.5 dark:border-neutral-800">
          <Text className="flex-1 text-sm font-medium text-foreground">Quiet Hours (11 PM – 8 AM)</Text>
          <Switch
            onValueChange={(v) => void handleUpdatePref({ quietHoursEnabled: v })}
            value={prefs.quietHoursEnabled}
          />
        </View>
      </View>

      {/* Judge Verification Buttons */}
      <View className="gap-2 pt-1">
        <Button onPress={() => void handleSendTestAlert()} size="sm" variant="outline">
          <Button.Label>{`Send Test Alert (3s · ${testAlertKind === 'rent' ? 'Rent' : 'Risk'})`}</Button.Label>
        </Button>

        <Button isDisabled={isScanning} onPress={() => void handleRunGuardScanNow()} size="sm">
          <Button.Label>{isScanning ? 'Scanning via proxy...' : 'Run Guard Scan Now'}</Button.Label>
        </Button>
      </View>

      {lastScanResult ? (
        <View className="rounded-xl bg-neutral-100 px-3 py-2.5 dark:bg-neutral-900">
          <Text className="font-normal text-xs leading-4 text-foreground">{lastScanResult}</Text>
        </View>
      ) : null}
    </Card>
  )
}
