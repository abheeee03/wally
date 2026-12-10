import Constants from 'expo-constants'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Link } from 'expo-router'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { Pressable, Switch, Text, View } from 'react-native'

import { CustomizeIcon } from '@/components/icons/customize'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS, setDemoWalletEnabled } from '@/features/caretaker/demo-wallet'
import {
  $arcUnlocked,
  $wallySkin,
  getWallySkinOption,
  resolveEffectiveWallySkin,
} from '@/features/caretaker/wally-appearance'
import { useCSSVariable } from 'uniwind'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { ShellUiThemeSwitcher } from '@/features/shell/ui/shell-ui-theme-switcher'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'
import { CaretakerAlertsCard } from '@/features/notifications/ui/caretaker-alerts-card'
import { resetWallyWidget } from '@/features/widget/sync-widget'
import { WidgetSettingsCard } from '@/features/widget/widget-settings-card'
import packageJson from '../../../package.json'

export function SettingsFeatureEntry() {
  const wallet = useMobileWallet()
  const tintColor = useCSSVariable('--accent') as string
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
    <ShellUiPage contentClassName="flex-1 justify-between gap-0">
      <View className="gap-6">
        {wallet.account ? <WalletFeatureAccount account={wallet.account} disconnect={wallet.disconnect} /> : null}
        <Card className="gap-2 p-5">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 flex-row items-center gap-2">
              <Ionicons color={tintColor} name="flask-outline" size={22} />
              <Card.Title className="flex-1 text-lg font-bold">Preview Active Trench Wallet</Card.Title>
            </View>
            <Switch onValueChange={handleToggleDemoWallet} value={isDemoEnabled} />
          </View>
          <Card.Description className="leading-relaxed">
            Read live CoinGecko balances and pool risk from {ellipsify(DEMO_TRENCH_WALLET_ADDRESS)} while keeping your
            own MWA wallet for signing.
          </Card.Description>
          {isDemoEnabled ? (
            <Chip className="self-start" color="warning" size="sm" variant="soft">
              PREVIEW DATA ACTIVE
            </Chip>
          ) : null}
        </Card>

        <WidgetSettingsCard refreshKey={`${Boolean(wallet.account)}:${isDemoEnabled}`} />

        <CaretakerAlertsCard />

        <Link asChild href="/customize">
          <Pressable accessibilityRole="button">
            <Card className="gap-2 p-5">
              <View className="flex-row items-center gap-2">
                <CustomizeIcon color={tintColor} size={22} />
                <Card.Title className="flex-1 text-xl font-bold">Customize Wally</Card.Title>
                <View
                  className="h-3.5 w-3.5 rounded-full"
                  style={{
                    backgroundColor: wallySkinOption.outerBody,
                    borderColor: wallySkinOption.previewShadow,
                    borderWidth: 1,
                  }}
                />
                <Text className="text-xs font-semibold text-muted">{wallySkinOption.label}</Text>
                <Ionicons color={tintColor} name="chevron-forward" size={18} />
              </View>
              <Card.Description className="leading-relaxed">
                Preview and switch Wally&apos;s robot skin palette.
              </Card.Description>
            </Card>
          </Pressable>
        </Link>

        <Link asChild href="/settings/cluster">
          <Pressable accessibilityRole="button">
            <Card className="gap-2 p-5">
              <View className="flex-row items-center gap-2">
                <Ionicons color={tintColor} name="server-outline" size={22} />
                <Card.Title className="flex-1 text-xl font-bold">Cluster</Card.Title>
                <Ionicons color={tintColor} name="chevron-forward" size={18} />
              </View>
              <Card.Description className="leading-relaxed">RPC and wallet authorization target.</Card.Description>
            </Card>
          </Pressable>
        </Link>
        <ShellUiThemeSwitcher />
      </View>
      <Text className="font-normal w-full py-3 text-center text-muted">{`${appName} v${appVersion}`}</Text>
    </ShellUiPage>
  )
}
