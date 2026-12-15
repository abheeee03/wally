import Constants from 'expo-constants'
import { useStore } from '@nanostores/react'
import { useRouter } from 'expo-router'
import { ListGroup } from 'heroui-native/list-group'
import { Separator } from 'heroui-native/separator'
import { Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCSSVariable } from 'uniwind'

import { DuotoneFeaturedIcon, DuotoneNextIcon, DuotonePhoneIcon } from '@/components/icons/duotone'
import {
  $arcUnlocked,
  $wallySkin,
  getWallySkinOption,
  resolveEffectiveWallySkin,
} from '@/features/caretaker/wally-appearance'
import { CaretakerAlertsCard, CaretakerDemoSection } from '@/features/notifications/ui/caretaker-alerts-card'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { ShellUiThemeSwitcher } from '@/features/shell/ui/shell-ui-theme-switcher'
import { WalletPocketCard } from '@/features/wallet/ui/wallet-pocket-card'
import packageJson from '../../../package.json'

export function SettingsFeatureEntry() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [foregroundColor, mutedColor, surfaceSecondaryColor] = useCSSVariable([
    '--foreground',
    '--muted',
    '--surface-secondary',
  ]) as [string, string, string]
  const wallySkinId = useStore($wallySkin)
  const arcUnlocked = useStore($arcUnlocked)
  const wallySkinOption = getWallySkinOption(resolveEffectiveWallySkin(wallySkinId, arcUnlocked))
  const appName = Constants.expoConfig?.name ?? 'Wally'
  const appVersion = packageJson.version

  return (
    <ShellUiPage contentClassName="flex-1 justify-between gap-0" contentContainerClassName="pt-0">
      <View className="gap-5" style={{ paddingTop: insets.top + 10 }}>
        {/* Connected Wallet */}
        <WalletPocketCard />

        {/* Wallet & Appearance Section */}
        <View className="gap-2">
          <Text className="px-1 text-base font-normal text-muted">Wallet &amp; Appearance</Text>
          <ListGroup>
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
          <Text className="px-1 text-base font-normal text-muted">Appearance Theme</Text>
          <ShellUiThemeSwitcher />
        </View>

        {/* Demo */}
        <CaretakerDemoSection />
      </View>

      <Text className="font-normal w-full py-4 text-center text-xs text-muted">{`${appName} v${appVersion}`}</Text>
    </ShellUiPage>
  )
}
