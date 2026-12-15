import { Asset } from 'expo-asset'
import { File } from 'expo-file-system'
import { decode as decodePng } from 'fast-png'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

import WALLY_ARC_MODEL_ASSET from '@/assets/models/wally-arc.glb'
import WALLY_GREENY_MODEL_ASSET from '@/assets/models/wally-greeny.glb'
import WALLY_MODEL_ASSET from '@/assets/models/wally.glb'
import { createPixelQuestionFaceGroup } from '@/features/caretaker/lib/question-face'
import type { WallyModelVariant } from '@/features/caretaker/wally-appearance'

function toRgbaBuffer(
  rawData: Uint8Array | Uint8ClampedArray | Uint16Array,
  width: number,
  height: number,
  channels: number,
): Uint8Array {
  const pixelCount = width * height
  const rgba = new Uint8Array(pixelCount * 4)

  if (channels === 4) {
    rgba.set(rawData instanceof Uint8Array ? rawData : new Uint8Array(rawData))
    return rgba
  }

  for (let i = 0; i < pixelCount; i++) {
    const outIdx = i * 4
    if (channels === 3) {
      const inIdx = i * 3
      rgba[outIdx] = rawData[inIdx] ?? 0
      rgba[outIdx + 1] = rawData[inIdx + 1] ?? 0
      rgba[outIdx + 2] = rawData[inIdx + 2] ?? 0
      rgba[outIdx + 3] = 255
    } else if (channels === 2) {
      const inIdx = i * 2
      const g = rawData[inIdx] ?? 0
      rgba[outIdx] = g
      rgba[outIdx + 1] = g
      rgba[outIdx + 2] = g
      rgba[outIdx + 3] = rawData[inIdx + 1] ?? 255
    } else {
      const g = rawData[i] ?? 0
      rgba[outIdx] = g
      rgba[outIdx + 1] = g
      rgba[outIdx + 2] = g
      rgba[outIdx + 3] = 255
    }
  }

  return rgba
}

export async function readAssetArrayBuffer(asset: Asset): Promise<ArrayBuffer> {
  await asset.downloadAsync()
  const localUri = asset.localUri

  if (localUri?.startsWith('file://')) {
    const bytes = await new File(localUri).bytes()
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  }

  const uri = localUri ?? asset.uri
  if (!uri) {
    throw new Error('Could not resolve URI for wally.glb')
  }

  const response = await fetch(uri)
  if (!response.ok) {
    throw new Error(`Failed to read GLB asset (${response.status})`)
  }
  return response.arrayBuffer()
}

const WEBGL_FILTERS: Record<number, THREE.MagnificationTextureFilter | THREE.MinificationTextureFilter> = {
  9728: THREE.NearestFilter,
  9729: THREE.LinearFilter,
  9984: THREE.NearestMipmapNearestFilter,
  9985: THREE.LinearMipmapNearestFilter,
  9986: THREE.NearestMipmapLinearFilter,
  9987: THREE.LinearMipmapLinearFilter,
}

const WEBGL_WRAPPINGS: Record<number, THREE.Wrapping> = {
  33071: THREE.ClampToEdgeWrapping,
  33648: THREE.MirroredRepeatWrapping,
  10497: THREE.RepeatWrapping,
}

export function createRnGltfLoader(): GLTFLoader {
  const loader = new GLTFLoader()

  loader.register((parser) => ({
    name: 'RN_EMBEDDED_PNG_TEXTURE',
    loadTexture(textureIndex: number) {
      const json = parser.json as {
        textures?: { source?: number; sampler?: number; name?: string }[]
        images?: { bufferView?: number; mimeType?: string; name?: string }[]
        samplers?: {
          magFilter?: number
          minFilter?: number
          wrapS?: number
          wrapT?: number
        }[]
      }

      const textureDef = json.textures?.[textureIndex]
      const sourceIndex = textureDef?.source
      if (sourceIndex === undefined) return null

      const sourceDef = json.images?.[sourceIndex]
      if (!sourceDef || sourceDef.bufferView === undefined || sourceDef.mimeType !== 'image/png') {
        return null
      }

      return parser.getDependency('bufferView', sourceDef.bufferView).then((bufferView: ArrayBuffer) => {
        const png = decodePng(new Uint8Array(bufferView))
        const rgba = toRgbaBuffer(png.data, png.width, png.height, png.channels)

        const texture = new THREE.DataTexture(rgba, png.width, png.height, THREE.RGBAFormat)
        texture.flipY = false
        texture.name = textureDef?.name || sourceDef.name || ''
        texture.colorSpace = THREE.SRGBColorSpace

        const sampler = textureDef?.sampler !== undefined ? json.samplers?.[textureDef.sampler] : undefined
        texture.magFilter =
          ((sampler?.magFilter !== undefined
            ? WEBGL_FILTERS[sampler.magFilter]
            : undefined) as THREE.MagnificationTextureFilter) ?? THREE.LinearFilter
        texture.minFilter =
          (sampler?.minFilter !== undefined ? WEBGL_FILTERS[sampler.minFilter] : undefined) ??
          THREE.LinearMipmapLinearFilter
        texture.wrapS =
          (sampler?.wrapS !== undefined ? WEBGL_WRAPPINGS[sampler.wrapS] : undefined) ?? THREE.RepeatWrapping
        texture.wrapT =
          (sampler?.wrapT !== undefined ? WEBGL_WRAPPINGS[sampler.wrapT] : undefined) ?? THREE.RepeatWrapping
        texture.generateMipmaps = texture.minFilter !== THREE.NearestFilter && texture.minFilter !== THREE.LinearFilter
        texture.needsUpdate = true

        parser.associations.set(texture, { textures: textureIndex })
        return texture
      })
    },
  }))

  return loader
}

export function createStudioEnvTexture(): THREE.DataTexture {
  const width = 32
  const height = 16
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1) // 0 = bottom, 1 = top
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1)
      const sky = Math.pow(v, 0.8)
      const hotspot1 = Math.exp(-Math.pow((u - 0.25) * 4, 2) - Math.pow((v - 0.78) * 4, 2))
      const hotspot2 = Math.exp(-Math.pow((u - 0.78) * 4, 2) - Math.pow((v - 0.65) * 4, 2))
      const r = Math.min(255, Math.round(52 + sky * 135 + hotspot1 * 120 + hotspot2 * 70))
      const g = Math.min(255, Math.round(60 + sky * 145 + hotspot1 * 125 + hotspot2 * 95))
      const b = Math.min(255, Math.round(74 + sky * 165 + hotspot1 * 130 + hotspot2 * 125))
      const idx = (y * width + x) * 4
      data[idx] = r
      data[idx + 1] = g
      data[idx + 2] = b
      data[idx + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export interface LoadedWallyModel {
  gltf: GLTF
  pivot: THREE.Group
  clipsByName: Map<string, THREE.AnimationClip>
  eyesPivotNode: THREE.Object3D | null
  mouthNode: THREE.Object3D | null
  tearLeftNode: THREE.Object3D | null
  tearRightNode: THREE.Object3D | null
  batteryGroupNode: THREE.Object3D | null
  batteryBarNodes: THREE.Object3D[]
  chargerRootNode: THREE.Object3D | null
  chargerPlugNode: THREE.Object3D | null
  cableNode: THREE.Object3D | null
  eyeLeftNode: THREE.Object3D | null
  eyeRightNode: THREE.Object3D | null
  pxFaceRootNode: THREE.Object3D | null
  pxEyeNodes: THREE.Object3D[]
  pxMouthNodes: THREE.Object3D[]
  pxTearNodes: THREE.Object3D[]
  questionFaceNode: THREE.Group | null
}

export async function loadWallyGlbModel(variant: WallyModelVariant = 'default'): Promise<LoadedWallyModel> {
  const assetModule =
    variant === 'arc' ? WALLY_ARC_MODEL_ASSET : variant === 'greeny' ? WALLY_GREENY_MODEL_ASSET : WALLY_MODEL_ASSET
  const asset = Asset.fromModule(assetModule)
  const arrayBuffer = await readAssetArrayBuffer(asset)
  const loader = createRnGltfLoader()
  const gltf = await loader.parseAsync(arrayBuffer, '')

  // Auto-center and normalize scale so Wally fills the viewport cleanly
  const box = new THREE.Box3().setFromObject(gltf.scene)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const maxDim = Math.max(size.x, size.y, size.z, 0.001)
  const scale = 2.05 / maxDim

  gltf.scene.scale.setScalar(scale)
  gltf.scene.position.set(-center.x * scale, -center.y * scale, -center.z * scale)

  const pivot = new THREE.Group()
  pivot.add(gltf.scene)

  const clipsByName = new Map<string, THREE.AnimationClip>()
  for (const clip of gltf.animations) {
    clipsByName.set(clip.name, clip)
  }

  const mouthNode = gltf.scene.getObjectByName('Bot_Mouth') ?? null
  const tearLeftNode = gltf.scene.getObjectByName('Bot_Tear_L') ?? null
  const tearRightNode = gltf.scene.getObjectByName('Bot_Tear_R') ?? null
  const batteryGroupNode = gltf.scene.getObjectByName('Bot_Battery_Group') ?? null
  const batteryBarNodes = ['Bot_Batt_Bar1', 'Bot_Batt_Bar2', 'Bot_Batt_Bar3', 'Bot_Batt_Bar4']
    .map((name) => gltf.scene.getObjectByName(name))
    .filter((node): node is THREE.Object3D => node !== undefined)
  const chargerRootNode = gltf.scene.getObjectByName('Bot_Charger_Root') ?? null
  const chargerPlugNode = gltf.scene.getObjectByName('Bot_Charger_Plug') ?? null
  const cableNode = gltf.scene.getObjectByName('Bot_Cable') ?? null
  const eyeLeftNode = gltf.scene.getObjectByName('Bot_Eye_L') ?? null
  const eyeRightNode = gltf.scene.getObjectByName('Bot_Eye_R') ?? null
  const eyesPivotNode = gltf.scene.getObjectByName('Bot_Eyes_Pivot') ?? null
  const pxFaceRootNode = gltf.scene.getObjectByName('Px_Face_Root') ?? null

  const pxEyeNodes: THREE.Object3D[] = []
  const pxMouthNodes: THREE.Object3D[] = []
  const pxTearNodes: THREE.Object3D[] = []

  if (pxFaceRootNode) {
    pxFaceRootNode.visible = false
    pxFaceRootNode.traverse((child) => {
      if (child === pxFaceRootNode) return
      if (child.name.startsWith('Px_Eyes_')) {
        child.scale.set(0, 0, 0)
        child.visible = false
        pxEyeNodes.push(child)
      } else if (child.name.startsWith('Px_Mouth_')) {
        child.scale.set(0, 0, 0)
        child.visible = false
        pxMouthNodes.push(child)
      } else if (child.name.startsWith('Px_Tears_')) {
        child.scale.set(0, 0, 0)
        child.visible = false
        pxTearNodes.push(child)
      }
    })
  }

  const questionFaceNode = createPixelQuestionFaceGroup()
  questionFaceNode.visible = false
  questionFaceNode.scale.set(0, 0, 0)
  if (eyesPivotNode) {
    eyesPivotNode.add(questionFaceNode)
  } else {
    questionFaceNode.position.set(0, 0.252, -0.009)
    gltf.scene.add(questionFaceNode)
  }

  if (mouthNode) {
    mouthNode.scale.set(0, 0, 0)
    mouthNode.visible = false
  }
  if (tearLeftNode) {
    tearLeftNode.scale.set(0, 0, 0)
    tearLeftNode.visible = false
  }
  if (tearRightNode) {
    tearRightNode.scale.set(0, 0, 0)
    tearRightNode.visible = false
  }
  if (batteryGroupNode) {
    batteryGroupNode.visible = false
  }
  if (chargerRootNode) {
    chargerRootNode.visible = false
  }

  return {
    gltf,
    pivot,
    clipsByName,
    eyesPivotNode,
    mouthNode,
    tearLeftNode,
    tearRightNode,
    batteryGroupNode,
    batteryBarNodes,
    chargerRootNode,
    chargerPlugNode,
    cableNode,
    eyeLeftNode,
    eyeRightNode,
    pxFaceRootNode,
    pxEyeNodes,
    pxMouthNodes,
    pxTearNodes,
    questionFaceNode,
  }
}
