// Duotone · secure · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneSecureIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M10.9 3.2 C8.9 4.35 6.9 5 4.75 5.25 c-.6 .07 -1 .55 -1 1.15 V11.75 c0 4.4 3.05 7.85 7.6 9.55 .42 .16 .88 .16 1.3 0 4.55 -1.7 7.6 -5.15 7.6 -9.55 V6.4 c0 -.6 -.4 -1.08 -1 -1.15 C17.1 5 15.1 4.35 13.1 3.2 c-.68 -.4 -1.52 -.4 -2.2 0 Z"
              stroke="none"
            ></Path>
            <Path
              d="M10.9 3.2 C8.9 4.35 6.9 5 4.75 5.25 c-.6 .07 -1 .55 -1 1.15 V11.75 c0 4.4 3.05 7.85 7.6 9.55 .42 .16 .88 .16 1.3 0 4.55 -1.7 7.6 -5.15 7.6 -9.55 V6.4 c0 -.6 -.4 -1.08 -1 -1.15 C17.1 5 15.1 4.35 13.1 3.2 c-.68 -.4 -1.52 -.4 -2.2 0 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <Path d="M8.75 12 L10.12 13.37 Q11 14.25 11.86 13.34 L15.25 9.75" fill="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
