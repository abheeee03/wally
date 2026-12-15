import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Notifications from 'expo-notifications'
import { useRootNavigationState, useRouter } from 'expo-router'
import { useToast } from 'heroui-native/toast'
import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'

import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS } from '@/features/caretaker/demo-wallet'
import { clearDialogueMemory } from '@/features/caretaker/wally-dialogue'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { getAlertPrefs, getLocalDateKey, setAlertPrefs, updateAlertState } from '@/features/notifications/alert-state'
import {
  enableBackgroundGuard,
  pauseBackgroundGuardTask,
  setMonitoredWalletTarget,
} from '@/features/notifications/background-monitor'
import {
  clearAllNotificationsOnDisconnect,
  configureForegroundNotificationHandler,
  dismissAllDeliveredNotifications,
  extendRentCooldownAfterLater,
  initNotificationChannelsAndCategories,
  NOTIFICATION_ACTION_LATER,
  resolveNotificationRoute,
  syncDailyCheckInSchedule,
} from '@/features/notifications/notification-service'

configureForegroundNotificationHandler()

const CONTEXTUAL_GUARD_TOAST_ID = 'wally-contextual-guard-prompt'

export async function maybePromptGuardAfterWin(toast: ReturnType<typeof useToast>['toast']): Promise<void> {
  try {
    const prefs = await getAlertPrefs()
    if (prefs.backgroundGuardEnabled || prefs.hasPromptedContextualPermission) return

    await setAlertPrefs({ hasPromptedContextualPermission: true })
    toast.show({
      id: CONTEXTUAL_GUARD_TOAST_ID,
      label: 'Enable Background Guard?',
      description: 'Let Wally watch pools, trapped rent & CoinGecko bag news while closed.',
      actionLabel: 'Enable Guard',
      duration: 'persistent',
      placement: 'bottom',
      variant: 'default',
      onActionPress: ({ hide }) => {
        hide(CONTEXTUAL_GUARD_TOAST_ID)
        void enableBackgroundGuard()
      },
    })
  } catch {
    // Ignore contextual prompt failures
  }
}

export function NotificationLifecycleBridge() {
  const router = useRouter()
  const rootNavigationState = useRootNavigationState()
  const isNavigationReady = Boolean(rootNavigationState?.key)
  const { account } = useMobileWallet()
  const { cluster } = useAppCluster()
  const isDemoEnabled = useStore($demoWalletEnabled)

  const connectedAddress = account ? String(account.address) : null
  const activeAddress = connectedAddress ?? (isDemoEnabled ? DEMO_TRENCH_WALLET_ADDRESS : null)
  const hadActiveSessionRef = useRef(false)
  const lastHandledResponseIdRef = useRef<string | null>(null)
  const pendingColdStartResponseRef = useRef<Notifications.NotificationResponse | null>(null)

  function handleNotificationResponse(response: Notifications.NotificationResponse | null) {
    if (!response) return
    const reqId = response.notification.request.identifier
    if (lastHandledResponseIdRef.current === `${reqId}:${response.actionIdentifier}`) return
    lastHandledResponseIdRef.current = `${reqId}:${response.actionIdentifier}`

    if (response.actionIdentifier === NOTIFICATION_ACTION_LATER) {
      void extendRentCooldownAfterLater(reqId)
      return
    }

    const rawUrl = response.notification.request.content.data?.url
    const target = resolveNotificationRoute(typeof rawUrl === 'string' ? rawUrl : undefined)
    if (target.params) {
      router.push({ pathname: target.pathname, params: target.params } as never)
    } else {
      router.push(target.pathname as never)
    }
  }

  useEffect(() => {
    void initNotificationChannelsAndCategories()

    let cancelled = false
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!response || cancelled) return
        pendingColdStartResponseRef.current = response
        if (isNavigationReady) {
          pendingColdStartResponseRef.current = null
          handleNotificationResponse(response)
        }
      })
      .catch(() => {})

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (!isNavigationReady) {
        pendingColdStartResponseRef.current = response
        return
      }
      handleNotificationResponse(response)
    })
    return () => {
      cancelled = true
      sub.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router])

  useEffect(() => {
    if (!isNavigationReady || !pendingColdStartResponseRef.current) return
    const pending = pendingColdStartResponseRef.current
    pendingColdStartResponseRef.current = null
    handleNotificationResponse(pending)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNavigationReady])

  // Clear delivered banners & refresh daily streak whenever app comes to foreground
  useEffect(() => {
    async function onAppBecameActive() {
      await dismissAllDeliveredNotifications()
      const todayKey = getLocalDateKey()
      const yesterdayKey = getLocalDateKey(Date.now() - 86_400_000)
      await updateAlertState((state) => {
        if (state.lastOpenedDateKey === todayKey) return state
        const nextStreak =
          state.lastOpenedDateKey === yesterdayKey ? state.streakDays + 1 : Math.max(1, state.streakDays)
        return {
          ...state,
          lastOpenedDateKey: todayKey,
          streakDays: nextStreak,
        }
      })
      const prefs = await getAlertPrefs()
      if (prefs.dailyCheckInEnabled) {
        await syncDailyCheckInSchedule()
      }
    }

    void onAppBecameActive()
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void onAppBecameActive()
      }
    })
    return () => {
      subscription.remove()
    }
  }, [])

  // Sync headless WorkManager target or wipe alert state completely on wallet disconnect
  useEffect(() => {
    if (activeAddress) {
      hadActiveSessionRef.current = true
      void setMonitoredWalletTarget({
        address: activeAddress,
        rpcUrl: cluster.url,
        displayName: account?.label ?? (isDemoEnabled ? 'Trencher' : 'Wally'),
        hasConnectedWallet: Boolean(connectedAddress),
      })
      void getAlertPrefs().then((prefs) => {
        if (prefs.backgroundGuardEnabled) {
          void enableBackgroundGuard()
        }
      })
      return
    }

    void setMonitoredWalletTarget(null)
    if (hadActiveSessionRef.current) {
      hadActiveSessionRef.current = false
      void clearAllNotificationsOnDisconnect()
      void clearDialogueMemory()
      void pauseBackgroundGuardTask()
    }
  }, [activeAddress, connectedAddress, isDemoEnabled, account?.label, cluster.url])

  return null
}
