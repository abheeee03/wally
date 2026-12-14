import {
  AndroidImportance,
  AndroidNotificationPriority,
  AndroidNotificationVisibility,
  cancelAllScheduledNotificationsAsync,
  cancelScheduledNotificationAsync,
  dismissAllNotificationsAsync,
  dismissNotificationAsync,
  getPermissionsAsync,
  IosAuthorizationStatus,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationCategoryAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  type NotificationContentInput,
  type NotificationTriggerInput,
} from 'expo-notifications'
import { Platform } from 'react-native'

import {
  getAlertPrefs,
  getAlertState,
  getLocalDateKey,
  updateAlertState,
  wipeAlertState,
} from '@/features/notifications/alert-state'
import {
  RENT_LATER_COOLDOWN_MS,
  type GeneratedAlertNotification,
  type WallyAlertChannelId,
} from '@/features/notifications/diff-engine'

export const NOTIFICATION_ACTION_SWEEP_NOW = 'SWEEP_NOW'
export const NOTIFICATION_ACTION_LATER = 'LATER'
export const NOTIFICATION_ACTION_AUDIT_TOKEN = 'AUDIT_TOKEN'

let channelsInitialized = false

export function configureForegroundNotificationHandler(): void {
  setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  })
}

export async function initNotificationChannelsAndCategories(): Promise<void> {
  if (channelsInitialized || Platform.OS === 'web') return
  channelsInitialized = true

  try {
    if (Platform.OS === 'android') {
      await Promise.all([
        setNotificationChannelAsync('caretaker-risk', {
          name: 'Caretaker Risk Alerts',
          description: 'High-priority warnings when a held token drops below $50K liquidity or PnL slides >15%.',
          importance: AndroidImportance.HIGH,
          sound: 'alert.wav',
          enableVibrate: true,
          vibrationPattern: [0, 220, 140, 260],
          enableLights: true,
          lightColor: '#EF4444',
          lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        }),
        setNotificationChannelAsync('rent-found', {
          name: 'Trapped SOL Rent Alerts',
          description: 'Notifies when empty token accounts accumulate reclaimable SOL.',
          importance: AndroidImportance.DEFAULT,
          sound: 'chirp.wav',
          enableVibrate: true,
          vibrationPattern: [0, 180],
          lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        }),
        setNotificationChannelAsync('bag-intel', {
          name: 'CoinGecko Bag Insights',
          description: 'New CoinGecko briefings and articles matching tokens in your wallet.',
          importance: AndroidImportance.DEFAULT,
          enableVibrate: false,
          lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        }),
        setNotificationChannelAsync('daily-checkin', {
          name: 'Daily Caretaker Check-In',
          description: 'Quiet 9:30 AM reminder to keep your daily health streak alive.',
          importance: AndroidImportance.LOW,
          sound: null,
          enableVibrate: false,
          lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        }),
      ])
    }

    await Promise.all([
      setNotificationCategoryAsync('rent-found', [
        {
          identifier: NOTIFICATION_ACTION_SWEEP_NOW,
          buttonTitle: 'Sweep Now',
          options: { opensAppToForeground: true },
        },
        {
          identifier: NOTIFICATION_ACTION_LATER,
          buttonTitle: 'Later',
          options: { opensAppToForeground: false },
        },
      ]),
      setNotificationCategoryAsync('caretaker-risk', [
        {
          identifier: NOTIFICATION_ACTION_AUDIT_TOKEN,
          buttonTitle: 'Audit Token',
          options: { opensAppToForeground: true },
        },
      ]),
    ])
  } catch {
    // Ignore channel/category init errors on unsupported hosts
  }
}

export async function getNotificationPermissionGranted(): Promise<boolean> {
  if (Platform.OS === 'web') return false
  try {
    const existing = await getPermissionsAsync()
    return existing.granted || existing.ios?.status === IosAuthorizationStatus.PROVISIONAL
  } catch {
    return false
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false
  await initNotificationChannelsAndCategories()
  try {
    const current = await getPermissionsAsync()
    if (current.granted) return true
    const requested = await requestPermissionsAsync()
    return requested.granted
  } catch {
    return false
  }
}

export async function dispatchAlertNotificationNow(alert: GeneratedAlertNotification): Promise<string | null> {
  if (Platform.OS === 'web') return null
  await initNotificationChannelsAndCategories()

  const permitted = await getNotificationPermissionGranted()
  if (!permitted) return null

  return scheduleNotificationAsync({
    content: {
      title: alert.title,
      body: alert.body,
      categoryIdentifier: alert.categoryId,
      sound: alert.channelId === 'caretaker-risk' ? 'alert.wav' : alert.channelId === 'rent-found' ? 'chirp.wav' : true,
      priority:
        alert.channelId === 'caretaker-risk' ? AndroidNotificationPriority.HIGH : AndroidNotificationPriority.DEFAULT,
      color: alert.channelId === 'caretaker-risk' ? '#EF4444' : '#2563EB',
      data: alert.data,
    },
    trigger: {
      channelId: alert.channelId,
    },
  })
}

export async function scheduleTestAlertNotification(kind: 'rent' | 'risk'): Promise<string | null> {
  const granted = await ensureNotificationPermission()
  if (!granted) return null

  const channelId: WallyAlertChannelId = kind === 'risk' ? 'caretaker-risk' : 'rent-found'
  const content: NotificationContentInput =
    kind === 'risk'
      ? {
          title: 'Yo, SMOG liquidity just got thin',
          body: 'Pool reserve dropped to $15.8K. Tap to audit top holders before getting stuck.',
          categoryIdentifier: 'caretaker-risk',
          sound: 'alert.wav',
          priority: AndroidNotificationPriority.HIGH,
          color: '#EF4444',
          data: {
            url: 'wally://portfolio?mint=7BgBvyjrZX1YKz4oh9mjb8ZScatkkwb8DzFx7LoiVkM3',
            mint: '7BgBvyjrZX1YKz4oh9mjb8ZScatkkwb8DzFx7LoiVkM3',
            kind: 'risk',
          },
        }
      : {
          title: 'Free SOL on the floor (+0.014 SOL)',
          body: 'Found 7 empty accounts locking ~$2.50. Tap to let me vacuum it back.',
          categoryIdentifier: 'rent-found',
          sound: 'chirp.wav',
          priority: AndroidNotificationPriority.DEFAULT,
          color: '#2563EB',
          data: {
            url: 'wally://reclaim',
            kind: 'rent',
          },
        }

  return scheduleNotificationAsync({
    content,
    trigger: {
      type: SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 3,
      channelId,
    },
  })
}

export async function syncDailyCheckInSchedule(): Promise<string | null> {
  if (Platform.OS === 'web') return null
  await initNotificationChannelsAndCategories()

  const [prefs, state, permitted] = await Promise.all([
    getAlertPrefs(),
    getAlertState(),
    getNotificationPermissionGranted(),
  ])

  if (state.dailyCheckInNotificationId) {
    try {
      await cancelScheduledNotificationAsync(state.dailyCheckInNotificationId)
    } catch {
      // Ignore already-fired or missing scheduled ID
    }
  }

  if (!prefs.dailyCheckInEnabled || !permitted) {
    await updateAlertState((latest) => ({ ...latest, dailyCheckInNotificationId: null }))
    return null
  }

  const todayKey = getLocalDateKey()
  const streak = Math.max(1, state.streakDays)
  const alreadyOpenedToday = state.lastOpenedDateKey === todayKey

  // Schedule local OS trigger for 9:30 AM daily; if already checked in today before 9:30 AM, schedule for tomorrow 9:30 AM.
  const now = new Date()
  const trigger: NotificationTriggerInput =
    (alreadyOpenedToday && now.getHours() < 9) || (alreadyOpenedToday && now.getHours() === 9 && now.getMinutes() < 30)
      ? {
          type: SchedulableTriggerInputTypes.DATE,
          date: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 30, 0),
          channelId: 'daily-checkin',
        }
      : {
          type: SchedulableTriggerInputTypes.DAILY,
          hour: 9,
          minute: 30,
          channelId: 'daily-checkin',
        }

  const id = await scheduleNotificationAsync({
    content: {
      title: "Wally's up — quick bag check?",
      body: `Day ${streak} streak on the line. Tap for a 5-second health scan.`,
      sound: false,
      priority: AndroidNotificationPriority.LOW,
      data: {
        url: 'wally://',
        kind: 'daily-checkin',
      },
    },
    trigger,
  })

  await updateAlertState((latest) => ({ ...latest, dailyCheckInNotificationId: id }))
  return id
}

export async function extendRentCooldownAfterLater(notificationId?: string): Promise<void> {
  const nowMs = Date.now()
  await updateAlertState(
    (latest) => ({
      ...latest,
      cooldowns: {
        ...latest.cooldowns,
        rent: nowMs + RENT_LATER_COOLDOWN_MS,
      },
    }),
    nowMs,
  )
  if (notificationId) {
    try {
      await dismissNotificationAsync(notificationId)
    } catch {
      // Ignore dismiss error
    }
  }
}

export async function dismissAllDeliveredNotifications(): Promise<void> {
  if (Platform.OS === 'web') return
  try {
    await dismissAllNotificationsAsync()
  } catch {
    // Ignore dismiss errors on unsupported hosts
  }
}

export async function clearAllNotificationsOnDisconnect(): Promise<void> {
  if (Platform.OS !== 'web') {
    try {
      await Promise.all([cancelAllScheduledNotificationsAsync(), dismissAllNotificationsAsync()])
    } catch {
      // Ignore cancel errors
    }
  }
  await wipeAlertState()
}

export { resolveNotificationRoute } from '@/features/notifications/diff-engine'
