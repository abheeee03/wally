// Duotone · messages · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneMessagesIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M12 3 c5.1 0 9.25 3.7 9.25 8.25 S17.1 19.5 12 19.5 c-1.1 0 -2.2 -.2 -3.2 -.5 L4.6 20.9 c-.6 .2 -1.1 -.35 -.9 -.9 l1.1 -3.1 C3.6 15.4 2.75 13.4 2.75 11.25 2.75 6.7 6.9 3 12 3 Z"
              stroke="none"
            ></Path>
            <Path
              d="M12 3 c5.1 0 9.25 3.7 9.25 8.25 S17.1 19.5 12 19.5 c-1.1 0 -2.2 -.2 -3.2 -.5 L4.6 20.9 c-.6 .2 -1.1 -.35 -.9 -.9 l1.1 -3.1 C3.6 15.4 2.75 13.4 2.75 11.25 2.75 6.7 6.9 3 12 3 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <Path d="M6.9 11.25 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" stroke="none"></Path>
          <Path d="M10.9 11.25 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" stroke="none"></Path>
          <Path d="M14.9 11.25 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" stroke="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
