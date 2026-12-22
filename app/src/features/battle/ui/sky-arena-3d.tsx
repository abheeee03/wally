import { useStore } from '@nanostores/react'
import { useIsFocused } from 'expo-router'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Spinner } from 'heroui-native/spinner'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useSharedValue } from 'react-native-reanimated'
import * as THREE from 'three'
import { useCSSVariable, useUniwind } from 'uniwind'

import {
  hasBit,
  type DroneDefenseMatch,
  type LastShotEvent,
  tileToRowCol,
  TOTAL_TILES,
} from '@/features/battle/drone-defense-core'
import {
  applyDronePalette,
  ENEMY_DRONE_PALETTE,
  instantiateDrone,
  loadDroneTemplate,
  setDroneDestroyedLook,
  skinToDronePalette,
  type DroneInstance,
} from '@/features/battle/load-drone-model'
import { loadSkyArenaModel } from '@/features/battle/load-sky-arena'
import { createStudioEnvTexture } from '@/features/caretaker/lib/load-glb-model'
import {
  $arcUnlocked,
  $wallySkin,
  getWallySkinOption,
  resolveEffectiveWallySkin,
} from '@/features/caretaker/wally-appearance'

export type CameraFocus = 'home' | 'enemy' | 'overview'

export interface SkyArena3DProps {
  match: DroneDefenseMatch
  cameraFocus: CameraFocus
  lockTargetTile: number | null
  revealEnemyDrones?: boolean
  onTapTile: (board: 'home' | 'enemy', tile: number) => void
  onSceneReady?: () => void
}

const TILE_SPACING = 1.26
const TILE_SIZE = 1.1
const BOARD_HALF = (3 * TILE_SPACING) / 2
const HOME_BOARD_Z = 3.85
const ENEMY_BOARD_Z = -3.85
const BOARD_Y = 0.72
const CAMERA_FOV = 50
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV * 0.5))

function computeFitDistance(worldWidth: number, worldDepth: number, aspect: number, pitchRad: number): number {
  const safeAspect = Math.max(0.35, aspect)
  const distForWidth = (worldWidth * 0.5) / (TAN_HALF_FOV * safeAspect)
  const projectedHeight = worldDepth * Math.sin(pitchRad)
  const distForHeight = (projectedHeight * 0.5) / TAN_HALF_FOV
  return Math.max(distForWidth, distForHeight)
}

function boardTilePos(board: 'home' | 'enemy', tile: number): THREE.Vector3 {
  const { row, col } = tileToRowCol(tile)
  const x = col * TILE_SPACING - BOARD_HALF
  const z = (board === 'home' ? HOME_BOARD_Z : ENEMY_BOARD_Z) + (row * TILE_SPACING - BOARD_HALF)
  return new THREE.Vector3(x, BOARD_Y, z)
}

function createSkyDome(isDark: boolean): THREE.Mesh {
  const geo = new THREE.SphereGeometry(78, 24, 18)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)

  const topColor = new THREE.Color(isDark ? 0x09102c : 0x1d84e3)
  const midColor = new THREE.Color(isDark ? 0x261a59 : 0x5cccf9)
  const botColor = new THREE.Color(isDark ? 0x6b2c63 : 0xffe0c4)
  const tmp = new THREE.Color()

  for (let i = 0; i < pos.count; i += 1) {
    const ny = THREE.MathUtils.clamp((pos.getY(i) / 78 + 1) * 0.5, 0, 1)
    if (ny > 0.5) tmp.lerpColors(midColor, topColor, (ny - 0.5) * 2)
    else tmp.lerpColors(botColor, midColor, ny * 2)
    colors[i * 3] = tmp.r
    colors[i * 3 + 1] = tmp.g
    colors[i * 3 + 2] = tmp.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false }),
  )
}

function createCloudCluster(isDark: boolean): THREE.Group {
  const group = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x3b3360 : 0xffffff,
    emissive: isDark ? 0x1a1438 : 0xe0f2fe,
    emissiveIntensity: 0.25,
    roughness: 0.9,
  })
  const geo = new THREE.IcosahedronGeometry(1, 1)
  const puffs = [
    [0, 0, 0, 1.35],
    [1.1, -0.15, 0.2, 0.95],
    [-1.15, -0.1, -0.15, 1.0],
    [0.4, 0.45, -0.35, 0.85],
    [-0.5, 0.35, 0.35, 0.78],
  ] as const
  for (const [x, y, z, r] of puffs) {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.scale.set(r * 1.2, r * 0.72, r)
    group.add(m)
  }
  return group
}

interface SparkFx {
  mesh: THREE.Mesh
  mat: THREE.MeshBasicMaterial
  vel: THREE.Vector3
  age: number
  duration: number
}

interface RingFx {
  mesh: THREE.Mesh
  mat: THREE.MeshBasicMaterial
  age: number
  duration: number
  maxScale: number
}

interface MissileFx {
  mesh: THREE.Mesh
  start: THREE.Vector3
  end: THREE.Vector3
  age: number
  duration: number
  tile: number
  board: 'home' | 'enemy'
  isHit: boolean
  impacted: boolean
}

export function SkyArena3D({
  match,
  cameraFocus,
  lockTargetTile,
  revealEnemyDrones = false,
  onTapTile,
  onSceneReady,
}: SkyArena3DProps) {
  const isFocused = useIsFocused()
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const accentColor = useCSSVariable('--accent') as string
  const savedSkin = useStore($wallySkin)
  const arcUnlocked = useStore($arcUnlocked)
  const effectiveSkin = resolveEffectiveWallySkin(savedSkin, arcUnlocked)
  const playerPalette = useMemo(() => skinToDronePalette(getWallySkinOption(effectiveSkin)), [effectiveSkin])

  const [ready, setReady] = useState(false)
  const [viewSize, setViewSize] = useState({ width: 390, height: 760 })
  const [tapRequest, setTapRequest] = useState<{ x: number; y: number; seq: number } | null>(null)
  const viewSizeRef = useRef({ width: 390, height: 760 })

  const matchRef = useRef<DroneDefenseMatch>(match)
  const focusRef = useRef<CameraFocus>(cameraFocus)
  const lockTileRef = useRef<number | null>(lockTargetTile)
  const revealEnemyRef = useRef<boolean>(revealEnemyDrones)
  const paletteRef = useRef(playerPalette)
  const isDarkRef = useRef(isDark)
  const isFocusedRef = useRef(isFocused)
  const onTapTileRef = useRef(onTapTile)
  const onSceneReadyRef = useRef(onSceneReady)

  // Free interactive orbit + pinch-zoom shared values (60fps gesture response!)
  const orbitYaw = useSharedValue(0)
  const orbitPitch = useSharedValue(0)
  const zoomScale = useSharedValue(1)
  const startYaw = useSharedValue(0)
  const startPitch = useSharedValue(0)
  const startZoom = useSharedValue(1)
  const userInteracting = useSharedValue(0)
  const resetSignal = useSharedValue(0)

  const mountedRef = useRef(true)
  const epochRef = useRef(0)
  const frameRef = useRef<number | null>(null)
  const startLoopRef = useRef<(() => void) | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const rayTargetsRef = useRef<{ home: THREE.Mesh[]; enemy: THREE.Mesh[] }>({ home: [], enemy: [] })
  const pendingShotRef = useRef<LastShotEvent | null>(null)
  const lastSeqRef = useRef(0)

  useEffect(() => {
    viewSizeRef.current = viewSize
    const cam = cameraRef.current
    if (cam && viewSize.height > 0) {
      cam.aspect = viewSize.width / viewSize.height
      cam.updateProjectionMatrix()
    }
  }, [viewSize])

  useEffect(() => {
    matchRef.current = match
    if (match.lastEvent && match.lastEvent.seq !== lastSeqRef.current) {
      lastSeqRef.current = match.lastEvent.seq
      pendingShotRef.current = match.lastEvent
    }
  }, [match])

  useEffect(() => {
    focusRef.current = cameraFocus
    // Smoothly re-center orbit offset when user switches camera preset
    orbitYaw.set(0)
    orbitPitch.set(0)
    zoomScale.set(1)
    resetSignal.set(resetSignal.get() + 1)
  }, [cameraFocus, orbitPitch, orbitYaw, resetSignal, zoomScale])

  useEffect(() => {
    lockTileRef.current = lockTargetTile
  }, [lockTargetTile])

  useEffect(() => {
    revealEnemyRef.current = revealEnemyDrones
  }, [revealEnemyDrones])

  useEffect(() => {
    paletteRef.current = playerPalette
  }, [playerPalette])

  useEffect(() => {
    isDarkRef.current = isDark
  }, [isDark])

  useEffect(() => {
    onTapTileRef.current = onTapTile
  }, [onTapTile])

  useEffect(() => {
    onSceneReadyRef.current = onSceneReady
  }, [onSceneReady])

  useEffect(() => {
    isFocusedRef.current = isFocused
    if (isFocused) startLoopRef.current?.()
    else if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
  }, [isFocused])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
      rendererRef.current?.dispose()
      rendererRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!tapRequest) return
    const cam = cameraRef.current
    const m = matchRef.current
    if (!cam) return
    if (m.status !== 'placing' && m.status !== 'playing') return

    const activeBoard: 'home' | 'enemy' | null =
      m.status === 'placing'
        ? 'home'
        : m.status === 'playing' && (focusRef.current === 'enemy' || focusRef.current === 'overview')
          ? 'enemy'
          : null
    if (!activeBoard) return

    const targets = rayTargetsRef.current[activeBoard]
    if (targets.length === 0) return

    const { width, height } = viewSizeRef.current
    const ndcX = (tapRequest.x / Math.max(1, width)) * 2 - 1
    const ndcY = -(tapRequest.y / Math.max(1, height)) * 2 + 1

    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), cam)
    const hits = raycaster.intersectObjects(targets, false)
    if (hits.length > 0) {
      const tile = hits[0]?.object.userData.tile
      if (typeof tile === 'number') {
        onTapTileRef.current(activeBoard, tile)
      }
    }
  }, [tapRequest])

  const queueTap = useCallback((x: number, y: number) => {
    setTapRequest({ x, y, seq: Date.now() })
  }, [])

  const cameraGesture = useMemo(() => {
    const pan = Gesture.Pan()
      .minDistance(8)
      .maxPointers(1)
      .onStart(() => {
        startYaw.set(orbitYaw.get())
        startPitch.set(orbitPitch.get())
        userInteracting.set(1)
      })
      .onUpdate((e) => {
        orbitYaw.set(startYaw.get() - e.translationX * 0.0085)
        orbitPitch.set(Math.max(-0.38, Math.min(0.45, startPitch.get() + e.translationY * 0.0055)))
      })
      .onEnd(() => {
        userInteracting.set(0)
      })

    const pinch = Gesture.Pinch()
      .onStart(() => {
        startZoom.set(zoomScale.get())
        userInteracting.set(1)
      })
      .onUpdate((e) => {
        const next = startZoom.get() / Math.max(0.25, e.scale)
        zoomScale.set(Math.max(0.55, Math.min(1.65, next)))
      })
      .onEnd(() => {
        userInteracting.set(0)
      })

    const tap = Gesture.Tap()
      .maxDistance(10)
      .runOnJS(true)
      .onEnd((e, success) => {
        if (!success) return
        queueTap(e.x, e.y)
      })

    return Gesture.Race(tap, Gesture.Simultaneous(pan, pinch))
  }, [orbitPitch, orbitYaw, queueTap, startPitch, startYaw, startZoom, userInteracting, zoomScale])

  async function handleContextCreate(gl: ExpoWebGLRenderingContext) {
    const epoch = ++epochRef.current
    try {
      if (!mountedRef.current) return
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
      if (rendererRef.current) {
        try {
          rendererRef.current.dispose()
        } catch {
          // Android may already have released the previous EGL context
        }
        rendererRef.current = null
      }

      const width = Math.max(1, gl.drawingBufferWidth)
      const height = Math.max(1, gl.drawingBufferHeight)
      const precision = gl.getShaderPrecisionFormat?.(gl.VERTEX_SHADER, gl.HIGH_FLOAT)
      if (!precision) return

      const renderer = new THREE.WebGLRenderer({
        context: gl as unknown as WebGLRenderingContext,
        canvas: {
          width,
          height,
          style: {},
          addEventListener: () => {},
          removeEventListener: () => {},
          clientHeight: height,
        } as unknown as HTMLCanvasElement,
        antialias: true,
        alpha: false,
      })
      renderer.setPixelRatio(1)
      renderer.setSize(width, height, false)
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.15
      rendererRef.current = renderer

      const scene = new THREE.Scene()
      scene.environment = createStudioEnvTexture()
      scene.fog = new THREE.Fog(isDarkRef.current ? 0x1b1742 : 0x8ad6fa, 28, 72)
      scene.add(createSkyDome(isDarkRef.current))

      const camera = new THREE.PerspectiveCamera(CAMERA_FOV, width / height, 0.2, 160)
      const initDist = computeFitDistance(13.5, 16.0, width / height, 0.85)
      camera.position.set(0, Math.sin(0.85) * initDist, Math.cos(0.85) * initDist)
      cameraRef.current = camera

      const hemi = new THREE.HemisphereLight(
        isDarkRef.current ? 0x9fa8da : 0xe0f2fe,
        isDarkRef.current ? 0x2e1a47 : 0x5c7c99,
        1.25,
      )
      scene.add(hemi)

      const sun = new THREE.DirectionalLight(isDarkRef.current ? 0xffc8a2 : 0xfff8e7, 2.3)
      sun.position.set(12, 22, 15)
      scene.add(sun)

      const rim = new THREE.DirectionalLight(0x38bdf8, 1.45)
      rim.position.set(-14, 10, -15)
      scene.add(rim)

      // Orbiting stylized clouds
      const clouds: { group: THREE.Group; angle: number; radius: number; y: number; speed: number }[] = []
      const cloudCfgs = [
        [0.2, 24, -4.5, 0.032],
        [1.5, 29, -6.0, 0.024],
        [2.7, 25, -3.2, 0.03],
        [4.0, 31, -5.0, 0.02],
        [5.2, 23, -6.8, 0.038],
        [0.9, 34, 4.2, 0.015],
        [3.4, 33, 5.2, 0.018],
      ] as const
      for (const [angle, radius, y, speed] of cloudCfgs) {
        const c = createCloudCluster(isDarkRef.current)
        c.scale.setScalar(1.35 + (radius % 3) * 0.35)
        c.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
        scene.add(c)
        clouds.push({ group: c, angle, radius, y, speed })
      }

      // Load Blender Sky Island + Wally & Rival Drones!
      const [arenaModel, playerTpl, enemyTpl] = await Promise.all([
        loadSkyArenaModel(),
        loadDroneTemplate('player'),
        loadDroneTemplate('enemy'),
      ])
      if (!mountedRef.current || epochRef.current !== epoch) return

      // Position floating island cleanly beneath our twin elevated 4x4 decks with zero clipping
      arenaModel.scene.position.set(0, -2.55, 0)
      arenaModel.scene.scale.setScalar(1.06)
      scene.add(arenaModel.scene)

      // Ambient rising energy motes
      const moteGeo = new THREE.OctahedronGeometry(0.11, 0)
      const moteMat = new THREE.MeshBasicMaterial({
        color: isDarkRef.current ? 0x67e8f9 : 0xffffff,
        transparent: true,
        opacity: 0.72,
      })
      const motes: { mesh: THREE.Mesh; y: number; speed: number }[] = []
      for (let i = 0; i < 24; i += 1) {
        const m = new THREE.Mesh(moteGeo, moteMat)
        const ang = (i / 24) * Math.PI * 2
        const rad = 11.8 + (i % 4) * 1.4
        const y = -5 + (i % 6) * 1.8
        m.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad)
        scene.add(m)
        motes.push({ mesh: m, y, speed: 0.65 + (i % 3) * 0.2 })
      }

      // Build TWO crisp floating 4x4 glowing 3D holographic energy decks!
      const buildDeck = (board: 'home' | 'enemy') => {
        const zCenter = board === 'home' ? HOME_BOARD_Z : ENEMY_BOARD_Z
        const accentHex = board === 'home' ? 0x38bdf8 : 0xff4d6a

        const frameGeo = new THREE.BoxGeometry(5.55, 0.24, 5.55)
        const frameMat = new THREE.MeshStandardMaterial({
          color: isDarkRef.current ? 0x0b1324 : 0x162238,
          metalness: 0.6,
          roughness: 0.28,
          transparent: true,
          opacity: 0.92,
        })
        const frame = new THREE.Mesh(frameGeo, frameMat)
        frame.position.set(0, BOARD_Y - 0.17, zCenter)
        scene.add(frame)

        const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(5.68, 0.28, 5.68))
        const edgeMat = new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0.95 })
        const edge = new THREE.LineSegments(edgeGeo, edgeMat)
        edge.position.set(0, BOARD_Y - 0.17, zCenter)
        scene.add(edge)

        // Subtle glowing support tether pillars anchoring deck corners to the floating island
        const tetherGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.75, 8)
        const tetherMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.42 })
        for (const cx of [-2.55, 2.55]) {
          for (const cz of [-2.55, 2.55]) {
            const pillar = new THREE.Mesh(tetherGeo, tetherMat)
            pillar.position.set(cx, BOARD_Y - 1.62, zCenter + cz)
            scene.add(pillar)
          }
        }

        const tiles: THREE.Mesh[] = []
        const tileMats: THREE.MeshStandardMaterial[] = []
        const rings: THREE.Mesh[] = []
        const ringMats: THREE.MeshBasicMaterial[] = []
        const crosses: THREE.Group[] = []

        const tileGeo = new THREE.BoxGeometry(TILE_SIZE, 0.12, TILE_SIZE)
        const ringGeo = new THREE.RingGeometry(0.32, 0.43, 24)
        const crossGeo = new THREE.BoxGeometry(0.66, 0.04, 0.14)

        for (let i = 0; i < TOTAL_TILES; i += 1) {
          const p = boardTilePos(board, i)
          const mat = new THREE.MeshStandardMaterial({
            color: board === 'home' ? 0x1b3248 : 0x361a2a,
            emissive: 0x000000,
            emissiveIntensity: 0.25,
            roughness: 0.32,
            metalness: 0.35,
          })
          const mesh = new THREE.Mesh(tileGeo, mat)
          mesh.position.set(p.x, p.y, p.z)
          mesh.userData = { board, tile: i }
          scene.add(mesh)
          tiles.push(mesh)
          tileMats.push(mat)

          const rMat = new THREE.MeshBasicMaterial({
            color: accentHex,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
          const ring = new THREE.Mesh(ringGeo, rMat)
          ring.rotation.x = -Math.PI / 2
          ring.position.set(p.x, p.y + 0.09, p.z)
          scene.add(ring)
          rings.push(ring)
          ringMats.push(rMat)

          const cross = new THREE.Group()
          cross.position.set(p.x, p.y + 0.1, p.z)
          const cMat = new THREE.MeshBasicMaterial({ color: 0xff5a36 })
          const b1 = new THREE.Mesh(crossGeo, cMat)
          b1.rotation.y = Math.PI / 4
          const b2 = new THREE.Mesh(crossGeo, cMat)
          b2.rotation.y = -Math.PI / 4
          cross.add(b1, b2)
          cross.visible = false
          scene.add(cross)
          crosses.push(cross)
        }

        return { tiles, tileMats, rings, ringMats, crosses, edgeMat }
      }

      const homeDeck = buildDeck('home')
      const enemyDeck = buildDeck('enemy')
      rayTargetsRef.current = { home: homeDeck.tiles, enemy: enemyDeck.tiles }

      // Pulsing Lock-On Target Reticle Ring (for bot's dramatic targeting sweep!)
      const lockRingGeo = new THREE.RingGeometry(0.46, 0.58, 28)
      const lockRingMat = new THREE.MeshBasicMaterial({
        color: 0xff4d6a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
      const lockRing = new THREE.Mesh(lockRingGeo, lockRingMat)
      lockRing.rotation.x = -Math.PI / 2
      lockRing.position.y = BOARD_Y + 0.12
      scene.add(lockRing)

      // Reusable 3D Drone slot maps for both decks
      const homeDrones = new Map<number, DroneInstance>()
      const enemyDrones = new Map<number, DroneInstance>()
      const droneShadows = new Map<string, THREE.Mesh>()
      const shadowGeo = new THREE.CircleGeometry(0.44, 18)
      const shadowMat = new THREE.MeshBasicMaterial({
        color: 0x050914,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      })

      const ensureDrone = (board: 'home' | 'enemy', tile: number) => {
        const map = board === 'home' ? homeDrones : enemyDrones
        let d = map.get(tile)
        if (!d) {
          d = instantiateDrone(
            board === 'home' ? playerTpl : enemyTpl,
            1.16,
            board === 'home' ? paletteRef.current : ENEMY_DRONE_PALETTE,
          )
          const p = boardTilePos(board, tile)
          d.root.position.set(p.x, p.y + 0.78, p.z)
          // Player drones face North (-Z = Math.PI), Enemy drones face South (+Z = 0)
          d.root.rotation.y = board === 'home' ? Math.PI : 0
          d.root.visible = false
          scene.add(d.root)
          map.set(tile, d)

          const sMesh = new THREE.Mesh(shadowGeo, shadowMat)
          sMesh.rotation.x = -Math.PI / 2
          sMesh.position.set(p.x, p.y + 0.085, p.z)
          sMesh.visible = false
          scene.add(sMesh)
          droneShadows.set(`${board}:${tile}`, sMesh)
        }
        return d
      }

      // VFX pools
      const sparks: SparkFx[] = []
      const waveRings: RingFx[] = []
      const missiles: MissileFx[] = []
      const sparkGeo = new THREE.OctahedronGeometry(0.11, 0)
      const ringFxGeo = new THREE.RingGeometry(0.24, 0.4, 28)
      const missileGeo = new THREE.SphereGeometry(0.2, 14, 10)

      const spawnImpact = (pos: THREE.Vector3, isHit: boolean) => {
        const rMat = new THREE.MeshBasicMaterial({
          color: isHit ? 0xff5a36 : 0x38bdf8,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
        const rMesh = new THREE.Mesh(ringFxGeo, rMat)
        rMesh.rotation.x = -Math.PI / 2
        rMesh.position.set(pos.x, pos.y + 0.14, pos.z)
        scene.add(rMesh)
        waveRings.push({ mesh: rMesh, mat: rMat, age: 0, duration: isHit ? 0.65 : 0.55, maxScale: isHit ? 3.8 : 2.3 })

        if (isHit) {
          for (let i = 0; i < 20; i += 1) {
            const c = i % 3 === 0 ? 0xffd43b : i % 3 === 1 ? 0xff4d6a : 0xffffff
            const sMat = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 1 })
            const s = new THREE.Mesh(sparkGeo, sMat)
            s.position.set(pos.x, pos.y + 0.45, pos.z)
            const ang = (i / 20) * Math.PI * 2 + Math.random() * 0.3
            const spd = 1.8 + Math.random() * 3.4
            scene.add(s)
            sparks.push({
              mesh: s,
              mat: sMat,
              vel: new THREE.Vector3(Math.cos(ang) * spd, 2.5 + Math.random() * 3.2, Math.sin(ang) * spd),
              age: 0,
              duration: 0.55 + Math.random() * 0.25,
            })
          }
        }
      }

      const launchMissile = (evt: LastShotEvent) => {
        const targetBoard: 'home' | 'enemy' = evt.attacker === 0 ? 'enemy' : 'home'
        const end = boardTilePos(targetBoard, evt.tile)
        const start = new THREE.Vector3(
          evt.attacker === 0 ? end.x * 0.35 : 0,
          BOARD_Y + 1.4,
          evt.attacker === 0 ? HOME_BOARD_Z : ENEMY_BOARD_Z - 1.5,
        )
        const mat = new THREE.MeshBasicMaterial({ color: evt.attacker === 0 ? 0x38e8ff : 0xff4d6a })
        const mesh = new THREE.Mesh(missileGeo, mat)
        mesh.position.copy(start)
        scene.add(mesh)
        missiles.push({
          mesh,
          start,
          end: new THREE.Vector3(end.x, end.y + 0.25, end.z),
          age: 0,
          duration: 0.42,
          tile: evt.tile,
          board: targetBoard,
          isHit: evt.isHit,
          impacted: false,
        })
      }

      setReady(true)
      onSceneReadyRef.current?.()

      // Per-drone animated entrance progress (0 = high in sky, 1 = landed on pad!)
      const homeSpawnAge = new Map<number, number>()
      const enemySpawnAge = new Map<number, number>()
      let prevStatus = matchRef.current.status

      let lastTime = Date.now()
      let elapsed = 0
      let shake = 0
      let lastPaletteKey = ''
      let celebrateTimer = 0
      let smoothYaw = 0
      let smoothPitch = 0
      let smoothZoom = 1
      const camPos = new THREE.Vector3(0, 18, 22)
      const camLook = new THREE.Vector3(0, 0.2, 0)

      const loop = () => {
        if (!mountedRef.current || !isFocusedRef.current || epochRef.current !== epoch) {
          frameRef.current = null
          return
        }
        const now = Date.now()
        const dt = Math.min((now - lastTime) / 1000, 0.05)
        lastTime = now
        elapsed += dt

        const m = matchRef.current
        const focus = focusRef.current

        // Trigger fresh staggered entrance animations whenever transitioning into 'playing'
        if (prevStatus !== m.status) {
          if (m.status === 'playing') {
            enemySpawnAge.clear()
            // Also give player drones a snappy readiness hop burst on game start
            celebrateTimer = 0
          }
          if (m.status === 'placing') {
            homeSpawnAge.clear()
            enemySpawnAge.clear()
          }
          prevStatus = m.status
        }

        // Handle new shot event (high-arcing sky missile!)
        if (pendingShotRef.current) {
          const evt = pendingShotRef.current
          pendingShotRef.current = null
          launchMissile(evt)
          if (evt.isHit) {
            shake = 0.28
            celebrateTimer = 0.95
          }
        }
        celebrateTimer = Math.max(0, celebrateTimer - dt)
        shake = Math.max(0, shake - dt * 1.1)

        // Update palette if player changed Wally skin
        const pKey = `${paletteRef.current.shellHex}:${paletteRef.current.glowHex}`
        if (lastPaletteKey !== pKey) {
          lastPaletteKey = pKey
          for (const d of homeDrones.values()) applyDronePalette(d, paletteRef.current)
        }

        // Ambient clouds, crystals, motes
        for (const c of clouds) {
          c.angle += c.speed * dt
          c.group.position.set(
            Math.cos(c.angle) * c.radius,
            c.y + Math.sin(elapsed * 0.4 + c.angle) * 0.4,
            Math.sin(c.angle) * c.radius,
          )
          c.group.rotation.y = -c.angle
        }
        for (const mt of motes) {
          mt.y += mt.speed * dt
          if (mt.y > 7.5) mt.y = -5
          mt.mesh.position.y = mt.y
          mt.mesh.rotation.y += dt * 1.5
        }
        for (let i = 0; i < arenaModel.floatingCrystals.length; i += 1) {
          arenaModel.floatingCrystals[i]!.rotation.y += dt * 1.8
        }

        // Sync both 4x4 decks' tile colors & markers
        for (let i = 0; i < TOTAL_TILES; i += 1) {
          // Home deck
          const hHasDrone = hasBit(m.p1DronesBitmap, i)
          const hShot = hasBit(m.p2ShotsBitmap, i)
          const hHit = hasBit(m.p2HitsBitmap, i)
          const hMat = homeDeck.tileMats[i]!
          const hRMat = homeDeck.ringMats[i]!
          if (hHit) {
            hMat.color.setHex(0x4c1017)
            hMat.emissive.setHex(0xff3b30)
            hMat.emissiveIntensity = 0.6 + Math.sin(elapsed * 6 + i) * 0.16
            hRMat.color.setHex(0xff5a36)
            hRMat.opacity = 0.85
            homeDeck.crosses[i]!.visible = true
          } else if (hShot) {
            hMat.color.setHex(0x102033)
            hMat.emissive.setHex(0x0ea5e9)
            hMat.emissiveIntensity = 0.18
            hRMat.color.setHex(0x38bdf8)
            hRMat.opacity = 0.55
            homeDeck.crosses[i]!.visible = false
          } else if (hHasDrone) {
            hMat.color.setHex(0x0e3b5a)
            hMat.emissive.setHex(paletteRef.current.glowHex)
            hMat.emissiveIntensity = 0.42 + Math.sin(elapsed * 3.2 + i) * 0.12
            hRMat.color.setHex(paletteRef.current.glowHex)
            hRMat.opacity = 0.8
            homeDeck.crosses[i]!.visible = false
          } else {
            hMat.color.setHex(m.status === 'placing' ? 0x1f3b54 : 0x182b3e)
            hMat.emissive.setHex(0x38bdf8)
            hMat.emissiveIntensity = m.status === 'placing' ? 0.09 + Math.sin(elapsed * 2.2 + i * 0.4) * 0.03 : 0.02
            hRMat.opacity = 0
            homeDeck.crosses[i]!.visible = false
          }

          // Enemy deck: unhit enemy drones are strictly invisible until HIT (or post-match reveal)
          const eHasDrone = hasBit(m.p2DronesBitmap, i)
          const eShot = hasBit(m.p1ShotsBitmap, i)
          const eHit = hasBit(m.p1HitsBitmap, i)
          const eReveal = m.status === 'finished'
          const eMat = enemyDeck.tileMats[i]!
          const eRMat = enemyDeck.ringMats[i]!
          if (eHit) {
            eMat.color.setHex(0x4c1017)
            eMat.emissive.setHex(0xff3b30)
            eMat.emissiveIntensity = 0.65 + Math.sin(elapsed * 6 + i) * 0.16
            eRMat.color.setHex(0xff5a36)
            eRMat.opacity = 0.88
            enemyDeck.crosses[i]!.visible = true
          } else if (eShot) {
            eMat.color.setHex(0x132030)
            eMat.emissive.setHex(0x38bdf8)
            eMat.emissiveIntensity = 0.2
            eRMat.color.setHex(0x38bdf8)
            eRMat.opacity = 0.55
            enemyDeck.crosses[i]!.visible = false
          } else if (eReveal && eHasDrone) {
            eMat.color.setHex(0x461524)
            eMat.emissive.setHex(0xff4d6a)
            eMat.emissiveIntensity = 0.48 + Math.sin(elapsed * 3.5 + i) * 0.12
            eRMat.color.setHex(0xff4d6a)
            eRMat.opacity = 0.82
            enemyDeck.crosses[i]!.visible = false
          } else {
            const clickable = m.status === 'playing' && m.turn === 0
            eMat.color.setHex(clickable ? 0x3b1e2e : 0x2a1824)
            eMat.emissive.setHex(0xff4d6a)
            eMat.emissiveIntensity = clickable ? 0.09 + Math.sin(elapsed * 2.2 + i * 0.4) * 0.04 : 0.02
            eRMat.opacity = 0
            enemyDeck.crosses[i]!.visible = false
          }
        }

        // Sync Home & Enemy 3D Wally Drones!
        for (let i = 0; i < TOTAL_TILES; i += 1) {
          // Player drone slot
          const pActive = hasBit(m.p1DronesBitmap, i)
          if (pActive) {
            const d = ensureDrone('home', i)
            const dead = hasBit(m.p2HitsBitmap, i)
            const p = boardTilePos('home', i)
            const sh = droneShadows.get(`home:${i}`)
            let age = homeSpawnAge.get(i)
            if (age === undefined) {
              age = 0
              homeSpawnAge.set(i, 0)
              spawnImpact(p, false)
            } else {
              age = Math.min(1, age + dt * 2.2)
              homeSpawnAge.set(i, age)
            }
            const easeOut = 1 - Math.pow(1 - age, 3)
            const dropOffset = (1 - easeOut) * 3.8
            const scaleIn = 0.35 + 0.65 * easeOut

            d.root.visible = true
            d.root.scale.setScalar(scaleIn)
            if (sh) {
              sh.visible = true
              sh.scale.setScalar(Math.max(0.2, easeOut))
            }
            setDroneDestroyedLook(d, dead)
            if (dead) {
              d.root.position.y = THREE.MathUtils.lerp(d.root.position.y, p.y + 0.3, 0.12)
              d.root.rotation.z = THREE.MathUtils.lerp(d.root.rotation.z, 0.42, 0.12)
              d.root.rotation.x = THREE.MathUtils.lerp(d.root.rotation.x, -0.22, 0.12)
            } else {
              const hop = celebrateTimer > 0 && m.lastEvent?.attacker === 0 ? Math.abs(Math.sin(elapsed * 14)) * 0.22 : 0
              d.root.position.y = p.y + 0.5 + dropOffset + Math.sin(elapsed * 3.1 + i * 1.3) * 0.06 + hop
              d.root.rotation.z = Math.sin(elapsed * 2.1 + i) * 0.05
              d.root.rotation.x = Math.cos(elapsed * 1.7 + i) * 0.04 + (1 - easeOut) * 0.35
              d.root.rotation.y = Math.PI + (1 - easeOut) * Math.PI * 0.8
              const rpm = age < 1 ? 46 : 28
              for (const r of d.rotors) r.node.rotation.y += dt * rpm * r.dir
            }
          } else {
            homeSpawnAge.delete(i)
            const d = homeDrones.get(i)
            if (d) d.root.visible = false
            const sh = droneShadows.get(`home:${i}`)
            if (sh) sh.visible = false
          }

          // Enemy drone slot: strictly invisible until HIT (or revealed after match finishes)
          const eShouldShow =
            hasBit(m.p2DronesBitmap, i) &&
            (hasBit(m.p1HitsBitmap, i) || m.status === 'finished')
          if (eShouldShow) {
            const d = ensureDrone('enemy', i)
            const dead = hasBit(m.p1HitsBitmap, i)
            const p = boardTilePos('enemy', i)
            const sh = droneShadows.get(`enemy:${i}`)
            let age = enemySpawnAge.get(i)
            if (age === undefined) {
              age = 0
              enemySpawnAge.set(i, 0)
            } else {
              age = Math.min(1, age + dt * 4.5)
              enemySpawnAge.set(i, age)
            }
            const easeOut = 1 - Math.pow(1 - age, 3)

            d.root.visible = true
            d.root.scale.setScalar(0.6 + 0.4 * easeOut)
            if (sh) {
              sh.visible = true
              sh.scale.setScalar(Math.max(0.3, easeOut))
            }
            setDroneDestroyedLook(d, dead)
            if (dead) {
              d.root.position.set(
                p.x,
                THREE.MathUtils.lerp(d.root.position.y, p.y + 0.3, 0.14),
                p.z,
              )
              d.root.rotation.z = THREE.MathUtils.lerp(d.root.rotation.z, -0.42, 0.14)
              d.root.rotation.x = THREE.MathUtils.lerp(d.root.rotation.x, 0.22, 0.14)
            } else {
              const hop = celebrateTimer > 0 && m.lastEvent?.attacker === 1 ? Math.abs(Math.sin(elapsed * 14)) * 0.22 : 0
              d.root.position.set(
                p.x,
                p.y + 0.5 + Math.sin(elapsed * 3.0 + i * 1.1) * 0.06 + hop,
                p.z,
              )
              d.root.rotation.z = Math.sin(elapsed * 2.0 + i) * 0.05
              d.root.rotation.x = 0
              d.root.rotation.y = 0
              for (const r of d.rotors) r.node.rotation.y += dt * 28 * r.dir
            }
          } else {
            enemySpawnAge.delete(i)
            const d = enemyDrones.get(i)
            if (d) d.root.visible = false
            const sh = droneShadows.get(`enemy:${i}`)
            if (sh) sh.visible = false
          }
        }

        // Bot targeting lock-on ring
        if (lockTileRef.current !== null && m.status === 'playing' && m.turn === 1) {
          const lp = boardTilePos('home', lockTileRef.current)
          lockRing.position.set(lp.x, lp.y + 0.13, lp.z)
          lockRing.scale.setScalar(1.0 + Math.sin(elapsed * 22) * 0.18)
          lockRingMat.opacity = 0.9
        } else {
          lockRingMat.opacity = 0
        }

        // Update high-arcing artillery missiles
        for (let i = missiles.length - 1; i >= 0; i -= 1) {
          const ms = missiles[i]!
          ms.age += dt
          const t = Math.min(1, ms.age / ms.duration)
          ms.mesh.position.lerpVectors(ms.start, ms.end, t)
          ms.mesh.position.y += Math.sin(t * Math.PI) * 3.2
          if (t >= 1 && !ms.impacted) {
            ms.impacted = true
            spawnImpact(ms.end, ms.isHit)
            scene.remove(ms.mesh)
            ;(ms.mesh.material as THREE.Material).dispose()
            missiles.splice(i, 1)
          }
        }

        // Update shockwave rings
        for (let i = waveRings.length - 1; i >= 0; i -= 1) {
          const r = waveRings[i]!
          r.age += dt
          const t = Math.min(1, r.age / r.duration)
          r.mesh.scale.setScalar(1 + t * r.maxScale)
          r.mat.opacity = 1 - t
          if (t >= 1) {
            scene.remove(r.mesh)
            r.mat.dispose()
            waveRings.splice(i, 1)
          }
        }

        // Update spark particles
        for (let i = sparks.length - 1; i >= 0; i -= 1) {
          const s = sparks[i]!
          s.age += dt
          const t = Math.min(1, s.age / s.duration)
          s.vel.y -= 10.5 * dt
          s.mesh.position.addScaledVector(s.vel, dt)
          s.mesh.rotation.x += dt * 9
          s.mesh.rotation.y += dt * 7
          s.mesh.scale.setScalar(1 - t * 0.65)
          s.mat.opacity = 1 - t
          if (t >= 1) {
            scene.remove(s.mesh)
            s.mat.dispose()
            sparks.splice(i, 1)
          }
        }

        // Aspect-aware animated free-orbit camera — whole arena is ALWAYS clearly framed!
        const aspect = Math.max(0.35, camera.aspect || 0.5)
        const targetLook = new THREE.Vector3(0, 0.3, 0)
        let basePitch = 0.72 // ~41° heroic 3/4 view
        let baseYaw = 0
        let baseDist = 24

        if (m.status === 'lobby') {
          basePitch = 0.54
          baseYaw = elapsed * 0.2
          baseDist = computeFitDistance(15.0, 16.0, aspect, basePitch)
          targetLook.set(0, -0.4, 0)
        } else if (m.status === 'finished') {
          basePitch = 0.62
          baseYaw = Math.sin(elapsed * 0.32) * 0.45
          baseDist = computeFitDistance(12.2, 16.5, aspect, basePitch)
          targetLook.set(0, 0.35, 0)
        } else if (focus === 'home') {
          basePitch = 0.86
          baseYaw = Math.sin(elapsed * 0.55) * 0.08
          baseDist = computeFitDistance(7.4, 7.6, aspect, basePitch)
          targetLook.set(0, BOARD_Y + 0.1, HOME_BOARD_Z)
        } else if (focus === 'enemy') {
          basePitch = 0.86
          baseYaw = Math.sin(elapsed * 0.55) * 0.08
          baseDist = computeFitDistance(7.4, 7.6, aspect, basePitch)
          targetLook.set(0, BOARD_Y + 0.1, ENEMY_BOARD_Z)
        } else {
          // Whole floating twin-grid Sky Arena!
          basePitch = 0.78
          baseYaw = Math.sin(elapsed * 0.35) * 0.16
          baseDist = computeFitDistance(10.6, 16.4, aspect, basePitch)
          targetLook.set(0, 0.25, 0)
        }

        // Blend smooth user drag-orbit + pinch-zoom + living breathing sway
        smoothYaw = THREE.MathUtils.lerp(smoothYaw, orbitYaw.get(), Math.min(1, dt * 8))
        smoothPitch = THREE.MathUtils.lerp(smoothPitch, orbitPitch.get(), Math.min(1, dt * 8))
        smoothZoom = THREE.MathUtils.lerp(smoothZoom, zoomScale.get(), Math.min(1, dt * 8))

        const finalYaw = baseYaw + smoothYaw
        const finalPitch = THREE.MathUtils.clamp(basePitch + smoothPitch, 0.34, 1.32)
        const breathe = userInteracting.get() > 0 ? 0 : Math.sin(elapsed * 0.9) * 0.45
        const finalDist = Math.max(7.5, baseDist * smoothZoom + breathe)

        const cosP = Math.cos(finalPitch)
        const targetPos = new THREE.Vector3(
          targetLook.x + Math.sin(finalYaw) * cosP * finalDist,
          targetLook.y + Math.sin(finalPitch) * finalDist,
          targetLook.z + Math.cos(finalYaw) * cosP * finalDist,
        )

        camPos.lerp(targetPos, Math.min(1, dt * 5.0))
        camLook.lerp(targetLook, Math.min(1, dt * 5.5))
        camera.position.set(
          camPos.x + (Math.random() - 0.5) * shake,
          camPos.y + (Math.random() - 0.5) * shake,
          camPos.z,
        )
        camera.lookAt(camLook)

        renderer.render(scene, camera)
        gl.endFrameEXP()
        frameRef.current = requestAnimationFrame(loop)
      }

      const startLoop = () => {
        if (!mountedRef.current || !isFocusedRef.current || epochRef.current !== epoch || frameRef.current !== null) {
          return
        }
        lastTime = Date.now()
        loop()
      }
      startLoopRef.current = startLoop
      startLoop()
    } catch (error) {
      console.warn('SkyArena3D init error:', error)
    }
  }

  return (
    <GestureDetector gesture={cameraGesture}>
      <View
        accessibilityLabel="Interactive 3D Drone Defense arena"
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout
          if (width > 0 && height > 0) setViewSize({ width, height })
        }}
        style={{ flex: 1, backgroundColor: isDark ? '#09102C' : '#1D84E3' }}
      >
        <GLView
          msaaSamples={4}
          onContextCreate={(gl) => void handleContextCreate(gl)}
          style={{ flex: 1 }}
        />
        {!ready ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Spinner color={accentColor} size="lg" />
          </View>
        ) : null}
      </View>
    </GestureDetector>
  )
}
