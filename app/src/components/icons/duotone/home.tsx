// Duotone · home · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneHomeIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M9.95 4.1 Q12 2.5 14.05 4.1 L19.2 8.15 Q21.25 9.75 21.25 12.35 L21.25 17.25 Q21.25 21.25 17.25 21.25 L6.75 21.25 Q2.75 21.25 2.75 17.25 L2.75 12.35 Q2.75 9.75 4.8 8.15 Z"
              stroke="none"
            ></Path>
            <Path
              d="M9.95 4.1 Q12 2.5 14.05 4.1 L19.2 8.15 Q21.25 9.75 21.25 12.35 L21.25 17.25 Q21.25 21.25 17.25 21.25 L6.75 21.25 Q2.75 21.25 2.75 17.25 L2.75 12.35 Q2.75 9.75 4.8 8.15 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <Path
            d="M9.5 20.09 L9.5 17.5 L9.53 17.13 L9.61 16.76 L9.75 16.42 L9.93 16.09 L10.17 15.8 L10.44 15.55 L10.75 15.33 L11.09 15.17 L11.44 15.06 L11.81 15.01 L12.19 15.01 L12.56 15.06 L12.91 15.17 L13.25 15.33 L13.56 15.55 L13.83 15.8 L14.07 16.09 L14.25 16.42 L14.39 16.76 L14.47 17.13 L14.5 17.5 L14.5 20.09"
            fill="none"
          ></Path>
        </G>
      </G>
    </Svg>
  )
}
