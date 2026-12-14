// Duotone · wallet · beUI Icons
import Svg, { G, Path } from 'react-native-svg'

export interface DuotoneIconProps {
  color?: string
  size?: number
}

export function DuotoneWalletIcon({ color = 'currentColor', size = 24 }: DuotoneIconProps) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <G strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <G fill={color} stroke={color} opacity={0.4}>
          <G>
            <Path
              d="M7.25 6 H16.75 C19.54 6 21.25 7.71 21.25 10.5 V16.5 C21.25 19.29 19.54 21 16.75 21 H7.25 C4.46 21 2.75 19.29 2.75 16.5 V10.5 C2.75 7.71 4.46 6 7.25 6 Z"
              stroke="none"
            ></Path>
            <Path
              d="M7.25 6 H16.75 C19.54 6 21.25 7.71 21.25 10.5 V16.5 C21.25 19.29 19.54 21 16.75 21 H7.25 C4.46 21 2.75 19.29 2.75 16.5 V10.5 C2.75 7.71 4.46 6 7.25 6 Z"
              fill="none"
            ></Path>
          </G>
        </G>
        <G fill={color} stroke={color}>
          <G>
            <Path d="M5.5 6 l9 -2.6 c1.35 -.4 2.75 .6 2.75 2 V6" fill="none"></Path>
          </G>
          <Path
            d="M20.1 10.75 L17.75 10.75 L17.41 10.78 L17.09 10.85 L16.77 10.97 L16.48 11.14 L16.22 11.35 L15.99 11.6 L15.8 11.88 L15.66 12.18 L15.56 12.5 L15.51 12.83 L15.51 13.17 L15.56 13.5 L15.66 13.82 L15.8 14.13 L15.99 14.4 L16.22 14.65 L16.48 14.86 L16.77 15.03 L17.09 15.15 L17.41 15.22 L17.75 15.25 L20.1 15.25"
            fill="none"
          ></Path>
          <Path d="M16.65 13 a1.1 1.1 0 1 0 2.2 0 a1.1 1.1 0 1 0 -2.2 0 Z" stroke="none"></Path>
        </G>
      </G>
    </Svg>
  )
}
