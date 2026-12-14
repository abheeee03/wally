// Duotone · battery · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneBatteryIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M6 6.75 H15.75 C17.92 6.75 19.25 8.08 19.25 10.25 V13.75 C19.25 15.92 17.92 17.25 15.75 17.25 H6 C3.83 17.25 2.5 15.92 2.5 13.75 V10.25 C2.5 8.08 3.83 6.75 6 6.75 Z"
              stroke="none"
            ></Path>
            <Path
              d="M6 6.75 H15.75 C17.92 6.75 19.25 8.08 19.25 10.25 V13.75 C19.25 15.92 17.92 17.25 15.75 17.25 H6 C3.83 17.25 2.5 15.92 2.5 13.75 V10.25 C2.5 8.08 3.83 6.75 6 6.75 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M21.5 10.5 V13.5" fill="none"></Path>
          </G>
          <Path d="M6.75 10 V14" fill="none"></Path>
          <Path d="M10.25 10 V14" fill="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
