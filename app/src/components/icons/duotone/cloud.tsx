// Duotone · cloud · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneCloudIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M7 19.25 A3.75 3.75 0 0 1 4.97 12.35 A1.2 1.2 0 0 0 5.52 11.24 A6 6 0 1 1 17.5 10.76 A1.2 1.2 0 0 0 18.35 11.91 A3.75 3.75 0 0 1 17.25 19.25 Z"
              stroke="none"
            ></Path>
            <Path
              d="M7 19.25 A3.75 3.75 0 0 1 4.97 12.35 A1.2 1.2 0 0 0 5.52 11.24 A6 6 0 1 1 17.5 10.76 A1.2 1.2 0 0 0 18.35 11.91 A3.75 3.75 0 0 1 17.25 19.25 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}></G>
      </G>
    </Svg>
  )
}
