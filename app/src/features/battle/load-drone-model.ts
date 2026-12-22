import { Asset } from 'expo-asset'
import * as THREE from 'three'

import WALLY_DRONE_ENEMY_ASSET from '@/assets/models/wally-drone-enemy.glb'
import WALLY_DRONE_ASSET from '@/assets/models/wally-drone.glb'
import { createRnGltfLoader, readAssetArrayBuffer } from '@/features/caretaker/lib/load-glb-model'
import type { WallySkinOption } from '@/features/caretaker/wally-appearance'

export type DroneTeam = 'player' | 'enemy'

export interface DronePalette {
  shellHex: number
  trimHex: number
  glowHex: number
  beaconHex: number
  bladeTipHex: number
}

export const PLAYER_DEFAULT_PALETTE: DronePalette = {
  shellHex: 0xf4f6f8,
  trimHex: 0x98aec4,
  glowHex: 0x38bdf8,
  beaconHex: 0x60e8ff,
  bladeTipHex: 0x38bdf8,
}

export const ENEMY_DRONE_PALETTE: DronePalette = {
  shellHex: 0x262e3d,
  trimHex: 0x6b778d,
  glowHex: 0xff4d6a,
  beaconHex: 0xff6b81,
  bladeTipHex: 0xff4d6a,
}

export function skinToDronePalette(skin: WallySkinOption): DronePalette {
  const glow = skin.eyesGlow ? skin.eyesAndMouthNumber : skin.trimGlowNumber
  return {
    shellHex: skin.outerBodyNumber,
    trimHex: skin.modelVariant === 'arc' ? 0xc855ff : skin.modelVariant === 'greeny' ? 0xeab33a : 0x98aec4,
    glowHex: glow,
    beaconHex: glow,
    bladeTipHex: glow,
  }
}

export interface DroneInstance {
  root: THREE.Group
  inner: THREE.Object3D
  rotors: { node: THREE.Object3D; dir: number }[]
  glowMaterials: THREE.MeshStandardMaterial[]
  shellMaterials: THREE.MeshStandardMaterial[]
  trimMaterials: THREE.MeshStandardMaterial[]
  beaconMaterials: THREE.MeshStandardMaterial[]
  bladeTipMaterials: THREE.MeshStandardMaterial[]
  baseScale: number
}

export interface LoadedDroneTemplate {
  scene: THREE.Group
  baseScale: number
  centerOffset: THREE.Vector3
}

function resolveRotorDirection(name: string): number {
  if (name.includes('_FL') || name.includes('_BR')) return 1
  return -1
}

export async function loadDroneTemplate(team: DroneTeam): Promise<LoadedDroneTemplate> {
  const assetModule = team === 'enemy' ? WALLY_DRONE_ENEMY_ASSET : WALLY_DRONE_ASSET
  const asset = Asset.fromModule(assetModule)
  const arrayBuffer = await readAssetArrayBuffer(asset)
  const loader = createRnGltfLoader()
  const gltf = await loader.parseAsync(arrayBuffer, '')

  const box = new THREE.Box3().setFromObject(gltf.scene)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const maxDim = Math.max(size.x, size.y, size.z, 0.001)
  const baseScale = 1.0 / maxDim

  return {
    scene: gltf.scene,
    baseScale,
    centerOffset: center,
  }
}

/**
 * Instantiate an independent clone from a loaded template with cloned materials
 * so each drone on the 4x4 grid can animate rotors, recoil, flash, or dim independently.
 */
export function instantiateDrone(
  template: LoadedDroneTemplate,
  targetSize = 0.72,
  palette?: DronePalette,
): DroneInstance {
  const cloned = template.scene.clone(true)
  const scale = template.baseScale * targetSize
  cloned.scale.setScalar(scale)
  cloned.position.set(
    -template.centerOffset.x * scale,
    -template.centerOffset.y * scale,
    -template.centerOffset.z * scale,
  )

  const rotors: { node: THREE.Object3D; dir: number }[] = []
  const glowMaterials: THREE.MeshStandardMaterial[] = []
  const shellMaterials: THREE.MeshStandardMaterial[] = []
  const trimMaterials: THREE.MeshStandardMaterial[] = []
  const beaconMaterials: THREE.MeshStandardMaterial[] = []
  const bladeTipMaterials: THREE.MeshStandardMaterial[] = []
  const matCache = new Map<THREE.Material, THREE.Material>()

  cloned.traverse((obj) => {
    if (obj.name.startsWith('Drone_Rotor_')) {
      rotors.push({ node: obj, dir: resolveRotorDirection(obj.name) })
    }
    if (obj instanceof THREE.Mesh) {
      const orig = obj.material
      if (orig instanceof THREE.MeshStandardMaterial) {
        let copy = matCache.get(orig) as THREE.MeshStandardMaterial | undefined
        if (!copy) {
          copy = orig.clone()
          matCache.set(orig, copy)
          if (copy.name === 'Mat_Drone_Glow') glowMaterials.push(copy)
          else if (copy.name === 'Mat_Drone_Shell') shellMaterials.push(copy)
          else if (copy.name === 'Mat_Drone_Trim') trimMaterials.push(copy)
          else if (copy.name === 'Mat_Drone_Beacon') beaconMaterials.push(copy)
          else if (copy.name === 'Mat_Drone_BladeTip') bladeTipMaterials.push(copy)
        }
        obj.material = copy
      }
      obj.castShadow = false
      obj.receiveShadow = false
    }
  })

  const root = new THREE.Group()
  root.add(cloned)

  const instance: DroneInstance = {
    root,
    inner: cloned,
    rotors,
    glowMaterials,
    shellMaterials,
    trimMaterials,
    beaconMaterials,
    bladeTipMaterials,
    baseScale: scale,
  }

  if (palette) {
    applyDronePalette(instance, palette)
  }

  return instance
}

export function applyDronePalette(instance: DroneInstance, palette: DronePalette): void {
  for (const mat of instance.shellMaterials) {
    mat.color.setHex(palette.shellHex)
    mat.needsUpdate = true
  }
  for (const mat of instance.trimMaterials) {
    mat.color.setHex(palette.trimHex)
    mat.needsUpdate = true
  }
  for (const mat of instance.glowMaterials) {
    mat.color.setHex(palette.glowHex)
    mat.emissive.setHex(palette.glowHex)
    mat.emissiveIntensity = 1.9
    mat.needsUpdate = true
  }
  for (const mat of instance.beaconMaterials) {
    mat.color.setHex(palette.beaconHex)
    mat.emissive.setHex(palette.beaconHex)
    mat.emissiveIntensity = 2.4
    mat.needsUpdate = true
  }
  for (const mat of instance.bladeTipMaterials) {
    mat.color.setHex(palette.bladeTipHex)
    mat.emissive.setHex(palette.bladeTipHex)
    mat.emissiveIntensity = 1.5
    mat.needsUpdate = true
  }
}

export function setDroneDestroyedLook(instance: DroneInstance, destroyed: boolean): void {
  for (const mat of instance.glowMaterials) {
    mat.emissiveIntensity = destroyed ? 0.1 : 1.9
  }
  for (const mat of instance.beaconMaterials) {
    mat.emissiveIntensity = destroyed ? 0.05 : 2.4
  }
  for (const mat of instance.bladeTipMaterials) {
    mat.emissiveIntensity = destroyed ? 0.05 : 1.5
  }
}
