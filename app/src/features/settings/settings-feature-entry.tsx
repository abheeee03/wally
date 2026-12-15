import Constants from 'expo-constants'
import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Chip } from 'heroui-native/chip'
import { ListGroup } from 'heroui-native/list-group'
import { Separator } from 'heroui-native/separator'
import { Switch } from 'heroui-native/switch'
import { useToast } from 'heroui-native/toast'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useCSSVariable } from 'uniwind'

import {
  DuotoneBackIcon,
  DuotoneCompassIcon,
  DuotoneFeaturedIcon,
  DuotoneNextIcon,
  DuotonePhoneIcon,
  DuotoneWalletIcon,
} from '@/components/icons/duotone'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS, setDemoWalletEnabled } from '@/features/caretaker/demo-wallet'
import {
  $arcUnlocked,
  $wallySkin,
  getWallySkinOption,
  resolveEffectiveWallySkin,
} from '@/features/caretaker/wally-appearance'
import { CaretakerAlertsCard } from '@/features/notifications/ui/caretaker-alerts-card'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { ShellUiThemeSwitcher } from '@/features/shell/ui/shell-ui-theme-switcher'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { $seekerSession } from '@/features/wallet/seeker-verification'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'
import { resetWallyWidget } from '@/features/widget/sync-widget'
import packageJson from '../../../package.json'

const WALLET_LOGOUT_TOAST_ID = 'settings-wallet-logout-error'
const WALLET_CONNECT_TOAST_ID = 'settings-wallet-connect-error'

function SettingsWalletHeroCard() {
  const wallet = useMobileWallet()
  const { toast } = useToast()
  const [isBusy, setIsBusy] = useState(false)

  const connectedAccount = wallet.account
  const isConnected = Boolean(connectedAccount)
  const displayAddress = connectedAccount ? String(connectedAccount.address) : DEMO_TRENCH_WALLET_ADDRESS
  const { data: skrDomain } = useGetPrimarySkrDomain((connectedAccount?.address ?? DEMO_TRENCH_WALLET_ADDRESS) as never)
  const { data: hasOnChainSgt } = useHasSeekerGenesisToken(
    (connectedAccount?.address ?? DEMO_TRENCH_WALLET_ADDRESS) as never,
  )
  const seekerSession = useStore($seekerSession)

  const isArcServerVerified =
    connectedAccount && seekerSession.activeAddress === connectedAccount.address.toString() && seekerSession.isSeeker
  const isSeekerVerified = Boolean(connectedAccount && (isArcServerVerified || hasOnChainSgt))

  const headerTitle = isConnected ? (skrDomain ?? connectedAccount?.label ?? 'Solana Wallet') : 'Demo Wallet'

  async function handleConnectWallet() {
    if (isBusy) return
    setIsBusy(true)
    try {
      toast.hide(WALLET_CONNECT_TOAST_ID)
      await wallet.connect()
      setDemoWalletEnabled(false)
    } catch (error) {
      toast.show({
        description: formatError(error),
        id: WALLET_CONNECT_TOAST_ID,
        label: 'Could not connect wallet',
        placement: 'bottom',
        variant: 'danger',
      })
    } finally {
      setIsBusy(false)
    }
  }

  async function handleLogout() {
    if (isBusy) return
    setIsBusy(true)
    try {
      toast.hide(WALLET_LOGOUT_TOAST_ID)
      await wallet.disconnect()
      setDemoWalletEnabled(false)
      await resetWallyWidget()
    } catch (error) {
      toast.show({
        description: formatError(error),
        id: WALLET_LOGOUT_TOAST_ID,
        label: 'Could not log out wallet',
        placement: 'bottom',
        variant: 'danger',
      })
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <View style={styles.walletCard}>
      <Svg height="100%" style={StyleSheet.absoluteFill} width="100%">
        <Defs>
          <LinearGradient id="settingsWalletBlueGrad" x1="0%" x2="100%" y1="0%" y2="100%">
            <Stop offset="0%" stopColor="#1D4ED8" />
            <Stop offset="52%" stopColor="#2563EB" />
            <Stop offset="100%" stopColor="#0EA5E9" />
          </LinearGradient>
        </Defs>
        <Rect fill="url(#settingsWalletBlueGrad)" height="100%" rx={24} ry={24} width="100%" />
        <Circle cx="88%" cy="16%" fill="#FFFFFF" fillOpacity="0.14" r="76" />
        <Circle cx="12%" cy="92%" fill="#38BDF8" fillOpacity="0.22" r="56" />
      </Svg>

      <View className="flex-1 justify-between gap-4 p-5">
        {/* Header: Icon + Demo Wallet / Connected label */}
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1 flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-white/20">
              <DuotoneWalletIcon color="#FFFFFF" size={22} />
            </View>
            <View className="flex-1">
              <Text className="text-lg font-bold text-white" numberOfLines={1}>
                {headerTitle}
              </Text>
              <Text className="text-xs font-medium text-blue-100" numberOfLines={1}>
                {isConnected ? 'Connected Wallet' : 'Demo Wallet · Read-Only Preview'}
              </Text>
            </View>
          </View>

          {isSeekerVerified ? (
            <View className="rounded-full bg-emerald-400/25 px-3 py-1">
              <Text className="text-xs font-bold text-emerald-100">Seeker</Text>
            </View>
          ) : null}
        </View>

        {/* Wallet Address */}
        <View className="gap-1.5">
          <Text className="text-[11px] font-semibold uppercase tracking-wider text-blue-100/90">
            {isConnected ? 'Wallet Address' : 'Demo Wallet Address'}
          </Text>
          <View className="flex-row items-center justify-between gap-2 rounded-2xl bg-black/20 px-4 py-3">
            <Text className="flex-1 font-mono text-sm font-bold text-white" numberOfLines={1}>
              {ellipsify(displayAddress, 8)}
            </Text>
            {!isConnected ? (
              <View className="rounded-full bg-white/15 px-2.5 py-0.5">
                <Text className="text-[11px] font-bold text-blue-50">Demo Wallet</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Action Button: Connect your wallet (Demo) OR Logout (Connected) */}
        {isConnected ? (
          <Pressable
            accessibilityLabel="Logout wallet"
            accessibilityRole="button"
            className="flex-row items-center justify-center gap-2 rounded-2xl bg-white/20 py-3"
            disabled={isBusy}
            onPress={() => void handleLogout()}
            style={({ pressed }) => ({ opacity: pressed || isBusy ? 0.72 : 1 })}
          >
            <DuotoneBackIcon color="#FFFFFF" size={16} />
            <Text className="text-sm font-bold text-white">{isBusy ? 'Logging out...' : 'Logout'}</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityLabel="Connect your wallet"
            accessibilityRole="button"
            className="flex-row items-center justify-center gap-2 rounded-2xl bg-white py-3"
            disabled={isBusy}
            onPress={() => void handleConnectWallet()}
            style={({ pressed }) => ({ opacity: pressed || isBusy ? 0.82 : 1 })}
          >
            <DuotoneWalletIcon color="#1D4ED8" size={16} />
            <Text className="text-sm font-bold text-blue-700">{isBusy ? 'Connecting...' : 'Connect your wallet'}</Text>
          </Pressable>
        )}
      </View>
    </View>
  )
}

export function SettingsFeatureEntry() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const wallet = useMobileWallet()
  const [foregroundColor, mutedColor, surfaceSecondaryColor] = useCSSVariable([
    '--foreground',
    '--muted',
    '--surface-secondary',
  ]) as [string, string, string]
  const isDemoEnabled = useStore($demoWalletEnabled)
  const wallySkinId = useStore($wallySkin)
  const arcUnlocked = useStore($arcUnlocked)
  const wallySkinOption = getWallySkinOption(resolveEffectiveWallySkin(wallySkinId, arcUnlocked))
  const appName = Constants.expoConfig?.name ?? 'Wally'
  const appVersion = packageJson.version

  function handleToggleDemoWallet(enabled: boolean) {
    setDemoWalletEnabled(enabled)
    if (!enabled && !wallet.account) {
      void resetWallyWidget()
    }
  }

  return (
    <ShellUiPage contentClassName="flex-1 justify-between gap-0" contentContainerClassName="pt-0">
      <View className="gap-5" style={{ paddingTop: insets.top + 10 }}>
        {/* Blue Gradient Wallet Card */}
        <SettingsWalletHeroCard />

        {/* Wallet & Appearance Section */}
        <View className="gap-2">
          <Text className="px-1 text-xs font-bold uppercase tracking-wider text-muted">Wallet &amp; Appearance</Text>
          <ListGroup>
            <ListGroup.Item onPress={() => handleToggleDemoWallet(!isDemoEnabled)}>
              <ListGroup.ItemPrefix>
                <View
                  className="h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: surfaceSecondaryColor }}
                >
                  <DuotoneCompassIcon color={foregroundColor} size={20} />
                </View>
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <View className="flex-row items-center gap-2">
                  <ListGroup.ItemTitle>Preview Trench Wallet</ListGroup.ItemTitle>
                  {isDemoEnabled ? (
                    <Chip color="warning" size="sm" variant="soft">
                      ACTIVE
                    </Chip>
                  ) : null}
                </View>
                <ListGroup.ItemDescription>
                  {`Read live data from ${ellipsify(DEMO_TRENCH_WALLET_ADDRESS)}`}
                </ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix>
                <Switch
                  accessibilityLabel="Toggle Preview Active Trench Wallet"
                  isSelected={isDemoEnabled}
                  onSelectedChange={handleToggleDemoWallet}
                />
              </ListGroup.ItemSuffix>
            </ListGroup.Item>

            <Separator className="mx-4" />

            <ListGroup.Item onPress={() => router.push('/customize')}>
              <ListGroup.ItemPrefix>
                <View
                  className="h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: surfaceSecondaryColor }}
                >
                  <DuotoneFeaturedIcon color={foregroundColor} size={20} />
                </View>
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>Customize Wally</ListGroup.ItemTitle>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix>
                <View className="flex-row items-center gap-2">
                  <View
                    className="h-3 w-3 rounded-full"
                    style={{
                      backgroundColor: wallySkinOption.outerBody,
                      borderColor: wallySkinOption.previewShadow,
                      borderWidth: 1,
                    }}
                  />
                  <Text className="text-xs font-semibold text-muted">{wallySkinOption.label}</Text>
                  <DuotoneNextIcon color={mutedColor} size={18} />
                </View>
              </ListGroup.ItemSuffix>
            </ListGroup.Item>

            <Separator className="mx-4" />

            <ListGroup.Item onPress={() => router.push('/settings/widget')}>
              <ListGroup.ItemPrefix>
                <View
                  className="h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: surfaceSecondaryColor }}
                >
                  <DuotonePhoneIcon color={foregroundColor} size={20} />
                </View>
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>Widget Settings</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>
                  Customize home screen widget fields &amp; privacy mode
                </ListGroup.ItemDescription>
              </ListGroup.ItemContent>
              <ListGroup.ItemSuffix>
                <DuotoneNextIcon color={mutedColor} size={18} />
              </ListGroup.ItemSuffix>
            </ListGroup.Item>
          </ListGroup>
        </View>

        {/* Caretaker Alerts */}
        <CaretakerAlertsCard />

        {/* Theme */}
        <View className="gap-2">
          <Text className="px-1 text-xs font-bold uppercase tracking-wider text-muted">Appearance Theme</Text>
          <ShellUiThemeSwitcher />
        </View>
      </View>

      <Text className="font-normal w-full py-4 text-center text-xs text-muted">{`${appName} v${appVersion}`}</Text>
    </ShellUiPage>
  )
}

const styles = StyleSheet.create({
  walletCard: {
    borderRadius: 24,
    minHeight: 168,
    overflow: 'hidden',
    shadowColor: '#1D4ED8',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 16,
    elevation: 6,
  },
})
