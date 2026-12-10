import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

export type WallyModelVariant = 'default' | 'arc' | 'greeny'

export type WallySkinId =
  | 'cyber-mint'
  | 'bumblebee-pop'
  | 'arctic-bot'
  | 'lemon-lime'
  | 'cobalt-minimal'
  | 'midnight-panda'
  | 'arc'
  | 'greeny'

export interface WallySkinOption {
  eyesAndMouth: string
  eyesAndMouthNumber: number
  eyesGlow: boolean
  id: WallySkinId
  insideFace: string
  insideFaceNumber: number
  isPremium?: boolean
  label: string
  modelVariant: WallyModelVariant
  outerBody: string
  outerBodyNumber: number
  previewHighlight: string
  previewShadow: string
  seekerExclusive?: boolean
  trimGlowNumber: number
}

export const WALLY_SKIN_OPTIONS: readonly WallySkinOption[] = [
  {
    id: 'cyber-mint',
    label: 'Cyber Mint',
    modelVariant: 'default',
    outerBody: '#1E1E24',
    outerBodyNumber: 0x1e1e24,
    insideFace: '#0B0B0E',
    insideFaceNumber: 0x0b0b0e,
    eyesAndMouth: '#14F195',
    eyesAndMouthNumber: 0x14f195,
    eyesGlow: true,
    previewHighlight: '#4A4A56',
    previewShadow: '#0D0D11',
    trimGlowNumber: 0x14f195,
  },
  {
    id: 'bumblebee-pop',
    label: 'Bumblebee Pop',
    modelVariant: 'default',
    outerBody: '#FFD43B',
    outerBodyNumber: 0xffd43b,
    insideFace: '#121212',
    insideFaceNumber: 0x121212,
    eyesAndMouth: '#FFFFFF',
    eyesAndMouthNumber: 0xffffff,
    eyesGlow: true,
    previewHighlight: '#FFF3BF',
    previewShadow: '#D99B00',
    trimGlowNumber: 0xffffff,
  },
  {
    id: 'arctic-bot',
    label: 'Arctic Bot',
    modelVariant: 'default',
    outerBody: '#F4F6F8',
    outerBodyNumber: 0xf4f6f8,
    insideFace: '#0F1115',
    insideFaceNumber: 0x0f1115,
    eyesAndMouth: '#38BDF8',
    eyesAndMouthNumber: 0x38bdf8,
    eyesGlow: true,
    previewHighlight: '#FFFFFF',
    previewShadow: '#CBD5E1',
    trimGlowNumber: 0x38bdf8,
  },
  {
    id: 'lemon-lime',
    label: 'Lemon Lime',
    modelVariant: 'default',
    outerBody: '#FFE066',
    outerBodyNumber: 0xffe066,
    insideFace: '#FFFFFF',
    insideFaceNumber: 0xffffff,
    eyesAndMouth: '#10B981',
    eyesAndMouthNumber: 0x10b981,
    eyesGlow: true,
    previewHighlight: '#FFF9DB',
    previewShadow: '#D4A71C',
    trimGlowNumber: 0x10b981,
  },
  {
    id: 'cobalt-minimal',
    label: 'Cobalt Minimal',
    modelVariant: 'default',
    outerBody: '#2563EB',
    outerBodyNumber: 0x2563eb,
    insideFace: '#F8FAFC',
    insideFaceNumber: 0xf8fafc,
    eyesAndMouth: '#111827',
    eyesAndMouthNumber: 0x111827,
    eyesGlow: false,
    previewHighlight: '#60A5FA',
    previewShadow: '#1D4ED8',
    trimGlowNumber: 0x60a5fa,
  },
  {
    id: 'midnight-panda',
    label: 'Midnight Panda',
    modelVariant: 'default',
    outerBody: '#1E293B',
    outerBodyNumber: 0x1e293b,
    insideFace: '#FFFFFF',
    insideFaceNumber: 0xffffff,
    eyesAndMouth: '#0F172A',
    eyesAndMouthNumber: 0x0f172a,
    eyesGlow: false,
    previewHighlight: '#475569',
    previewShadow: '#0F172A',
    trimGlowNumber: 0x94a3b8,
  },
  {
    id: 'arc',
    label: 'Arc',
    isPremium: true,
    seekerExclusive: true,
    modelVariant: 'arc',
    outerBody: '#323946',
    outerBodyNumber: 0x323946,
    insideFace: '#080A0E',
    insideFaceNumber: 0x080a0e,
    eyesAndMouth: '#38E8FF',
    eyesAndMouthNumber: 0x38e8ff,
    eyesGlow: true,
    previewHighlight: '#C855FF',
    previewShadow: '#B5945B',
    trimGlowNumber: 0x38e8ff,
  },
  {
    id: 'greeny',
    label: 'Greeny',
    isPremium: true,
    modelVariant: 'greeny',
    outerBody: '#58C43A',
    outerBodyNumber: 0x58c43a,
    insideFace: '#080B09',
    insideFaceNumber: 0x080b09,
    eyesAndMouth: '#4DFF73',
    eyesAndMouthNumber: 0x4dff73,
    eyesGlow: true,
    previewHighlight: '#EAB33A',
    previewShadow: '#2E7D20',
    trimGlowNumber: 0x4dff73,
  },
] as const

export const WALLY_STANDARD_SKINS = WALLY_SKIN_OPTIONS.filter((option) => !option.isPremium)
export const WALLY_PREMIUM_SKINS = WALLY_SKIN_OPTIONS.filter((option) => option.isPremium)

export const DEFAULT_WALLY_SKIN: WallySkinId = 'arctic-bot'

const SKIN_STORAGE_KEY = 'wally:appearance:skin'
const storage = createMMKV({ id: 'wally' })

export function isValidWallySkinId(value: string | undefined): value is WallySkinId {
  return WALLY_SKIN_OPTIONS.some((option) => option.id === value)
}

export function getWallySkinOption(skinId: WallySkinId): WallySkinOption {
  return WALLY_SKIN_OPTIONS.find((option) => option.id === skinId) ?? WALLY_SKIN_OPTIONS[2]!
}

function readInitialWallySkin(): WallySkinId {
  try {
    const saved = storage.getString(SKIN_STORAGE_KEY)
    return isValidWallySkinId(saved) ? saved : DEFAULT_WALLY_SKIN
  } catch {
    return DEFAULT_WALLY_SKIN
  }
}

export const $arcUnlocked = atom<boolean>(false)

export function requiresSeekerOwnership(skinId: WallySkinId): boolean {
  return Boolean(getWallySkinOption(skinId).seekerExclusive)
}

export function isWallySkinUnlocked(skinId: WallySkinId, arcUnlocked = $arcUnlocked.get()): boolean {
  if (requiresSeekerOwnership(skinId)) {
    return arcUnlocked
  }
  return true
}

export function resolveEffectiveWallySkin(skinId: WallySkinId, arcUnlocked = $arcUnlocked.get()): WallySkinId {
  return isWallySkinUnlocked(skinId, arcUnlocked) ? skinId : DEFAULT_WALLY_SKIN
}

export const $wallySkin = atom<WallySkinId>(readInitialWallySkin())

export function setArcUnlocked(unlocked: boolean): void {
  $arcUnlocked.set(unlocked)
  if (!unlocked && requiresSeekerOwnership($wallySkin.get())) {
    $wallySkin.set(DEFAULT_WALLY_SKIN)
    try {
      storage.set(SKIN_STORAGE_KEY, DEFAULT_WALLY_SKIN)
    } catch {
      // Ignore storage write errors
    }
  }
}

export function setWallySkin(skinId: WallySkinId): boolean {
  if (!isWallySkinUnlocked(skinId)) {
    return false
  }
  $wallySkin.set(skinId)
  try {
    storage.set(SKIN_STORAGE_KEY, skinId)
  } catch {
    // Ignore storage write errors
  }
  return true
}
