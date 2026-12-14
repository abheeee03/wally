// Duotone · add · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneAddIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path d="M12 4.5 V19.5" fill="none"></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M4.5 12 H19.5" fill="none"></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
