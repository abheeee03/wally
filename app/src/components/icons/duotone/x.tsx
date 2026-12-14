// Duotone · x · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneXIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}></G>
        <G fill={color} stroke={color}>
          <G>
            <Path
              d="M 13.77 10.54 L 20.69 2.5 L 19.05 2.5 L 13.04 9.48 L 8.24 2.5 L 2.7 2.5 L 9.96 13.06 L 2.7 21.5 L 4.34 21.5 L 10.69 14.12 L 15.76 21.5 L 21.3 21.5 Z M 11.52 13.16 L 10.79 12.1 L 4.93 3.73 L 7.45 3.73 L 12.18 10.49 L 12.91 11.54 L 19.05 20.32 L 16.53 20.32 Z"
              strokeWidth={1}
            ></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
