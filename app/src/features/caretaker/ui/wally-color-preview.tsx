import Svg, { Circle, Ellipse, Path, Polygon, Rect } from 'react-native-svg'

import { getWallySkinOption, type WallySkinId } from '@/features/caretaker/wally-appearance'

export function WallyColorPreview({ skinId, size = 64 }: { skinId: WallySkinId; size?: number }) {
  const skin = getWallySkinOption(skinId)

  if (skinId === 'arc') {
    return (
      <Svg fill="none" height={size} viewBox="0 0 80 80" width={size}>
        {/* Soft ground shadow */}
        <Ellipse cx={40} cy={72} fill="#0F172A" opacity={0.28} rx={19} ry={4} />

        {/* Legs with cyan toe strips */}
        <Rect fill="#2C333F" height={11} rx={4.5} stroke="#171B22" strokeWidth={1.2} width={9.5} x={26.5} y={59} />
        <Rect fill="#2C333F" height={11} rx={4.5} stroke="#171B22" strokeWidth={1.2} width={9.5} x={44} y={59} />
        <Rect fill="#38E8FF" height={2} rx={1} width={6} x={28.2} y={67} />
        <Rect fill="#38E8FF" height={2} rx={1} width={6} x={45.8} y={67} />

        {/* Arms + brass shoulder joints + violet/cyan forearm lines */}
        <Rect
          fill="#2C333F"
          height={17}
          rx={4.5}
          stroke="#171B22"
          strokeWidth={1.2}
          transform="rotate(14 17 48)"
          width={9}
          x={13}
          y={42}
        />
        <Rect
          fill="#2C333F"
          height={17}
          rx={4.5}
          stroke="#171B22"
          strokeWidth={1.2}
          transform="rotate(-14 63 48)"
          width={9}
          x={58}
          y={42}
        />
        <Circle cx={22} cy={42} fill="#B5945B" r={3} />
        <Circle cx={58} cy={42} fill="#B5945B" r={3} />
        <Path d="M16 49L15 55" stroke="#C855FF" strokeLinecap="round" strokeWidth={1.5} />
        <Path d="M64 49L65 55" stroke="#C855FF" strokeLinecap="round" strokeWidth={1.5} />

        {/* Torso armor */}
        <Rect fill="#323946" height={23} rx={10} stroke="#171B22" strokeWidth={1.3} width={31} x={24.5} y={39.5} />

        {/* Chest collar & rib circuits */}
        <Path d="M26 42.5L35 47.5" stroke="#C855FF" strokeLinecap="round" strokeWidth={1.4} />
        <Path d="M54 42.5L45 47.5" stroke="#C855FF" strokeLinecap="round" strokeWidth={1.4} />
        <Path d="M35 53L28 58" stroke="#38E8FF" strokeLinecap="round" strokeWidth={1.4} />
        <Path d="M45 53L52 58" stroke="#38E8FF" strokeLinecap="round" strokeWidth={1.4} />

        {/* Chest Arc Reactor */}
        <Polygon fill="#C855FF" points="40,45 44.5,47.5 44.5,52.5 40,55 35.5,52.5 35.5,47.5" />
        <Polygon fill="#38E8FF" points="40,47 42.6,48.5 42.6,51.5 40,53 37.4,51.5 37.4,48.5" />

        {/* Ear cups: brass + violet + cyan */}
        <Rect fill="#B5945B" height={14} rx={4} stroke="#6E572C" strokeWidth={1} width={8} x={11} y={18} />
        <Rect fill="#B5945B" height={14} rx={4} stroke="#6E572C" strokeWidth={1} width={8} x={61} y={18} />
        <Circle cx={14.5} cy={25} fill="#C855FF" r={2.8} />
        <Circle cx={65.5} cy={25} fill="#C855FF" r={2.8} />
        <Circle cx={14.5} cy={25} fill="#38E8FF" r={1.4} />
        <Circle cx={65.5} cy={25} fill="#38E8FF" r={1.4} />

        {/* Head shell (carbon gunmetal) */}
        <Rect fill="#323946" height={30} rx={13} stroke="#171B22" strokeWidth={1.3} width={46} x={17} y={10} />

        {/* Forehead violet & cyan brow circuits */}
        <Path d="M29 11.5L25 16.5" stroke="#C855FF" strokeLinecap="round" strokeWidth={1.6} />
        <Path d="M51 11.5L55 16.5" stroke="#C855FF" strokeLinecap="round" strokeWidth={1.6} />
        <Path d="M25 16.5L21 20" stroke="#38E8FF" strokeLinecap="round" strokeWidth={1.4} />
        <Path d="M55 16.5L59 20" stroke="#38E8FF" strokeLinecap="round" strokeWidth={1.4} />

        {/* Inside Face (glossy obsidian visor) */}
        <Rect fill="#080A0E" height={18} rx={8} stroke="#475569" strokeWidth={0.8} width={34} x={23} y={16} />

        {/* Cheek violet lines */}
        <Path d="M25 35.5L29 38" stroke="#C855FF" strokeLinecap="round" strokeWidth={1.4} />
        <Path d="M55 35.5L51 38" stroke="#C855FF" strokeLinecap="round" strokeWidth={1.4} />

        {/* Glowing cyan eyes */}
        <Rect fill="#38E8FF" height={6.5} rx={2.8} width={5.2} x={30.8} y={21.5} />
        <Rect fill="#38E8FF" height={6.5} rx={2.8} width={5.2} x={44} y={21.5} />
        <Circle cx={32.6} cy={23.2} fill="#E0F2FE" r={1.1} />
        <Circle cx={45.8} cy={23.2} fill="#E0F2FE" r={1.1} />
      </Svg>
    )
  }

  if (skinId === 'greeny') {
    return (
      <Svg fill="none" height={size} viewBox="0 0 80 80" width={size}>
        {/* Soft ground shadow */}
        <Ellipse cx={40} cy={72} fill="#14532D" opacity={0.25} rx={19} ry={4} />

        {/* Legs with gold knee pads & lime toe strips */}
        <Rect fill="#58C43A" height={11} rx={4.5} stroke="#2E7D20" strokeWidth={1.2} width={9.5} x={26.5} y={59} />
        <Rect fill="#58C43A" height={11} rx={4.5} stroke="#2E7D20" strokeWidth={1.2} width={9.5} x={44} y={59} />
        <Rect fill="#EAB33A" height={3.5} rx={1.2} width={5.5} x={28.5} y={61} />
        <Rect fill="#EAB33A" height={3.5} rx={1.2} width={5.5} x={46} y={61} />
        <Rect fill="#4DFF73" height={2} rx={1} width={6} x={28.2} y={67.2} />
        <Rect fill="#4DFF73" height={2} rx={1} width={6} x={45.8} y={67.2} />

        {/* Arms + dark shoulders + gold wrist cuffs */}
        <Rect
          fill="#58C43A"
          height={17}
          rx={4.5}
          stroke="#2E7D20"
          strokeWidth={1.2}
          transform="rotate(14 17 48)"
          width={9}
          x={13}
          y={42}
        />
        <Rect
          fill="#58C43A"
          height={17}
          rx={4.5}
          stroke="#2E7D20"
          strokeWidth={1.2}
          transform="rotate(-14 63 48)"
          width={9}
          x={58}
          y={42}
        />
        <Circle cx={22} cy={42} fill="#2E343B" r={3} />
        <Circle cx={58} cy={42} fill="#2E343B" r={3} />
        <Path d="M13 54L19 56" stroke="#EAB33A" strokeLinecap="round" strokeWidth={2.2} />
        <Path d="M67 54L61 56" stroke="#EAB33A" strokeLinecap="round" strokeWidth={2.2} />

        {/* Torso + gold belly plate + circular lime core */}
        <Rect fill="#58C43A" height={23} rx={10} stroke="#2E7D20" strokeWidth={1.3} width={31} x={24.5} y={39.5} />
        <Rect fill="#EAB33A" height={9} rx={4.5} width={17} x={31.5} y={51.5} />
        <Circle cx={40} cy={46} fill="#2E343B" r={4.2} />
        <Circle cx={40} cy={46} fill="#4DFF73" r={2.6} />

        {/* Ear cups: gold + lime ring + dark center */}
        <Rect fill="#EAB33A" height={14} rx={4} stroke="#9A7014" strokeWidth={1} width={8} x={11} y={18} />
        <Rect fill="#EAB33A" height={14} rx={4} stroke="#9A7014" strokeWidth={1} width={8} x={61} y={18} />
        <Circle cx={14.5} cy={25} fill="#4DFF73" r={2.4} />
        <Circle cx={65.5} cy={25} fill="#4DFF73" r={2.4} />
        <Circle cx={14.5} cy={25} fill="#2E343B" r={1.3} />
        <Circle cx={65.5} cy={25} fill="#2E343B" r={1.3} />

        {/* Frog-like top brow bumps */}
        <Circle cx={27} cy={12.5} fill="#58C43A" r={5.2} stroke="#2E7D20" strokeWidth={1.1} />
        <Circle cx={53} cy={12.5} fill="#58C43A" r={5.2} stroke="#2E7D20" strokeWidth={1.1} />

        {/* Head shell (leaf green) */}
        <Rect fill="#58C43A" height={30} rx={13} stroke="#2E7D20" strokeWidth={1.3} width={46} x={17} y={10} />

        {/* Swept gold temple crests */}
        <Path d="M27 12C22 15 19.5 18.5 19 22" stroke="#EAB33A" strokeLinecap="round" strokeWidth={2.8} />
        <Path d="M53 12C58 15 60.5 18.5 61 22" stroke="#EAB33A" strokeLinecap="round" strokeWidth={2.8} />

        {/* Inside Face (glossy dark visor) */}
        <Rect fill="#080B09" height={18} rx={8} stroke="#2E7D20" strokeWidth={0.8} width={34} x={23} y={16} />

        {/* Glowing lime green eyes */}
        <Rect fill="#4DFF73" height={6.5} rx={2.8} width={5.2} x={30.8} y={21.5} />
        <Rect fill="#4DFF73" height={6.5} rx={2.8} width={5.2} x={44} y={21.5} />
        <Circle cx={32.6} cy={23.2} fill="#DCFCE7" r={1.1} />
        <Circle cx={45.8} cy={23.2} fill="#DCFCE7" r={1.1} />
      </Svg>
    )
  }

  const { eyesAndMouth, insideFace, outerBody, previewHighlight, previewShadow } = skin

  return (
    <Svg fill="none" height={size} viewBox="0 0 80 80" width={size}>
      {/* Soft ground shadow */}
      <Ellipse cx={40} cy={72} fill={previewShadow} opacity={0.22} rx={18} ry={4} />

      {/* Legs */}
      <Rect fill={outerBody} height={11} rx={4.5} stroke={previewShadow} strokeWidth={1.2} width={9} x={27} y={59} />
      <Rect fill={outerBody} height={11} rx={4.5} stroke={previewShadow} strokeWidth={1.2} width={9} x={44} y={59} />

      {/* Arms */}
      <Rect
        fill={outerBody}
        height={17}
        rx={4.5}
        stroke={previewShadow}
        strokeWidth={1.2}
        transform="rotate(14 17 48)"
        width={9}
        x={13}
        y={42}
      />
      <Rect
        fill={outerBody}
        height={17}
        rx={4.5}
        stroke={previewShadow}
        strokeWidth={1.2}
        transform="rotate(-14 63 48)"
        width={9}
        x={58}
        y={42}
      />

      {/* Torso */}
      <Rect fill={outerBody} height={22} rx={10} stroke={previewShadow} strokeWidth={1.3} width={30} x={25} y={40} />
      <Circle cx={40} cy={42} fill={eyesAndMouth} opacity={0.95} r={2.3} />

      {/* Ear pods */}
      <Rect fill={outerBody} height={12} rx={3.5} stroke={previewShadow} strokeWidth={1.2} width={7} x={12} y={19} />
      <Rect fill={outerBody} height={12} rx={3.5} stroke={previewShadow} strokeWidth={1.2} width={7} x={61} y={19} />
      <Circle cx={15.5} cy={25} fill={eyesAndMouth} r={1.8} />
      <Circle cx={64.5} cy={25} fill={eyesAndMouth} r={1.8} />

      {/* Head shell (Outer Body) */}
      <Rect fill={outerBody} height={30} rx={13} stroke={previewShadow} strokeWidth={1.3} width={46} x={17} y={10} />

      {/* Top highlight */}
      <Path
        d="M27 14.5C32 12.8 48 12.8 53 14.5"
        opacity={0.75}
        stroke={previewHighlight}
        strokeLinecap="round"
        strokeWidth={2.4}
      />

      {/* Inside Face (Visor) */}
      <Rect fill={insideFace} height={18} rx={8} stroke={previewShadow} strokeWidth={0.8} width={34} x={23} y={16} />

      {/* Eyes & Mouth */}
      <Rect fill={eyesAndMouth} height={6} rx={2.4} width={4.8} x={31.2} y={20.5} />
      <Rect fill={eyesAndMouth} height={6} rx={2.4} width={4.8} x={44} y={20.5} />
      <Path
        d="M36 28.5C37.5 30.2 42.5 30.2 44 28.5"
        stroke={eyesAndMouth}
        strokeLinecap="round"
        strokeWidth={1.8}
      />
    </Svg>
  )
}
