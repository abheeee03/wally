// Duotone · favorite · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneFavoriteIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M12 20.5 c-.4 0 -.8 -.15 -1.1 -.4 C6.6 16.6 2.75 13.3 2.75 9.2 c0 -3 2.3 -5.2 5.1 -5.2 1.7 0 3.1 .8 4.15 2.15 C13.05 4.8 14.45 4 16.15 4 c2.8 0 5.1 2.2 5.1 5.2 0 4.1 -3.85 7.4 -8.15 10.9 -.3 .25 -.7 .4 -1.1 .4 Z"
              stroke="none"
            ></Path>
            <Path
              d="M12 20.5 c-.4 0 -.8 -.15 -1.1 -.4 C6.6 16.6 2.75 13.3 2.75 9.2 c0 -3 2.3 -5.2 5.1 -5.2 1.7 0 3.1 .8 4.15 2.15 C13.05 4.8 14.45 4 16.15 4 c2.8 0 5.1 2.2 5.1 5.2 0 4.1 -3.85 7.4 -8.15 10.9 -.3 .25 -.7 .4 -1.1 .4 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}></G>
      </G>
    </Svg>
  )
}
