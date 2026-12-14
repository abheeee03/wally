// Duotone · sun · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneSunIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path d="M7.75 12 a4.25 4.25 0 1 0 8.5 0 a4.25 4.25 0 1 0 -8.5 0 Z" stroke="none"></Path>
            <Path d="M7.75 12 a4.25 4.25 0 1 0 8.5 0 a4.25 4.25 0 1 0 -8.5 0 Z" fill="none"></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M19 12 L21.25 12" fill="none"></Path>
          </G>
          <G>
            <Path d="M16.95 16.95 L18.54 18.54" fill="none"></Path>
          </G>
          <G>
            <Path d="M12 19 L12 21.25" fill="none"></Path>
          </G>
          <G>
            <Path d="M7.05 16.95 L5.46 18.54" fill="none"></Path>
          </G>
          <G>
            <Path d="M5 12 L2.75 12" fill="none"></Path>
          </G>
          <G>
            <Path d="M7.05 7.05 L5.46 5.46" fill="none"></Path>
          </G>
          <G>
            <Path d="M12 5 L12 2.75" fill="none"></Path>
          </G>
          <G>
            <Path d="M16.95 7.05 L18.54 5.46" fill="none"></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
