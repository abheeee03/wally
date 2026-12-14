// Duotone · location · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneLocationIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M12 21.5 c-.5 0 -1 -.2 -1.4 -.6 C7.4 17.9 4.25 14.4 4.25 10.25 4.25 5.9 7.7 2.5 12 2.5 s7.75 3.4 7.75 7.75 c0 4.15 -3.15 7.65 -6.35 10.65 -.4 .4 -.9 .6 -1.4 .6 Z"
              stroke="none"
            ></Path>
            <Path
              d="M12 21.5 c-.5 0 -1 -.2 -1.4 -.6 C7.4 17.9 4.25 14.4 4.25 10.25 4.25 5.9 7.7 2.5 12 2.5 s7.75 3.4 7.75 7.75 c0 4.15 -3.15 7.65 -6.35 10.65 -.4 .4 -.9 .6 -1.4 .6 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <Path d="M9 10.25 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 Z" fill="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
