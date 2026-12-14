// Duotone · music · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneMusicIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path d="M3.75 17.75 a2.75 2.75 0 1 0 5.5 0 a2.75 2.75 0 1 0 -5.5 0 Z" stroke="none"></Path>
            <Path d="M3.75 17.75 a2.75 2.75 0 1 0 5.5 0 a2.75 2.75 0 1 0 -5.5 0 Z" fill="none"></Path>
          </G>
          <G>
            <Path d="M14.75 15.75 a2.75 2.75 0 1 0 5.5 0 a2.75 2.75 0 1 0 -5.5 0 Z" stroke="none"></Path>
            <Path d="M14.75 15.75 a2.75 2.75 0 1 0 5.5 0 a2.75 2.75 0 1 0 -5.5 0 Z" fill="none"></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path
              d="M9.25 17.75 V7.6 c0 -.85 .6 -1.6 1.45 -1.8 l7.85 -1.9 c.9 -.2 1.7 .45 1.7 1.35 V15.75"
              fill="none"
            ></Path>
          </G>
          <G>
            <Path d="M9.25 10.5 L20.25 7.9" fill="none"></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
