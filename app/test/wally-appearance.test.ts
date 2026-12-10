import { beforeEach, describe, expect, it, vi } from 'vitest'

const mmkvStore = new Map<string, string>()

vi.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (key: string) => mmkvStore.get(key),
    set: (key: string, value: string) => {
      mmkvStore.set(key, value)
    },
  }),
}))

import {
  $arcUnlocked,
  $wallySkin,
  DEFAULT_WALLY_SKIN,
  getWallySkinOption,
  isValidWallySkinId,
  isWallySkinUnlocked,
  requiresSeekerOwnership,
  resolveEffectiveWallySkin,
  setArcUnlocked,
  setWallySkin,
  WALLY_PREMIUM_SKINS,
  WALLY_SKIN_OPTIONS,
  WALLY_STANDARD_SKINS,
} from '@/features/caretaker/wally-appearance'

describe('wally-appearance', () => {
  beforeEach(() => {
    mmkvStore.clear()
    setArcUnlocked(false)
    setWallySkin(DEFAULT_WALLY_SKIN)
  })

  it('exposes the six classic skins and the Arc and Greeny premium skins', () => {
    expect(WALLY_SKIN_OPTIONS.map((item) => item.id)).toEqual([
      'cyber-mint',
      'bumblebee-pop',
      'arctic-bot',
      'lemon-lime',
      'cobalt-minimal',
      'midnight-panda',
      'arc',
      'greeny',
    ])
    expect(WALLY_STANDARD_SKINS).toHaveLength(6)
    expect(WALLY_PREMIUM_SKINS.map((item) => item.id)).toEqual(['arc', 'greeny'])
  })

  it('matches exact outer body, inside face, and eyes & mouth hex palettes', () => {
    expect(getWallySkinOption('cyber-mint')).toMatchObject({
      outerBody: '#1E1E24',
      insideFace: '#0B0B0E',
      eyesAndMouth: '#14F195',
    })
    expect(getWallySkinOption('bumblebee-pop')).toMatchObject({
      outerBody: '#FFD43B',
      insideFace: '#121212',
      eyesAndMouth: '#FFFFFF',
    })
    expect(getWallySkinOption('arctic-bot')).toMatchObject({
      outerBody: '#F4F6F8',
      insideFace: '#0F1115',
      eyesAndMouth: '#38BDF8',
    })
    expect(getWallySkinOption('lemon-lime')).toMatchObject({
      outerBody: '#FFE066',
      insideFace: '#FFFFFF',
      eyesAndMouth: '#10B981',
    })
    expect(getWallySkinOption('cobalt-minimal')).toMatchObject({
      outerBody: '#2563EB',
      insideFace: '#F8FAFC',
      eyesAndMouth: '#111827',
    })
    expect(getWallySkinOption('midnight-panda')).toMatchObject({
      outerBody: '#1E293B',
      insideFace: '#FFFFFF',
      eyesAndMouth: '#0F172A',
    })
    expect(getWallySkinOption('arc')).toMatchObject({
      isPremium: true,
      modelVariant: 'arc',
      seekerExclusive: true,
    })
    expect(getWallySkinOption('greeny')).toMatchObject({
      isPremium: true,
      modelVariant: 'greeny',
    })
  })

  it('validates skin ids and enforces Seeker-exclusive locking on Arc', () => {
    expect(isValidWallySkinId('arc')).toBe(true)
    expect(isValidWallySkinId('greeny')).toBe(true)
    expect(isValidWallySkinId('unknown-skin')).toBe(false)
    expect(isValidWallySkinId(undefined)).toBe(false)

    // Locked by default for non-Seeker users
    expect(requiresSeekerOwnership('arc')).toBe(true)
    expect(requiresSeekerOwnership('greeny')).toBe(false)
    expect(isWallySkinUnlocked('arc')).toBe(false)
    expect(isWallySkinUnlocked('greeny')).toBe(true)
    expect(resolveEffectiveWallySkin('arc')).toBe(DEFAULT_WALLY_SKIN)

    // Refuses to select Arc while locked
    expect(setWallySkin('arc')).toBe(false)
    expect($wallySkin.get()).toBe(DEFAULT_WALLY_SKIN)

    // Greeny and standard skins remain selectable
    expect(setWallySkin('greeny')).toBe(true)
    expect($wallySkin.get()).toBe('greeny')
    expect(mmkvStore.get('wally:appearance:skin')).toBe('greeny')

    // Unlocking allows selecting Arc; re-locking resets Arc back to default
    setArcUnlocked(true)
    expect($arcUnlocked.get()).toBe(true)
    expect(setWallySkin('arc')).toBe(true)
    expect($wallySkin.get()).toBe('arc')
    expect(resolveEffectiveWallySkin('arc')).toBe('arc')

    setArcUnlocked(false)
    expect($wallySkin.get()).toBe(DEFAULT_WALLY_SKIN)
    expect(mmkvStore.get('wally:appearance:skin')).toBe(DEFAULT_WALLY_SKIN)
  })
})
