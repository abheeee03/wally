// Duotone · tag · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneTagIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M2.75 5.75 Q2.75 2.75 5.75 2.75 L9.25 2.75 Q11.25 2.75 12.66 4.16 L19.41 10.91 Q21 12.5 19.41 14.09 L14.09 19.41 Q12.5 21 10.91 19.41 L4.16 12.66 Q2.75 11.25 2.75 9.25 Z"
              stroke="none"
            ></Path>
            <Path
              d="M2.75 5.75 Q2.75 2.75 5.75 2.75 L9.25 2.75 Q11.25 2.75 12.66 4.16 L19.41 10.91 Q21 12.5 19.41 14.09 L14.09 19.41 Q12.5 21 10.91 19.41 L4.16 12.66 Q2.75 11.25 2.75 9.25 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <Path d="M6 7.75 a1.75 1.75 0 1 0 3.5 0 a1.75 1.75 0 1 0 -3.5 0 Z" fill="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
