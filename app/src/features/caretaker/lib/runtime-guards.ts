import { GLView } from 'expo-gl'
import { LogBox, Platform } from 'react-native'
import { configureReanimatedLogger, ReanimatedLogLevel } from 'react-native-reanimated'

const REANIMATED_WEB_DEPS_WARNING = 'Dependencies should only be used on the web and are always ignored on native'

let guardsInstalled = false

/**
 * Installs defensive runtime guards for third-party native quirks:
 * 1. Prevents `expo-gl` `GLUtils.configureLogging(undefined)` crash when Android delivers a stale
 *    `onSurfaceCreate` event after a `GLView` has already unmounted or destroyed its context.
 * 2. Filters out the third-party `number-flow-react-native` Reanimated web-dependency warning in dev.
 */
export function installRuntimeGuards(): void {
  if (guardsInstalled) return
  guardsInstalled = true

  if (Platform.OS !== 'web') {
    patchExpoGlSurfaceCreate()
  }

  if (__DEV__) {
    suppressThirdPartyReanimatedDepsWarning()
  }
}

function patchExpoGlSurfaceCreate(): void {
  type GLViewInstance = GLView & {
    _onSurfaceCreate?: ((event: { nativeEvent?: { exglCtxId?: number } }) => void) & {
      __wallySafeWrapped?: boolean
    }
  }

  const proto = GLView.prototype as unknown as {
    render?: (this: GLViewInstance) => unknown
  }
  const originalRender = proto.render
  if (typeof originalRender !== 'function') return

  proto.render = function patchedGLViewRender(this: GLViewInstance) {
    const handler = this._onSurfaceCreate
    if (typeof handler === 'function' && !handler.__wallySafeWrapped) {
      const wrapped = ((event: { nativeEvent?: { exglCtxId?: number } }) => {
        const ctxId = event?.nativeEvent?.exglCtxId
        const contexts = (globalThis as { __EXGLContexts?: Record<string, unknown> }).__EXGLContexts
        if (!contexts || ctxId === undefined || ctxId === null || !contexts[String(ctxId)]) {
          return
        }
        handler(event)
      }) as NonNullable<GLViewInstance['_onSurfaceCreate']>
      wrapped.__wallySafeWrapped = true
      this._onSurfaceCreate = wrapped
    }

    return originalRender.call(this)
  }
}

function suppressThirdPartyReanimatedDepsWarning(): void {
  LogBox.ignoreLogs([`[Reanimated] ${REANIMATED_WEB_DEPS_WARNING}`])

  configureReanimatedLogger({
    level: ReanimatedLogLevel.warn,
    strict: false,
  })

  const g = globalThis as {
    __reanimatedLoggerConfig?: {
      logFunction?: (data: { level: number; message: string }) => void
      level?: number
      strict?: boolean
    }
  }

  const config = g.__reanimatedLoggerConfig
  if (config && typeof config.logFunction === 'function') {
    const originalLogFunction = config.logFunction
    config.logFunction = (data: { level: number; message: string }) => {
      if (typeof data?.message === 'string' && data.message.includes(REANIMATED_WEB_DEPS_WARNING)) {
        return
      }
      originalLogFunction(data)
    }
  }
}
