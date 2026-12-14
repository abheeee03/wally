// Duotone · camera · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneCameraIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M2.75 9.5 c0 -1.9 1.6 -3.5 3.5 -3.5 h1.1 c.6 0 1.1 -.3 1.4 -.8 l.6 -1 c.4 -.6 1 -.95 1.7 -.95 h1.9 c.7 0 1.3 .35 1.7 .95 l.6 1 c.3 .5 .8 .8 1.4 .8 h1.1 c1.9 0 3.5 1.6 3.5 3.5 v8 c0 1.9 -1.6 3.5 -3.5 3.5 H6.25 c-1.9 0 -3.5 -1.6 -3.5 -3.5 Z"
              stroke="none"
            ></Path>
            <Path
              d="M2.75 9.5 c0 -1.9 1.6 -3.5 3.5 -3.5 h1.1 c.6 0 1.1 -.3 1.4 -.8 l.6 -1 c.4 -.6 1 -.95 1.7 -.95 h1.9 c.7 0 1.3 .35 1.7 .95 l.6 1 c.3 .5 .8 .8 1.4 .8 h1.1 c1.9 0 3.5 1.6 3.5 3.5 v8 c0 1.9 -1.6 3.5 -3.5 3.5 H6.25 c-1.9 0 -3.5 -1.6 -3.5 -3.5 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <Path d="M8.25 13.25 a3.75 3.75 0 1 0 7.5 0 a3.75 3.75 0 1 0 -7.5 0 Z" fill="none"></Path>
          <Path d="M16.65 9.75 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" stroke="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
