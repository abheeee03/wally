// Duotone · moon · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneMoonIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M19.84 14.42 A8.75 8.75 0 1 1 9.58 4.16 Q10.67 4.02 10.28 5.05 A7 7 0 0 0 18.95 13.72 Q19.98 13.33 19.84 14.42 Z"
              stroke="none"
            ></Path>
            <Path
              d="M19.84 14.42 A8.75 8.75 0 1 1 9.58 4.16 Q10.67 4.02 10.28 5.05 A7 7 0 0 0 18.95 13.72 Q19.98 13.33 19.84 14.42 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}></G>
      </G>
    </Svg>
  )
}
