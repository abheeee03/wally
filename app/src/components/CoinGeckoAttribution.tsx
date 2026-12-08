import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, View } from 'react-native'

import { useTheme } from '@/features/shell/data-access/use-theme'

export function CoinGeckoAttribution() {
  const { mutedColor } = useTheme()

  return (
    <View className="flex-row items-center justify-center gap-1.5 py-2">
      <Ionicons color={mutedColor} name="analytics-outline" size={14} />
      <Text className="font-normal text-xs text-muted">Market & wallet data powered by CoinGecko</Text>
    </View>
  )
}
