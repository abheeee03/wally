import { useStore } from '@nanostores/react'
import { useFocusEffect } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Checkbox } from 'heroui-native/checkbox'
import { Separator } from 'heroui-native/separator'
import { Switch } from 'heroui-native/switch'
import { useToast } from 'heroui-native/toast'
import { useCallback, useEffect, useState } from 'react'
import { Image, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native'
import { requestPinWidget, WidgetPreview } from 'react-native-android-widget'

import { useCSSVariable } from 'uniwind'
import { DuotoneAddIcon, DuotoneFeaturedIcon, DuotonePhoneIcon } from '@/components/icons/duotone'
import { $widgetRevision, updateWallyWidgetPrefs, WALLY_WIDGET_NAME } from '@/features/widget/sync-widget'
import { WALLY_WIDGET_POSES } from '@/features/widget/widget-poses'
import {
  DEFAULT_WIDGET_DATA,
  DEFAULT_WIDGET_PREFS,
  getWidgetState,
  type WidgetData,
  type WidgetPrefs,
} from '@/features/widget/widget-storage'
import { WallyWidget } from '@/widgets/WallyWidget'

type BooleanFieldPrefKey = Exclude<keyof WidgetPrefs, 'privacyMode' | 'wallyPose'>

const FIELD_CHECKBOX_ITEMS: { key: BooleanFieldPrefKey; label: string; description: string }[] = [
  { key: 'showWallyMessage', label: 'Wally Short Message', description: "Show Wally's live caretaker quip" },
  { key: 'showPortfolio', label: 'Portfolio Balance', description: 'Show total Solana USD balance' },
  { key: 'showPnl', label: 'Unrealized PnL', description: 'Show open PnL gain or loss' },
  { key: 'showTrappedRent', label: 'Claim Rent Pill', description: 'Show reclaimable SOL shortcut' },
  { key: 'showPoolSafety', label: 'Pool Safety Badge', description: 'Show thin-pool exposure status' },
  { key: 'showMarketPulse', label: 'Market Pulse (F&G)', description: 'Show CoinGecko Fear & Greed' },
]

export function WidgetSettingsCard({ refreshKey }: { refreshKey?: string }) {
  const foregroundColor = useCSSVariable('--foreground') as string
  const { toast } = useToast()
  const { width: screenWidth } = useWindowDimensions()
  const widgetRevision = useStore($widgetRevision)

  const [widgetData, setWidgetData] = useState<WidgetData>(DEFAULT_WIDGET_DATA)
  const [widgetPrefs, setWidgetPrefs] = useState<WidgetPrefs>(DEFAULT_WIDGET_PREFS)
  const [isPinning, setIsPinning] = useState(false)

  useEffect(() => {
    let active = true
    void getWidgetState().then(({ data, prefs }) => {
      if (!active) return
      setWidgetData(data)
      setWidgetPrefs(prefs)
    })
    return () => {
      active = false
    }
  }, [widgetRevision, refreshKey])

  useFocusEffect(
    useCallback(() => {
      let active = true
      void getWidgetState().then(({ data, prefs }) => {
        if (!active) return
        setWidgetData(data)
        setWidgetPrefs(prefs)
      })
      return () => {
        active = false
      }
    }, []),
  )

  const previewWidth = Math.max(250, Math.min(324, Math.floor(screenWidth - 72)))
  const previewHeight = 160

  const renderPreviewWidget = useCallback(
    () => <WallyWidget data={widgetData} prefs={widgetPrefs} />,
    [widgetData, widgetPrefs],
  )

  async function handleUpdatePref<K extends keyof WidgetPrefs>(key: K, value: WidgetPrefs[K]) {
    const optimistic = { ...widgetPrefs, [key]: value }
    setWidgetPrefs(optimistic)
    const saved = await updateWallyWidgetPrefs({ [key]: value })
    setWidgetPrefs(saved)
  }

  async function handlePinWidget() {
    if (Platform.OS !== 'android') {
      toast.show({
        description: 'Home screen widgets are supported on Android devices.',
        label: 'Android only',
        placement: 'bottom',
        variant: 'default',
      })
      return
    }

    setIsPinning(true)
    try {
      const accepted = await requestPinWidget({ widgetName: WALLY_WIDGET_NAME })
      toast.show({
        description: accepted
          ? 'Confirm the launcher prompt to place WallyWidget on your home screen.'
          : 'Your current launcher does not support one-tap pinning. Add Wally from the widget picker.',
        label: accepted ? 'Pin Request Sent' : 'Pin Not Supported',
        placement: 'bottom',
        variant: accepted ? 'success' : 'warning',
      })
    } catch (error) {
      toast.show({
        description: error instanceof Error ? error.message : 'Unable to request widget pin.',
        label: 'Pin Failed',
        placement: 'bottom',
        variant: 'danger',
      })
    } finally {
      setIsPinning(false)
    }
  }

  return (
    <Card className="gap-4 p-5">
      <View className="gap-1">
        <View className="flex-row items-center gap-2">
          <DuotonePhoneIcon color={foregroundColor} size={22} />
          <Card.Title className="flex-1 text-lg font-bold">Home Screen Widget</Card.Title>
        </View>
        <Card.Description className="leading-relaxed">
          Customize what Wally shows on your Android home screen. Changes update the live preview and pinned widget
          immediately.
        </Card.Description>
      </View>

      <View className="items-center py-1">
        <WidgetPreview
          height={previewHeight}
          renderWidget={renderPreviewWidget}
          showBorder={false}
          width={previewWidth}
        />
      </View>

      <View className="gap-2.5">
        <Text className="text-xs font-bold uppercase tracking-wider text-muted">Wally Face Pose</Text>
        <View className="flex-row flex-wrap gap-2">
          {WALLY_WIDGET_POSES.map((pose) => {
            const isSelected = widgetPrefs.wallyPose === pose.id
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                className={`items-center gap-1 rounded-2xl border px-2.5 py-2 ${
                  isSelected ? 'border-accent bg-accent/15' : 'border-border bg-surface-secondary'
                }`}
                key={pose.id}
                onPress={() => void handleUpdatePref('wallyPose', pose.id)}
              >
                <View className="h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-black">
                  {pose.image ? (
                    <Image resizeMode="contain" source={pose.image} style={{ height: 38, width: 38 }} />
                  ) : (
                    <DuotoneFeaturedIcon color={foregroundColor} size={18} />
                  )}
                </View>
                <Text className={`text-[11px] font-semibold ${isSelected ? 'text-foreground' : 'text-muted'}`}>
                  {pose.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>

      <View className="gap-3">
        <Text className="text-xs font-bold uppercase tracking-wider text-muted">Visible Widget Fields</Text>
        {FIELD_CHECKBOX_ITEMS.map((item) => (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: widgetPrefs[item.key] }}
            className="flex-row items-center justify-between gap-3 py-0.5"
            key={item.key}
            onPress={() => void handleUpdatePref(item.key, !widgetPrefs[item.key])}
          >
            <View className="flex-1">
              <Text className="text-sm font-semibold text-foreground">{item.label}</Text>
              <Text className="font-normal text-xs text-muted">{item.description}</Text>
            </View>
            <Checkbox
              accessibilityLabel={`Toggle ${item.label}`}
              isSelected={widgetPrefs[item.key]}
              onSelectedChange={(nextValue) => void handleUpdatePref(item.key, nextValue)}
              variant="secondary"
            />
          </Pressable>
        ))}

        <Separator className="my-1" />

        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <Text className="text-sm font-semibold text-foreground">Privacy Mode</Text>
            <Text className="font-normal text-xs text-muted">Mask dollar and PnL amounts as $••••</Text>
          </View>
          <Switch
            accessibilityLabel="Toggle Privacy Mode"
            isSelected={widgetPrefs.privacyMode}
            onSelectedChange={(nextValue) => void handleUpdatePref('privacyMode', nextValue)}
          />
        </View>
      </View>

      <Button isDisabled={isPinning} onPress={() => void handlePinWidget()} size="md" variant="primary">
        <View className="flex-row items-center gap-2">
          <DuotoneAddIcon color="#FFFFFF" size={18} />
          <Button.Label>{isPinning ? 'Requesting Pin...' : 'Pin Widget to Home Screen'}</Button.Label>
        </View>
      </Button>
    </Card>
  )
}
