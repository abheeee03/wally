import { Asset } from 'expo-asset'
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

import WALLY_ONBOARDING_MODEL_ASSET from '@/assets/onboarding/wally-onboarding-animated.glb'
import { createRnGltfLoader, readAssetArrayBuffer } from '@/features/caretaker/lib/load-glb-model'

export interface LoadedOnboardingScene {
  gltf: GLTF
  camera: THREE.PerspectiveCamera | null
}

/**
 * Loads the multi-act wally-onboarding-animated.glb scene directly in its authored
 * world coordinates (preserving the animated Onboarding_Camera, chamber, and VFX).
 */
export async function loadOnboardingGlbScene(): Promise<LoadedOnboardingScene> {
  const asset = Asset.fromModule(WALLY_ONBOARDING_MODEL_ASSET)
  const arrayBuffer = await readAssetArrayBuffer(asset)
  const loader = createRnGltfLoader()
  const gltf = await loader.parseAsync(arrayBuffer, '')

  const floorNode = gltf.scene.getObjectByName('Stage_Floor')
  if (floorNode) {
    floorNode.visible = false
    floorNode.parent?.remove(floorNode)
  }

  gltf.scene.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return
    const mesh = child as THREE.Mesh
    if (mesh.name === 'Stage_Floor') {
      mesh.visible = false
      return
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue
      if (mat.name === 'Mat_Chamber_Glass' || mat.name === 'Mat_VFX_ShockRing') {
        mat.depthWrite = false
        mat.needsUpdate = true
      }
    }
  })

  const rawCamera =
    gltf.cameras.find((cam) => cam.name === 'Onboarding_Camera') ??
    gltf.cameras[0] ??
    gltf.scene.getObjectByName('Onboarding_Camera')

  const camera = rawCamera instanceof THREE.PerspectiveCamera ? rawCamera : null
  return { gltf, camera }
}
