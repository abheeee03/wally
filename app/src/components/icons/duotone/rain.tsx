// Duotone · rain · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneRainIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M7.5 16.05 A3.38 3.38 0 0 1 5.68 9.84 A1.08 1.08 0 0 0 6.17 8.84 A5.4 5.4 0 1 1 16.95 8.41 A1.08 1.08 0 0 0 17.71 9.45 A3.38 3.38 0 0 1 16.73 16.05 Z"
              stroke="none"
            ></Path>
            <Path
              d="M7.5 16.05 A3.38 3.38 0 0 1 5.68 9.84 A1.08 1.08 0 0 0 6.17 8.84 A5.4 5.4 0 1 1 16.95 8.41 A1.08 1.08 0 0 0 17.71 9.45 A3.38 3.38 0 0 1 16.73 16.05 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M8.5 18.75 L7.5 21" fill="none"></Path>
          </G>
          <G>
            <Path d="M12.5 18.75 L11.5 21" fill="none"></Path>
          </G>
          <G>
            <Path d="M16.5 18.75 L15.5 21" fill="none"></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
