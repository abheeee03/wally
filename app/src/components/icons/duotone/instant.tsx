// Duotone · instant · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneInstantIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M13.56 3.99 Q13.75 2.5 12.78 3.65 L5.06 12.79 Q4.25 13.75 5.5 13.75 L10.5 13.75 Q11.25 13.75 11.15 14.49 L10.44 20.01 Q10.25 21.5 11.22 20.35 L18.94 11.21 Q19.75 10.25 18.5 10.25 L13.5 10.25 Q12.75 10.25 12.85 9.51 Z"
              stroke="none"
            ></Path>
            <Path
              d="M13.56 3.99 Q13.75 2.5 12.78 3.65 L5.06 12.79 Q4.25 13.75 5.5 13.75 L10.5 13.75 Q11.25 13.75 11.15 14.49 L10.44 20.01 Q10.25 21.5 11.22 20.35 L18.94 11.21 Q19.75 10.25 18.5 10.25 L13.5 10.25 Q12.75 10.25 12.85 9.51 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}></G>
      </G>
    </Svg>
  )
}
