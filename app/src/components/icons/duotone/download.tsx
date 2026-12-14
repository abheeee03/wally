// Duotone · download · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneDownloadIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M3.25 15.5 v1.25 c0 2.35 1.9 4.25 4.25 4.25 h9 c2.35 0 4.25 -1.9 4.25 -4.25 V15.5"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M12 3 V14.5" fill="none"></Path>
          </G>
          <G>
            <Path d="M7.5 10.5 L11 14 c.55 .55 1.45 .55 2 0 L16.5 10.5" fill="none"></Path>
          </G>
        </G>
      </G>
    </Svg>
  )
}
