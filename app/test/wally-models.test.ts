import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  formatAnimationLabel,
  isPixelClip,
  WALLY_ANIMATION_NAMES,
  WALLY_LEGACY_ANIMATION_NAMES,
  WALLY_PIXEL_ANIMATION_NAMES,
} from '@/features/caretaker/wally-animation'

interface GlbJson {
  animations: { name: string }[]
  materials: { name: string }[]
  nodes: { name?: string }[]
}

function readGlbJson(filePath: string): GlbJson {
  const buf = fs.readFileSync(filePath)
  const magic = buf.toString('ascii', 0, 4)
  expect(magic).toBe('glTF')
  const jsonLength = buf.readUInt32LE(12)
  const jsonText = buf.toString('utf8', 20, 20 + jsonLength)
  return JSON.parse(jsonText) as GlbJson
}

describe('wally 3D GLB models & pixel-LED animations', () => {
  const modelsDir = path.resolve(__dirname, '../assets/models')
  const modelFiles = ['wally.glb', 'wally-arc.glb', 'wally-greeny.glb']

  it('classifies pixel-LED vs legacy animation clips correctly', () => {
    for (const name of WALLY_PIXEL_ANIMATION_NAMES) {
      expect(isPixelClip(name)).toBe(true)
    }
    for (const name of WALLY_LEGACY_ANIMATION_NAMES) {
      expect(isPixelClip(name)).toBe(false)
    }
    expect(formatAnimationLabel('Wally_Hello')).toBe('Hello')
    expect(formatAnimationLabel('Wally_Tilt_Right')).toBe('Tilt Right')
    expect(formatAnimationLabel('Wally_Tilt_Left')).toBe('Tilt Left')
    expect(formatAnimationLabel('Wally_Shake_Mad')).toBe('Shake Mad')
    expect(formatAnimationLabel('Mixamo_Twist_Dance')).toBe('Twist Dance')
    expect(isPixelClip('Wally_Tilt_Right')).toBe(true)
    expect(isPixelClip('Wally_Tilt_Left')).toBe(true)
    expect(isPixelClip('Wally_Shake_Mad')).toBe(true)
  })

  for (const fileName of modelFiles) {
    it(`${fileName} contains all 25 animations (without Mixamo_Excited), Px_Face_Root, 20 Px_* meshes, and Bot_Charger_Root`, () => {
      const gltf = readGlbJson(path.join(modelsDir, fileName))
      const animNames = gltf.animations.map((a) => a.name)
      const nodeNames = new Set(gltf.nodes.map((n) => n.name).filter(Boolean))
      const matNames = new Set(gltf.materials.map((m) => m.name))

      expect(animNames).not.toContain('Mixamo_Excited')
      expect(animNames).toHaveLength(WALLY_ANIMATION_NAMES.length)
      for (const expected of WALLY_ANIMATION_NAMES) {
        expect(animNames).toContain(expected)
      }

      expect(nodeNames.has('Bot_Eyes_Pivot')).toBe(true)
      expect(nodeNames.has('Bot_Charger_Root')).toBe(true)
      expect(nodeNames.has('Px_Face_Root')).toBe(true)

      const pxMeshes = [...nodeNames].filter((n) => n!.startsWith('Px_') && n !== 'Px_Face_Root')
      expect(pxMeshes).toHaveLength(20)

      expect(matNames.has('Mat_Px_LED_Cyan')).toBe(true)
      expect(matNames.has('Mat_Px_LED_Angry')).toBe(true)
      expect(matNames.has('Mat_Px_LED_Water')).toBe(true)
    })
  }
})
