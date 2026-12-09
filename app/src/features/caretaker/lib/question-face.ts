import * as THREE from 'three'

const HEAD_CENTER_Z = 0.716
const HEAD_RX = 0.294
const HEAD_RY_FRONT = 0.28
const HEAD_RZ = 0.28

const VISOR_A = 0.218
const VISOR_B = 0.148
const VISOR_ZC = 0.688
const VISOR_P = 2.35

export const QUESTION_PIXEL_GRID = [
  '..####..',
  '.######.',
  '##....##',
  '.....##.',
  '....##..',
  '...##...',
  '...##...',
  '........',
  '...##...',
  '...##...',
] as const

function headFrontYAt(x: number, z: number): number {
  const sz = Math.max(-0.99, Math.min(0.99, (z - HEAD_CENTER_Z) / HEAD_RZ))
  const taper = 1.0 - 0.08 * Math.pow(Math.max(0, -sz), 1.4)
  const sx = x / (HEAD_RX * taper)
  const sySq = Math.max(0, 1.0 - sx * sx - sz * sz)
  return -Math.sqrt(sySq) * HEAD_RY_FRONT * taper
}

export function visorYAt(x: number, z: number): number {
  const dx = x
  const dz = z - VISOR_ZC
  const val = Math.pow(Math.abs(dx) / VISOR_A, VISOR_P) + Math.pow(Math.abs(dz) / VISOR_B, VISOR_P)
  let bx = 0
  let bz = VISOR_ZC
  if (val >= 1e-12) {
    const scale = Math.pow(val, -1.0 / VISOR_P)
    bx = dx * scale
    bz = VISOR_ZC + dz * scale
  }
  const yRim = headFrontYAt(bx, bz) + 0.004
  const rP = Math.pow(
    Math.pow(Math.abs(x / VISOR_A), VISOR_P) + Math.pow(Math.abs((z - VISOR_ZC) / VISOR_B), VISOR_P),
    2.0 / VISOR_P,
  )
  const rClamped = Math.min(1.0, rP)
  return -0.282 * (1.0 - rClamped) + yRim * rClamped
}

const TOP_COLOR = new THREE.Color('#4FE3FF')
const BOTTOM_COLOR = new THREE.Color('#9B7BFF')

/**
 * Builds a 3D pixel-matrix "?" group shaped to hug Wally's curved black visor
 * in Bot_Eyes_Pivot local coordinates.
 */
export function createPixelQuestionFaceGroup(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Bot_Question_Face'

  const rows = QUESTION_PIXEL_GRID.length
  const cols = QUESTION_PIXEL_GRID[0]!.length
  const pitch = 0.02
  const pixelSize = 0.0162
  const pixelDepth = 0.0065
  const yCenterOffset = 0.004

  const sharedGeo = new THREE.BoxGeometry(pixelSize, pixelSize, pixelDepth)
  const rowMaterials: THREE.MeshStandardMaterial[] = []

  for (let r = 0; r < rows; r++) {
    const t = rows > 1 ? r / (rows - 1) : 0
    const rowColor = TOP_COLOR.clone().lerp(BOTTOM_COLOR, t)
    const mat = new THREE.MeshStandardMaterial({
      color: rowColor,
      emissive: rowColor,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.05,
    })
    rowMaterials.push(mat)
  }

  for (let r = 0; r < rows; r++) {
    const rowPattern = QUESTION_PIXEL_GRID[r]!
    const localY = ((rows - 1) / 2 - r) * pitch + yCenterOffset

    for (let c = 0; c < cols; c++) {
      if (rowPattern[c] !== '#') continue

      const localX = (c - (cols - 1) / 2) * pitch
      const worldZ = VISOR_ZC + localY
      const localZ = -visorYAt(localX, worldZ) + 0.009 + 0.0045

      const pixelMesh = new THREE.Mesh(sharedGeo, rowMaterials[r]!)
      pixelMesh.position.set(localX, localY, localZ)
      pixelMesh.rotation.y = Math.atan2(localX, 0.29)
      pixelMesh.rotation.x = -Math.atan2(localY, 0.29) * 0.75
      group.add(pixelMesh)
    }
  }

  return group
}
