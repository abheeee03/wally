import { Image, Linking, Pressable, Text } from 'react-native'

import CGAPI_LOCKUP_DARK from '@/assets/images/CGAPI-Lockup-Dark-Mode.png'
import CGAPI_LOCKUP_LIGHT from '@/assets/images/CGAPI-Lockup-Light-Mode.png'
import { useUniwind } from 'uniwind'

const COINGECKO_API_ATTRIBUTION_URL = 'https://www.coingecko.com/en/api?utm_source=wally&utm_medium=referral'

export function CoinGeckoAttribution() {
  const { theme } = useUniwind()
  const isDark = theme === 'dark'

  return (
    <Pressable
      accessibilityLabel="Powered by CoinGecko API"
      accessibilityRole="link"
      className="flex-row items-center justify-center gap-2 py-2.5"
      onPress={() => void Linking.openURL(COINGECKO_API_ATTRIBUTION_URL)}
    >
      <Text className="font-medium text-sm text-muted">Powered by</Text>
      <Image
        accessibilityIgnoresInvertColors
        resizeMode="contain"
        source={isDark ? CGAPI_LOCKUP_DARK : CGAPI_LOCKUP_LIGHT}
        style={{ width: 132, height: 24 }}
      />
    </Pressable>
  )
}
