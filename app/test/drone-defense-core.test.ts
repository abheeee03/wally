import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  bitmapFromTiles,
  chooseBotShot,
  clearPlayerDrones,
  computeBoardCommitment,
  computeMatchSummary,
  countBits,
  DRONES_PER_SIDE,
  fireShot,
  formatTileCoord,
  hasBit,
  pickRandomRemainingTile,
  placeDronesAndStart,
  randomizePlayerDrones,
  startPlacement,
  tilesFromBitmap,
  togglePlacementTile,
} from '@/features/battle/drone-defense-core'

interface GlbJson {
  nodes: { name?: string }[]
}

function readGlbJson(filePath: string): GlbJson {
  const buf = fs.readFileSync(filePath)
  expect(buf.toString('ascii', 0, 4)).toBe('glTF')
  const len = buf.readUInt32LE(12)
  return JSON.parse(buf.toString('utf8', 20, 20 + len)) as GlbJson
}

describe('wally drone defense (plan.md aligned offline core)', () => {
  it('handles 4x4 bitmasks, coordinates, and commitment seal verification', () => {
    const mask = bitmapFromTiles([0, 5, 15])
    expect(countBits(mask)).toBe(3)
    expect(tilesFromBitmap(mask)).toEqual([0, 5, 15])
    expect(formatTileCoord(0)).toBe('A1')
    expect(formatTileCoord(15)).toBe('D4')

    const hashA = computeBoardCommitment(mask, 42)
    const hashB = computeBoardCommitment(mask, 42)
    const hashC = computeBoardCommitment(bitmapFromTiles([1, 5, 15]), 42)
    expect(hashA).toBe(hashB)
    expect(hashA).not.toBe(hashC)
    expect(hashA).toHaveLength(8)
  })

  it('enforces placing 3 distinct drones and seals bot board before combat', () => {
    let m = startPlacement('tactical', 0)
    expect(placeDronesAndStart(m, { botDroneTiles: [1, 2, 3] }).status).toBe('placing')

    m = togglePlacementTile(m, 0)
    m = togglePlacementTile(m, 5)
    m = togglePlacementTile(m, 10)
    m = togglePlacementTile(m, 11) // 4th ignored
    expect(countBits(m.p1DronesBitmap)).toBe(3)
    expect(hasBit(m.p1DronesBitmap, 11)).toBe(false)

    m = clearPlayerDrones(m)
    expect(m.p1DronesBitmap).toBe(0)

    m = randomizePlayerDrones(m, () => 0.37)
    expect(countBits(m.p1DronesBitmap)).toBe(DRONES_PER_SIDE)

    const started = placeDronesAndStart(m, { botDroneTiles: [2, 7, 12], nonce: 99, now: 1000 })
    expect(started.status).toBe('playing')
    expect(started.revealedAtEnd).toBe(false)
    expect(started.botCommitmentHash).toBe(computeBoardCommitment(bitmapFromTiles([2, 7, 12]), 99))
  })

  it('runs alternating turns, rejects out-of-turn/duplicate shots, and reveals boards on finish', () => {
    let m = startPlacement('casual', 0)
    m = togglePlacementTile(m, 0)
    m = togglePlacementTile(m, 1)
    m = togglePlacementTile(m, 2)
    m = placeDronesAndStart(m, { botDroneTiles: [4, 9, 14], nonce: 7, now: 100, firstTurn: 0 })

    // Out-of-turn rejected
    expect(fireShot(m, 1, 0).seq).toBe(0)

    // Miss swaps turn
    m = fireShot(m, 0, 3, { now: 200 })
    expect(m.lastEvent?.isHit).toBe(false)
    expect(m.turn).toBe(1)

    // Bot shot (timeout auto-fire style)
    const botTile = chooseBotShot(m)
    expect(botTile).not.toBeNull()
    m = fireShot(m, 1, 15, { now: 300 })
    expect(m.turn).toBe(0)

    // Duplicate rejected
    expect(fireShot(m, 0, 3).seq).toBe(m.seq)

    // Hit all 3 enemy drones
    m = fireShot(m, 0, 4, { now: 400 })
    m = fireShot(m, 1, 14, { now: 500 })
    m = fireShot(m, 0, 9, { now: 600 })
    m = fireShot(m, 1, 13, { now: 700 })
    m = fireShot(m, 0, 14, { now: 800, isTimeout: true })

    expect(m.status).toBe('finished')
    expect(m.winner).toBe(0)
    expect(m.revealedAtEnd).toBe(true)
    expect(m.lastEvent?.isTimeout).toBe(true)

    const summary = computeMatchSummary(m)
    expect(summary.won).toBe(true)
    expect(summary.perfectWin).toBe(true)
    expect(summary.botDronesRevealed).toEqual([4, 9, 14])
    expect(summary.accuracyPct).toBe(75)
    expect(computeBoardCommitment(bitmapFromTiles(summary.botDronesRevealed), m.botSeedNonce)).toBe(
      summary.botCommitmentHash,
    )

    // Timeout auto-fire never picks an already-shot tile
    const rem = pickRandomRemainingTile(m.p1ShotsBitmap)
    expect(rem).not.toBeNull()
    expect(hasBit(m.p1ShotsBitmap, rem!)).toBe(false)
  })
})

describe('blender 3D models integrity', () => {
  const modelsDir = path.resolve(__dirname, '../assets/models')

  for (const fileName of ['sky-arena.glb', 'wally-drone.glb', 'wally-drone-enemy.glb']) {
    it(`${fileName} exists and contains expected root node`, () => {
      const gltf = readGlbJson(path.join(modelsDir, fileName))
      const nodes = new Set(gltf.nodes.map((n) => n.name).filter(Boolean))
      expect(nodes.has(fileName.startsWith('sky-') ? 'Arena_Root' : 'Drone_Root')).toBe(true)
    })
  }
})
