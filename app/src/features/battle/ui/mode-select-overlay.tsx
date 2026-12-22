import { Ionicons } from '@expo/vector-icons'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Defs, Polygon, RadialGradient, Stop } from 'react-native-svg'

import wallyHeroCutout from '@/assets/images/wally-hero-cutout.png'

export type GameMode = 'practice' | 'online'

export interface ModeSelectOverlayProps {
  onClose?: () => void
  onSelectMode: (mode: GameMode) => void
  wins?: number
  xp?: number
}

const RAY_COUNT = 12

function SunburstHeaderBg() {
  const cx = 180
  const cy = 105
  const outerR = 260
  const rays = Array.from({ length: RAY_COUNT }, (_, i) => {
    const a0 = ((i * 2) / (RAY_COUNT * 2)) * Math.PI * 2
    const a1 = ((i * 2 + 1) / (RAY_COUNT * 2)) * Math.PI * 2
    const x1 = cx + Math.cos(a0) * outerR
    const y1 = cy + Math.sin(a0) * outerR
    const x2 = cx + Math.cos(a1) * outerR
    const y2 = cy + Math.sin(a1) * outerR
    return `${cx},${cy} ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`
  })

  return (
    <Svg height="100%" preserveAspectRatio="xMidYMid slice" style={styles.sunburstSvg} viewBox="0 0 360 190" width="100%">
      <Defs>
        <RadialGradient cx="50%" cy="56%" id="sunGrad" r="65%">
          <Stop offset="0%" stopColor="#FFF7D6" />
          <Stop offset="48%" stopColor="#FBBF24" />
          <Stop offset="100%" stopColor="#EA8C28" />
        </RadialGradient>
      </Defs>
      <Circle cx={cx} cy={cy} fill="url(#sunGrad)" r={outerR} />
      {rays.map((pts, idx) => (
        <Polygon key={idx} fill="#FFFBEB" opacity={0.18} points={pts} />
      ))}
    </Svg>
  )
}

export function ModeSelectOverlay({ onClose, onSelectMode }: ModeSelectOverlayProps) {
  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        {/* Top Golden Sunburst Artwork Container */}
        <View style={styles.headerBox}>
          <View style={styles.sunburstClip}>
            <SunburstHeaderBg />
          </View>

          {/* Static 3D Wally Cutout breaking cleanly above top edge of card */}
          <Image pointerEvents="none" resizeMode="contain" source={wallyHeroCutout} style={styles.wallyCutout} />

          {/* Top-right bold white X close button */}
          <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
            <Ionicons color="#FFFFFF" name="close" size={30} style={styles.closeIcon} />
          </Pressable>
        </View>

        {/* Diagonal Orange-Red Title Ribbon */}
        <View style={styles.ribbonWrap}>
          <View style={styles.ribbonGoldUnder} />
          <View style={styles.ribbonMain}>
            <Text style={styles.ribbonTitle}>DRONE DEFENSE</Text>
          </View>
        </View>

        {/* Warm Cream Lower Body */}
        <View style={styles.body}>
          <Text style={styles.bodyCopy}>
            <Text style={styles.bodyHighlight}>Choose your battle mode </Text>
            and deploy 3 drones in Practice or Online PvP.
          </Text>

          {/* Two Side-by-Side Beveled Arcade Buttons */}
          <View style={styles.btnRow}>
            <Pressable
              onPress={() => onSelectMode('practice')}
              style={({ pressed }) => [
                styles.arcadeBtn,
                styles.casualBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <View pointerEvents="none" style={[styles.btnTopGloss, { backgroundColor: 'rgba(255,255,255,0.28)' }]} />
              <Text style={styles.btnTitle}>PRACTICE</Text>
              <View style={styles.btnSubRow}>
                <Ionicons color="#FFFFFF" name="hardware-chip-outline" size={14} />
                <Text style={styles.btnSub}>vs Wally AI</Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => onSelectMode('online')}
              style={({ pressed }) => [
                styles.arcadeBtn,
                styles.tacticalBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <View pointerEvents="none" style={[styles.btnTopGloss, { backgroundColor: 'rgba(255,255,255,0.34)' }]} />
              <Text style={styles.btnTitle}>ONLINE</Text>
              <View style={styles.btnSubRow}>
                <Ionicons color="#FFFFFF" name="globe-outline" size={14} />
                <Text style={styles.btnSub}>Multiplayer</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(10, 15, 26, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 368,
    borderRadius: 12,
    backgroundColor: '#FAF5EC',
    overflow: 'visible',
    marginTop: 46,
    shadowColor: '#000000',
    shadowOpacity: 0.55,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  },
  headerBox: {
    height: 176,
    position: 'relative',
    overflow: 'visible',
  },
  sunburstClip: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    overflow: 'hidden',
  },
  sunburstSvg: {
    width: '100%',
    height: '100%',
  },
  wallyCutout: {
    position: 'absolute',
    alignSelf: 'center',
    top: -76,
    width: 274,
    height: 274,
  },
  closeBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: {
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  ribbonWrap: {
    marginTop: -12,
    marginHorizontal: -4,
    position: 'relative',
    zIndex: 4,
    transform: [{ skewY: '-2.5deg' }],
  },
  ribbonGoldUnder: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -4,
    height: 12,
    backgroundColor: '#FDE047',
  },
  ribbonMain: {
    backgroundColor: '#E35B26',
    paddingVertical: 9,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 2,
    borderTopColor: '#FB923C',
  },
  ribbonTitle: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 25,
    letterSpacing: 0.6,
    textShadowColor: '#2B1105',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 2,
  },
  body: {
    backgroundColor: '#FAF5EC',
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 20,
    gap: 20,
  },
  bodyCopy: {
    color: '#1F2937',
    fontFamily: 'Manrope_700Bold',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  bodyHighlight: {
    color: '#DC2626',
    fontFamily: 'Manrope_800ExtraBold',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 12,
  },
  arcadeBtn: {
    flex: 1,
    height: 60,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#1E293B',
    borderBottomWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    paddingHorizontal: 8,
  },
  casualBtn: {
    backgroundColor: '#36C96E',
    borderBottomColor: '#15803D',
  },
  tacticalBtn: {
    backgroundColor: '#F5C438',
    borderBottomColor: '#B45309',
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 3,
  },
  btnTopGloss: {
    position: 'absolute',
    top: 2,
    left: 3,
    right: 3,
    height: 20,
    borderRadius: 5,
  },
  btnTitle: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 16,
    letterSpacing: 0.6,
    textShadowColor: 'rgba(15, 23, 42, 0.85)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 2,
  },
  btnSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  btnSub: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_700Bold',
    fontSize: 11,
    textShadowColor: 'rgba(15, 23, 42, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
})
