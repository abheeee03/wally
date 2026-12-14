// Duotone · alerts · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneAlertsIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M6.75 10.5 a5.25 5.25 0 0 1 10.5 0 v2.6 c0 1.4 .6 2.7 1.6 3.6 l.15 .15 c.7 .65 .25 1.85 -.7 1.85 H5.7 c-.95 0 -1.4 -1.2 -.7 -1.85 l.15 -.15 c1 -.9 1.6 -2.2 1.6 -3.6 Z"
              stroke="none"
            ></Path>
            <Path
              d="M6.75 10.5 a5.25 5.25 0 0 1 10.5 0 v2.6 c0 1.4 .6 2.7 1.6 3.6 l.15 .15 c.7 .65 .25 1.85 -.7 1.85 H5.7 c-.95 0 -1.4 -1.2 -.7 -1.85 l.15 -.15 c1 -.9 1.6 -2.2 1.6 -3.6 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M10 21 c.55 .45 1.25 .7 2 .7 s1.45 -.25 2 -.7" fill="none"></Path>
          </G>
          <G>
            <Path d="M12 2.5 V5.25" fill="none"></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
