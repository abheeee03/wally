// Duotone · wifi · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneWifiIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path d="M2.63 9.63 A13.25 13.25 0 0 1 21.37 9.63" fill="none"></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M5.81 12.81 A8.75 8.75 0 0 1 18.19 12.81" fill="none"></Path>
          </G>
          <G>
            <Path d="M8.99 15.99 A4.25 4.25 0 0 1 15.01 15.99" fill="none"></Path>
          </G>
          <G>
            <Path d="M10.9 19 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" stroke="none"></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
