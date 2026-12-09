import React from 'react'
import type { WidgetTaskHandlerProps } from 'react-native-android-widget'

import { getWidgetState } from '@/features/widget/widget-storage'
import { WallyWidget } from '@/widgets/WallyWidget'

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      const { data, prefs } = await getWidgetState()
      props.renderWidget(<WallyWidget data={data} prefs={prefs} />)
      break
    }
    case 'WIDGET_DELETED':
    case 'WIDGET_CLICK':
    default:
      break
  }
}
