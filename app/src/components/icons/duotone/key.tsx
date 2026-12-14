// Duotone · key · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneKeyIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path d="M3.25 16.25 a4.5 4.5 0 1 0 9 0 a4.5 4.5 0 1 0 -9 0 Z" stroke="none"></Path>
            <Path d="M3.25 16.25 a4.5 4.5 0 1 0 9 0 a4.5 4.5 0 1 0 -9 0 Z" fill="none"></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M10.95 13.05 L20.5 3.5" fill="none"></Path>
          </G>
          <G>
            <Path d="M17.75 6.25 L20 8.5" fill="none"></Path>
          </G>
          <G>
            <Path d="M14.75 9.25 L16.75 11.25" fill="none"></Path>
          </G>
          <Path d="M6.65 16.25 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" stroke="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
