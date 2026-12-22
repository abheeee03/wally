import Svg, { Path } from 'react-native-svg'

import type { TabIconProps } from '@/components/icons/home'

export function BattleIcon({ color = 'currentColor', size = 24 }: TabIconProps) {
  return (
    <Svg fill="none" height={size} stroke={color} strokeWidth={1.6} viewBox="0 0 24 24" width={size}>
      <Path
        d="M12 3v3m0 12v3M3 12h3m12 0h3m-9 6a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

export function BattleIconActive({ color = 'currentColor', size = 24 }: TabIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Path
        d="M12 2.25a.75.75 0 0 1 .75.75v1.552a7.503 7.503 0 0 1 6.698 6.698H21a.75.75 0 0 1 0 1.5h-1.552a7.503 7.503 0 0 1-6.698 6.698V21a.75.75 0 0 1-1.5 0v-1.552a7.503 7.503 0 0 1-6.698-6.698H3a.75.75 0 0 1 0-1.5h1.552a7.503 7.503 0 0 1 6.698-6.698V3a.75.75 0 0 1 .75-.75ZM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z"
        fill={color}
      />
      <Path d="M12 9.75a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5Z" fill={color} />
    </Svg>
  )
}
