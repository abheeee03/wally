import './polyfill'
import './src/features/notifications/background-monitor'
import './src/widgets/register-widget'
import { installRuntimeGuards } from './src/features/caretaker/lib/runtime-guards'
import 'expo-router/entry'

installRuntimeGuards()
