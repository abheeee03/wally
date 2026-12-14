// Duotone · up · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneUpIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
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
          <Path d="M12 17.25 L12 7.53" fill="none"></Path>
          <Path d="M8.11 10.89 L10.94 8.06 Q12 7 13.06 8.06 L15.89 10.89" fill="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
