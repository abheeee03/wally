// Duotone · remove · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneRemoveIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path d="M6 6 L18 18" fill="none"></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M18 6 L6 18" fill="none"></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
