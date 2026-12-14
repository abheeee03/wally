// Duotone · compass · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneCompassIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path d="M2.75 12 a9.25 9.25 0 1 0 18.5 0 a9.25 9.25 0 1 0 -18.5 0 Z" stroke="none"></Path>
            <Path d="M2.75 12 a9.25 9.25 0 1 0 18.5 0 a9.25 9.25 0 1 0 -18.5 0 Z" fill="none"></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <Path
            d="M15.23 8.17 Q16.25 7.75 15.83 8.77 L14.17 12.73 Q13.75 13.75 12.73 14.17 L8.77 15.83 Q7.75 16.25 8.17 15.23 L9.83 11.27 Q10.25 10.25 11.27 9.83 Z"
            fill="none"
          ></Path>
        </G>
      </G>
    </Svg>
  )
}
