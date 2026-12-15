import { DuotoneAlertsIcon, DuotoneInfoIcon, DuotoneMoonIcon } from '@/components/icons/duotone'
import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Checkbox } from 'heroui-native/checkbox'
import { Chip } from 'heroui-native/chip'
import { Dialog } from 'heroui-native/dialog'
import { Separator } from 'heroui-native/separator'
import { Spinner } from 'heroui-native/spinner'
import { Switch } from 'heroui-native/switch'
import { useToast } from 'heroui-native/toast'
import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'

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
  const [foregroundColor, mutedColor] = useCSSVariable(['--foreground', '--muted']) as [string, string]
  const { toast } = useToast()
  const { account } = useMobileWallet()
  const { cluster } = useAppCluster()
  const isDemoEnabled = useStore($demoWalletEnabled)

  const [prefs, setPrefs] = useState<AlertPrefs>(DEFAULT_ALERT_PREFS)
  const [isScanning, setIsScanning] = useState(false)
  const [lastScanResult, setLastScanResult] = useState<string | null>(null)
  const [testAlertKind, setTestAlertKind] = useState<'rent' | 'risk'>('rent')
  const [isGuardInfoOpen, setIsGuardInfoOpen] = useState(false)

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

  async function handleRunGuardScanNow(resetBaseline = false) {
    setIsScanning(true)
    try {
      await ensureNotificationPermission()
      const result = await runGuardScan({
        bypassCooldowns: true,
        resetBaseline,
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
    <View className="gap-2">
      {/* Section Header outside the white card */}
      <View className="flex-row items-center justify-between gap-2 px-1">
        <View className="flex-row items-center gap-1.5">
          {prefs.backgroundGuardEnabled ? (
            <DuotoneAlertsIcon color={mutedColor} size={15} />
          ) : (
            <DuotoneMoonIcon color={mutedColor} size={15} />
          )}
          <Text className="text-xs font-bold uppercase tracking-wider text-muted">Caretaker Alerts</Text>
        </View>
        <Chip color={prefs.backgroundGuardEnabled ? 'success' : 'default'} size="sm" variant="soft">
          <Chip.Label>{prefs.backgroundGuardEnabled ? 'Guard On' : 'Guard Off'}</Chip.Label>
        </Chip>
      </View>

      <Card className="gap-4 p-5">
        {/* Background Guard + Quiet Hours */}
        <View className="gap-3 rounded-xl border border-border p-3">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 flex-row items-center gap-1.5">
              <Text className="text-sm font-semibold text-foreground">Background Guard</Text>
              <Pressable
                accessibilityLabel="What is Background Guard"
                accessibilityRole="button"
                hitSlop={10}
                onPress={() => setIsGuardInfoOpen((prev) => !prev)}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <DuotoneInfoIcon color={mutedColor} size={18} />
              </Pressable>
            </View>
            <Switch
              accessibilityLabel="Toggle Background Guard"
              isSelected={prefs.backgroundGuardEnabled}
              onSelectedChange={(v) => void handleToggleMasterGuard(v)}
            />
          </View>

          <Separator />

          <View className="flex-row items-center justify-between gap-3">
            <Text className="flex-1 text-sm font-semibold text-foreground">Quiet Hours (11 PM – 8 AM)</Text>
            <Switch
              accessibilityLabel="Toggle Quiet Hours"
              isSelected={prefs.quietHoursEnabled}
              onSelectedChange={(v) => void handleUpdatePref({ quietHoursEnabled: v })}
            />
          </View>
        </View>

        {/* 4 Category Checkboxes */}
        <View className="gap-3">
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: prefs.riskAlertsEnabled }}
            className="flex-row items-center justify-between gap-3 py-0.5"
            onPress={() => void handleUpdatePref({ riskAlertsEnabled: !prefs.riskAlertsEnabled })}
          >
            <Text className="flex-1 text-base font-medium text-foreground">Thin-Pool &amp; Drawdown Risks</Text>
            <Checkbox
              accessibilityLabel="Toggle Thin-Pool & Drawdown Risks"
              isSelected={prefs.riskAlertsEnabled}
              onSelectedChange={(v) => void handleUpdatePref({ riskAlertsEnabled: v })}
              variant="secondary"
            />
          </Pressable>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: prefs.rentAlertsEnabled }}
            className="flex-row items-center justify-between gap-3 py-0.5"
            onPress={() => void handleUpdatePref({ rentAlertsEnabled: !prefs.rentAlertsEnabled })}
          >
            <Text className="flex-1 text-base font-medium text-foreground">Trapped SOL Rent</Text>
            <Checkbox
              accessibilityLabel="Toggle Trapped SOL Rent"
              isSelected={prefs.rentAlertsEnabled}
              onSelectedChange={(v) => void handleUpdatePref({ rentAlertsEnabled: v })}
              variant="secondary"
            />
          </Pressable>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: prefs.bagIntelEnabled }}
            className="flex-row items-center justify-between gap-3 py-0.5"
            onPress={() => void handleUpdatePref({ bagIntelEnabled: !prefs.bagIntelEnabled })}
          >
            <Text className="flex-1 text-base font-medium text-foreground">CoinGecko Bag Insights</Text>
            <Checkbox
              accessibilityLabel="Toggle CoinGecko Bag Insights"
              isSelected={prefs.bagIntelEnabled}
              onSelectedChange={(v) => void handleUpdatePref({ bagIntelEnabled: v })}
              variant="secondary"
            />
          </Pressable>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: prefs.dailyCheckInEnabled }}
            className="flex-row items-center justify-between gap-3 py-0.5"
            onPress={() => void handleUpdatePref({ dailyCheckInEnabled: !prefs.dailyCheckInEnabled })}
          >
            <Text className="flex-1 text-base font-medium text-foreground">Daily Check-In Reminder (9:30 AM)</Text>
            <Checkbox
              accessibilityLabel="Toggle Daily Check-In Reminder"
              isSelected={prefs.dailyCheckInEnabled}
              onSelectedChange={(v) => void handleUpdatePref({ dailyCheckInEnabled: v })}
              variant="secondary"
            />
          </Pressable>
        </View>

        {/* Judge Verification Buttons */}
        <View className="gap-2 pt-1">
          <Button onPress={() => void handleSendTestAlert()} size="sm" variant="outline">
            <Button.Label>{`Send Test Alert (3s · ${testAlertKind === 'rent' ? 'Rent' : 'Risk'})`}</Button.Label>
          </Button>

          <Button isDisabled={isScanning} onPress={() => void handleRunGuardScanNow(false)} size="sm">
            {isScanning ? <Spinner color="#FFFFFF" size="sm" /> : null}
            <Button.Label>{isScanning ? 'Scanning via proxy...' : 'Run Guard Scan Now'}</Button.Label>
          </Button>

          <Button isDisabled={isScanning} onPress={() => void handleRunGuardScanNow(true)} size="sm" variant="outline">
            <Button.Label>Reset Baseline &amp; Scan (Demo)</Button.Label>
          </Button>
        </View>

        {lastScanResult ? (
          <View className="rounded-xl bg-neutral-100 px-3 py-2.5 dark:bg-neutral-900">
            <Text className="font-normal text-xs leading-4 text-foreground">{lastScanResult}</Text>
          </View>
        ) : null}
      </Card>

      {/* Background Guard Info Modal */}
      <Dialog isOpen={isGuardInfoOpen} onOpenChange={setIsGuardInfoOpen}>
        <Dialog.Portal>
          <Dialog.Overlay />
          <Dialog.Content className="gap-3 p-5">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-row items-center gap-2">
                <DuotoneInfoIcon color={foregroundColor} size={20} />
                <Dialog.Title className="text-lg font-extrabold">Background Guard</Dialog.Title>
              </View>
              <Dialog.Close />
            </View>

            <Dialog.Description className="text-sm leading-relaxed">
              Runs headless every 15–30 minutes and keeps your home screen widget synced.
            </Dialog.Description>

            <View className="gap-1.5 rounded-xl bg-neutral-100 p-3.5 dark:bg-neutral-900">
              <Text className="text-xs font-semibold text-foreground">What it monitors for you:</Text>
              <Text className="font-normal text-xs leading-5 text-muted">
                • Thin-pool liquidity &amp; portfolio drawdown risks{'\n'}• Trapped SOL rent in empty token accounts
                {'\n'}• CoinGecko bag news &amp; market insights{'\n'}• Respects Quiet Hours (11 PM – 8 AM) when enabled
              </Text>
            </View>

            <Button className="mt-1" onPress={() => setIsGuardInfoOpen(false)} size="md">
              <Button.Label>Got it</Button.Label>
            </Button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog>
    </View>
  )
}
