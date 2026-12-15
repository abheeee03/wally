import './polyfill'
import './src/features/notifications/background-monitor'
import { installRuntimeGuards } from './src/features/caretaker/lib/runtime-guards'
import 'expo-router/entry'

installRuntimeGuards()

import { Platform } from 'react-native'
import { registerWidgetTaskHandler } from 'react-native-android-widget'

import { widgetTaskHandler } from './src/widgets/widget-task-handler'

if (Platform.OS === 'android') {
  registerWidgetTaskHandler(widgetTaskHandler)
}
