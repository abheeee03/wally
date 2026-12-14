// Duotone · featured · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneFeaturedIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M11.26 3.98 Q12 2.45 12.74 3.98 L14.6 7.81 Q15 8.62 15.89 8.75 L20.11 9.33 Q21.8 9.57 20.57 10.75 L17.5 13.7 Q16.85 14.33 17.01 15.21 L17.76 19.41 Q18.05 21.08 16.55 20.28 L12.79 18.27 Q12 17.85 11.21 18.27 L7.45 20.28 Q5.95 21.08 6.24 19.41 L6.99 15.21 Q7.15 14.33 6.5 13.7 L3.43 10.75 Q2.2 9.57 3.89 9.33 L8.11 8.75 Q9 8.62 9.4 7.81 Z"
              stroke="none"
            ></Path>
            <Path
              d="M11.26 3.98 Q12 2.45 12.74 3.98 L14.6 7.81 Q15 8.62 15.89 8.75 L20.11 9.33 Q21.8 9.57 20.57 10.75 L17.5 13.7 Q16.85 14.33 17.01 15.21 L17.76 19.41 Q18.05 21.08 16.55 20.28 L12.79 18.27 Q12 17.85 11.21 18.27 L7.45 20.28 Q5.95 21.08 6.24 19.41 L6.99 15.21 Q7.15 14.33 6.5 13.7 L3.43 10.75 Q2.2 9.57 3.89 9.33 L8.11 8.75 Q9 8.62 9.4 7.81 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}></G>
      </G>
    </Svg>
  )
}
