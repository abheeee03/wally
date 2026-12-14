// Duotone · play · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotonePlayIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M7.25 6.65 Q7.25 4.25 9.31 5.48 L18.19 10.77 Q20.25 12 18.19 13.23 L9.31 18.52 Q7.25 19.75 7.25 17.35 Z"
              stroke="none"
            ></Path>
            <Path
              d="M7.25 6.65 Q7.25 4.25 9.31 5.48 L18.19 10.77 Q20.25 12 18.19 13.23 L9.31 18.52 Q7.25 19.75 7.25 17.35 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}></G>
      </G>
    </Svg>
  )
}
