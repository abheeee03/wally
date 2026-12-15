import { atom } from 'nanostores'
import React from 'react'
import { Platform } from 'react-native'
import { requestWidgetUpdate } from 'react-native-android-widget'

import {
  clearWidgetData,
  getWidgetPrefs,
  getWidgetState,
  setWidgetData,
  setWidgetPrefs,
  type WidgetData,
  type WidgetPrefs,
} from '@/features/widget/widget-storage'
import { WallyWidget } from '@/widgets/WallyWidget'

export const WALLY_WIDGET_NAME = 'WallyWidget'
export const $widgetRevision = atom<number>(0)

function bumpWidgetRevision(): void {
  $widgetRevision.set($widgetRevision.get() + 1)
}

async function pushWidgetUpdate(data: WidgetData, prefs: WidgetPrefs): Promise<void> {
  if (Platform.OS !== 'android') {
    return
  }

  try {
    await requestWidgetUpdate({
      widgetName: WALLY_WIDGET_NAME,
      renderWidget: () => <WallyWidget data={data} prefs={prefs} />,
      widgetNotFound: () => {
        // No widget pinned on launcher yet; no-op
      },
    })
  } catch {
    // Ignore launcher update errors when native module or host is unavailable
  }
}

export async function syncWallyWidgetData(data: WidgetData): Promise<WidgetData> {
  const saved = await setWidgetData(data)
  bumpWidgetRevision()
  const prefs = await getWidgetPrefs()
  await pushWidgetUpdate(saved, prefs)
  return saved
}

export async function updateWallyWidgetPrefs(partial: Partial<WidgetPrefs>): Promise<WidgetPrefs> {
  const { data, prefs } = await getWidgetState()
  const nextPrefs = await setWidgetPrefs({ ...prefs, ...partial })
  bumpWidgetRevision()
  await pushWidgetUpdate(data, nextPrefs)
  return nextPrefs
}

export async function refreshWallyWidget(): Promise<void> {
  const { data, prefs } = await getWidgetState()
  bumpWidgetRevision()
  await pushWidgetUpdate(data, prefs)
}

export async function resetWallyWidget(): Promise<WidgetData> {
  const reset = await clearWidgetData()
  bumpWidgetRevision()
  const prefs = await getWidgetPrefs()
  await pushWidgetUpdate(reset, prefs)
  return reset
}
