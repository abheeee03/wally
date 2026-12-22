import { StyleSheet, View } from 'react-native'

export type ArcadeBarTone = 'green' | 'amber' | 'red'

const TONE_PALETTE: Record<ArcadeBarTone, { top: string; mid: string; bot: string }> = {
  green: {
    top: '#4DFFAE',
    mid: '#00D975',
    bot: '#009E56',
  },
  amber: {
    top: '#FFE066',
    mid: '#F59E0B',
    bot: '#B45309',
  },
  red: {
    top: '#FF8599',
    mid: '#FF3B5C',
    bot: '#B91C1C',
  },
}

export interface ArcadeProgressBarProps {
  /** Normalized progress in [0, 1] */
  progress: number
  height?: number
  tone?: ArcadeBarTone
  dimmed?: boolean
}

/**
 * Glossy slanted arcade progress bar matching the dark-beveled green energy meter
 * with a glowing yellow-white leading edge marker and recessed track highlight.
 */
export function ArcadeProgressBar({
  progress,
  height = 20,
  tone = 'green',
  dimmed = false,
}: ArcadeProgressBarProps) {
  const clamped = Math.max(0, Math.min(1, progress))
  const palette = TONE_PALETTE[tone]
  const outerBorder = Math.max(2.5, Math.round(height * 0.14))
  const innerRadius = Math.max(3, Math.round(height * 0.2))
  const outerRadius = innerRadius + outerBorder

  return (
    <View
      style={[
        styles.wrapper,
        {
          height,
          opacity: dimmed ? 0.55 : 1,
        },
      ]}
    >
      {/* Slanted dark navy beveled casing */}
      <View
        style={[
          styles.outerShell,
          {
            borderRadius: outerRadius,
            borderWidth: outerBorder,
            padding: 1.5,
          },
        ]}
      >
        {/* Recessed steel-slate empty track */}
        <View
          style={[
            styles.innerTrack,
            {
              borderRadius: innerRadius,
            },
          ]}
        >
          {/* Metallic upper shadow lip inside empty track */}
          <View style={styles.trackTopLip} />

          {/* Tiny glossy oval specular dot at top-right of empty track */}
          <View
            style={[
              styles.trackSpecularDot,
              {
                width: Math.max(6, height * 0.3),
                height: Math.max(3, height * 0.16),
                top: Math.max(2, height * 0.12),
                right: Math.max(5, height * 0.3),
              },
            ]}
          />

          {/* Multi-band glossy fill */}
          {clamped > 0 ? (
            <View
              style={[
                styles.fillContainer,
                {
                  width: `${clamped * 100}%`,
                  borderTopLeftRadius: innerRadius,
                  borderBottomLeftRadius: innerRadius,
                  backgroundColor: palette.mid,
                },
              ]}
            >
              {/* Top bright glossy band */}
              <View style={[styles.fillTopBand, { backgroundColor: palette.top }]} />
              {/* Lower depth shadow band */}
              <View style={[styles.fillBottomBand, { backgroundColor: palette.bot }]} />
            </View>
          ) : null}
        </View>
      </View>

      {/* Glowing yellow-white slanted leading-edge laser cap (protrudes above & below frame) */}
      {clamped > 0.01 ? (
        <View
          pointerEvents="none"
          style={[
            styles.capAnchor,
            {
              left: `${clamped * 100}%`,
              height: height + 10,
              top: -5,
            },
          ]}
        >
          {/* Wide soft yellow halo */}
          <View
            style={[
              styles.capOuterGlow,
              {
                height: height + 10,
              },
            ]}
          />
          {/* Crisp golden inner halo */}
          <View
            style={[
              styles.capInnerGlow,
              {
                height: height + 8,
              },
            ]}
          />
          {/* Bright pure-white core bar */}
          <View
            style={[
              styles.capCore,
              {
                height: height + 5,
              },
            ]}
          />
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    position: 'relative',
    justifyContent: 'center',
  },
  outerShell: {
    width: '100%',
    height: '100%',
    backgroundColor: '#061B2E',
    borderColor: '#0A253D',
    borderBottomColor: '#1E4360',
    borderRightColor: '#15344E',
    transform: [{ skewX: '-12deg' }],
    shadowColor: '#020C17',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  innerTrack: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#1D3849',
    borderWidth: 1,
    borderColor: '#0D2233',
    position: 'relative',
  },
  trackTopLip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '28%',
    backgroundColor: 'rgba(130, 175, 200, 0.22)',
  },
  trackSpecularDot: {
    position: 'absolute',
    borderRadius: 99,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
  },
  fillContainer: {
    height: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  fillTopBand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '33%',
  },
  fillBottomBand: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '24%',
  },
  capAnchor: {
    position: 'absolute',
    width: 0,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ skewX: '-12deg' }],
  },
  capOuterGlow: {
    position: 'absolute',
    width: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255, 234, 0, 0.28)',
  },
  capInnerGlow: {
    position: 'absolute',
    width: 11,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 238, 56, 0.78)',
    shadowColor: '#FFEE00',
    shadowOpacity: 0.95,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  capCore: {
    position: 'absolute',
    width: 5.5,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
})
