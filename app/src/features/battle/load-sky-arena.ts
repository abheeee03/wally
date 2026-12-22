import { Asset } from 'expo-asset'
import * as THREE from 'three'

import SKY_ARENA_ASSET from '@/assets/models/sky-arena.glb'
import { createRnGltfLoader, readAssetArrayBuffer } from '@/features/caretaker/lib/load-glb-model'

export interface LoadedSkyArena {
  scene: THREE.Group
  floatingCrystals: THREE.Object3D[]
  floatingIslands: THREE.Object3D[]
}

export async function loadSkyArenaModel(): Promise<LoadedSkyArena> {
  const asset = Asset.fromModule(SKY_ARENA_ASSET)
  const arrayBuffer = await readAssetArrayBuffer(asset)
  const loader = createRnGltfLoader()
  const gltf = await loader.parseAsync(arrayBuffer, '')

  const floatingCrystals: THREE.Object3D[] = []
  const floatingIslands: THREE.Object3D[] = []

  gltf.scene.traverse((obj) => {
    if (obj.name.startsWith('Arena_PylonCrystal_')) {
      floatingCrystals.push(obj)
    } else if (
      obj.name.startsWith('Arena_FloatRock_') ||
      obj.name.startsWith('Arena_FloatTop_') ||
      obj.name.startsWith('Arena_FloatCrystal_')
    ) {
      floatingIslands.push(obj)
    }
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false
      obj.receiveShadow = false
    }
  })

  return {
    scene: gltf.scene,
    floatingCrystals,
    floatingIslands,
  }
}
