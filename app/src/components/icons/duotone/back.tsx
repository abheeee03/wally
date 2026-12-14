// Duotone · back · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneBackIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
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
          <Path d="M17.25 12 L7.53 12" fill="none"></Path>
          <Path d="M10.89 15.89 L8.06 13.06 Q7 12 8.06 10.94 L10.89 8.11" fill="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
