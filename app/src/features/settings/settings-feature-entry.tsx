import Constants from 'expo-constants'
import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Chip } from 'heroui-native/chip'
import { ListGroup } from 'heroui-native/list-group'
import { Separator } from 'heroui-native/separator'
import { Switch } from 'heroui-native/switch'
import { Text, View } from 'react-native'
import { useCSSVariable } from 'uniwind'

import {
  DuotoneCloudIcon,
  DuotoneCompassIcon,
  DuotoneFeaturedIcon,
  DuotoneNextIcon,
  DuotonePhoneIcon,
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
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'
import { resetWallyWidget } from '@/features/widget/sync-widget'
import packageJson from '../../../package.json'

export function SettingsFeatureEntry() {
  const router = useRouter()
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
    <ShellUiPage contentClassName="flex-1 justify-between gap-0">
      <View className="gap-5">
        {wallet.account ? <WalletFeatureAccount account={wallet.account} disconnect={wallet.disconnect} /> : null}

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
                <ListGroup.ItemDescription>Switch robot skins &amp; Seeker exclusives</ListGroup.ItemDescription>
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
          </ListGroup>
        </View>

        {/* Widget & Network Section */}
        <View className="gap-2">
          <Text className="px-1 text-xs font-bold uppercase tracking-wider text-muted">Widget &amp; Network</Text>
          <ListGroup>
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

            <Separator className="mx-4" />

            <ListGroup.Item onPress={() => router.push('/settings/cluster')}>
              <ListGroup.ItemPrefix>
                <View
                  className="h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: surfaceSecondaryColor }}
                >
                  <DuotoneCloudIcon color={foregroundColor} size={20} />
                </View>
              </ListGroup.ItemPrefix>
              <ListGroup.ItemContent>
                <ListGroup.ItemTitle>Cluster</ListGroup.ItemTitle>
                <ListGroup.ItemDescription>RPC and wallet authorization target</ListGroup.ItemDescription>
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
