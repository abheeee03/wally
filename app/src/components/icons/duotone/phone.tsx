// Duotone · phone · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotonePhoneIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M9.75 2.5 H14.25 C16.73 2.5 18.25 4.02 18.25 6.5 V17.5 C18.25 19.98 16.73 21.5 14.25 21.5 H9.75 C7.27 21.5 5.75 19.98 5.75 17.5 V6.5 C5.75 4.02 7.27 2.5 9.75 2.5 Z"
              stroke="none"
            ></Path>
            <Path
              d="M9.75 2.5 H14.25 C16.73 2.5 18.25 4.02 18.25 6.5 V17.5 C18.25 19.98 16.73 21.5 14.25 21.5 H9.75 C7.27 21.5 5.75 19.98 5.75 17.5 V6.5 C5.75 4.02 7.27 2.5 9.75 2.5 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <Path d="M10.5 18 H13.5" fill="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
