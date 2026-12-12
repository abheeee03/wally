import { cn } from 'heroui-native/utils'
import { Image, Linking, Pressable, Text } from 'react-native'

import CGAPI_LOCKUP_DARK from '@/assets/images/CGAPI-Lockup-Dark-Mode.png'
import CGAPI_LOCKUP_LIGHT from '@/assets/images/CGAPI-Lockup-Light-Mode.png'
import { useUniwind } from 'uniwind'

const COINGECKO_API_ATTRIBUTION_URL = 'https://www.coingecko.com/en/api?utm_source=wally&utm_medium=referral'

export function CoinGeckoAttribution({
  size = 'default',
  align = 'center',
}: {
  size?: 'default' | 'sm'
  align?: 'center' | 'start'
} = {}) {
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const isSmall = size === 'sm'

  return (
    <Pressable
      accessibilityLabel="Powered by CoinGecko API"
      accessibilityRole="link"
      className={cn(
        'flex-row items-center',
        align === 'start' ? 'justify-start self-start' : 'justify-center',
        isSmall ? 'gap-1.5 pt-0.5' : 'gap-2 py-2.5',
      )}
      onPress={() => void Linking.openURL(COINGECKO_API_ATTRIBUTION_URL)}
    >
      <Text className={cn('font-medium text-muted', isSmall ? 'text-[11px]' : 'text-sm')}>Powered by</Text>
      <Image
        accessibilityIgnoresInvertColors
        resizeMode="contain"
        source={isDark ? CGAPI_LOCKUP_DARK : CGAPI_LOCKUP_LIGHT}
        style={isSmall ? { width: 88, height: 16 } : { width: 132, height: 24 }}
      />
    </Pressable>
  )
}
