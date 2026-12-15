import React from 'react'
import type { WidgetTaskHandlerProps } from 'react-native-android-widget'

import { DEFAULT_WIDGET_DATA, DEFAULT_WIDGET_PREFS, getWidgetState } from '@/features/widget/widget-storage'
import { WallyWidget } from '@/widgets/WallyWidget'

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      try {
        const { data, prefs } = await getWidgetState()
        props.renderWidget(<WallyWidget data={data} prefs={prefs} />)
      } catch {
        props.renderWidget(<WallyWidget data={DEFAULT_WIDGET_DATA} prefs={DEFAULT_WIDGET_PREFS} />)
      }
      break
    }
    case 'WIDGET_DELETED':
    case 'WIDGET_CLICK':
    default:
      break
  }
}
