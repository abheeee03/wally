// Duotone · lock · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneLockIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M8.25 10 H15.75 C18.54 10 20.25 11.71 20.25 14.5 V17 C20.25 19.79 18.54 21.5 15.75 21.5 H8.25 C5.46 21.5 3.75 19.79 3.75 17 V14.5 C3.75 11.71 5.46 10 8.25 10 Z"
              stroke="none"
            ></Path>
            <Path
              d="M8.25 10 H15.75 C18.54 10 20.25 11.71 20.25 14.5 V17 C20.25 19.79 18.54 21.5 15.75 21.5 H8.25 C5.46 21.5 3.75 19.79 3.75 17 V14.5 C3.75 11.71 5.46 10 8.25 10 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M7.5 10 V7.5 a4.5 4.5 0 0 1 9 0 V10" fill="none"></Path>
          </G>
          <Path d="M12 14.75 V16.75" fill="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
