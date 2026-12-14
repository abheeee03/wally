// Duotone · cart · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneCartIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M5.93 6.5 L7.6 14 c.2 .9 1 1.5 1.9 1.5 h8.3 c.9 0 1.6 -.6 1.9 -1.4 l1.7 -5.6 c.3 -1 -.4 -2 -1.5 -2 Z"
              stroke="none"
            ></Path>
          </G>
          <G>
            <Path
              d="M2.5 3.5 h1.3 c.9 0 1.6 .6 1.8 1.5 L7.6 14 c.2 .9 1 1.5 1.9 1.5 h8.3 c.9 0 1.6 -.6 1.9 -1.4 l1.7 -5.6 c.3 -1 -.4 -2 -1.5 -2 H6"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M8 19.75 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 Z" stroke="none"></Path>
            <Path d="M8 19.75 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 Z" fill="none"></Path>
          </G>
          <G>
            <Path d="M16 19.75 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 Z" stroke="none"></Path>
            <Path d="M16 19.75 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 Z" fill="none"></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
