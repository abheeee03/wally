import { Ionicons } from '@expo/vector-icons'
import { useStore } from '@nanostores/react'
import { useAudioPlayer } from 'expo-audio'
import * as Haptics from 'expo-haptics'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import alertSound from '@/assets/sounds/alert.wav'
import celebrateSound from '@/assets/sounds/celebrate.wav'
import chirpSound from '@/assets/sounds/chirp.wav'
import tapSound from '@/assets/sounds/tap.wav'
import wallyCelebratingImg from '@/assets/widget/wally-face-celebrating.png'
import wallyHappyImg from '@/assets/widget/wally-face-happy.png'
import wallyWorriedImg from '@/assets/widget/wally-face-worried.png'
import {
  $battleStats,
  recordMatchResult,
  syncOnchainBattleStats,
} from '@/features/battle/battle-stats-store'
import {
  chooseBotShot,
  clearPlayerDrones,
  computeMatchSummary,
  countBits,
  createMatchState,
  DRONES_PER_SIDE,
  fireShot,
  formatTileCoord,
  hasBit,
  pickRandomRemainingTile,
  placeDronesAndStart,
  randomizePlayerDrones,
  SHOT_CLOCK_SECONDS,
  startPlacement,
  tilesFromBitmap,
  togglePlacementTile,
  type BotDifficulty,
  type DroneDefenseMatch,
  type MatchSummary,
} from '@/features/battle/drone-defense-core'
import {
  $devnetMwaAccount,
  connectDevnetWallet,
  createDevnetMwaSigners,
} from '@/features/battle/onchain/devnet-mwa'
import {
  deployDronesOnlineOnTee,
  fetchOpenOnlineMatches,
  fireShotOnTee,
  hostOnlineMatch,
  joinOnlineMatch,
  pollMatchStateOnTee,
  settleMatchOnChain,
  waitForOnlineChallenger,
  type LiveDevnetMatchSession,
  type OpenOnlineMatch,
  type PendingOnlineHostRoom,
} from '@/features/battle/onchain/magicblock-service'
import { findNewBit, syncMatchFromOnchain } from '@/features/battle/onchain/sync-onchain-match'
import { ArcadeProgressBar } from '@/features/battle/ui/arcade-progress-bar'
import { type GameMode, ModeSelectOverlay } from '@/features/battle/ui/mode-select-overlay'
import { OnlineLobbyCard } from '@/features/battle/ui/online-lobby-card'
import { type CameraFocus, SkyArena3D } from '@/features/battle/ui/sky-arena-3d'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'

const IMPACT_BEAT_MS = 950
const BOT_THINK_MS = 650
const BOT_LOCK_MS = 1250
const OPPO_PLACE_WAIT_MS = 1250

type WallyEmotion = 'happy' | 'celebrating' | 'worried'

function getWallyAvatar(emotion: WallyEmotion) {
  if (emotion === 'celebrating') return wallyCelebratingImg
  if (emotion === 'worried') return wallyWorriedImg
  return wallyHappyImg
}

export interface BattleScreenProps {
  onExit?: () => void
}

function FullScreenLoader() {
  const [loadPct, setLoadPct] = useState(0.14)
  const pulse = useSharedValue(1)

  useEffect(() => {
    const start = Date.now()
    const id = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / 1400)
      const eased = 1 - Math.pow(1 - t, 3)
      setLoadPct(0.14 + eased * 0.78)
      if (t >= 1) clearInterval(id)
    }, 32)
    pulse.set(
      withRepeat(withTiming(1.07, { duration: 680, easing: Easing.inOut(Easing.ease) }), -1, true),
    )
    return () => clearInterval(id)
  }, [pulse])

  const avatarStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }))

  return (
    <Animated.View exiting={FadeOut.duration(360)} style={styles.loaderOverlay}>
      <Animated.View style={[styles.loaderAvatarWrap, avatarStyle]}>
        <Image resizeMode="contain" source={wallyHappyImg} style={styles.loaderAvatar} />
      </Animated.View>
      <Text style={styles.loaderTitle}>DRONE DEFENSE</Text>
      <View style={styles.loaderBarWrap}>
        <ArcadeProgressBar height={22} progress={loadPct} tone="green" />
      </View>
      <Text style={styles.loaderSub}>Loading Sky Arena…</Text>
    </Animated.View>
  )
}

export function BattleScreen({ onExit }: BattleScreenProps) {
  const insets = useSafeAreaInsets()
  const stats = useStore($battleStats)
  const devnetAccount = useStore($devnetMwaAccount)
  const { signMessages: signDevnetMessages, signTransactions: signDevnetTransactions } = useMemo(
    () => createDevnetMwaSigners(),
    [],
  )

  const [match, setMatch] = useState<DroneDefenseMatch>(() => createMatchState('tactical'))
  const [difficulty, setDifficulty] = useState<BotDifficulty>('tactical')
  const [onlineLobbyOpen, setOnlineLobbyOpen] = useState(false)
  const [openRooms, setOpenRooms] = useState<OpenOnlineMatch[]>([])
  const [loadingRooms, setLoadingRooms] = useState(false)
  const [hostingRoom, setHostingRoom] = useState<PendingOnlineHostRoom | null>(null)
  const [lobbyBusyAction, setLobbyBusyAction] = useState<'host' | 'join' | null>(null)
  const [lobbyStatus, setLobbyStatus] = useState<string | null>(null)
  const [lobbyError, setLobbyError] = useState<string | null>(null)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [cameraFocus, setCameraFocus] = useState<CameraFocus>('overview')
  const [lockTargetTile, setLockTargetTile] = useState<number | null>(null)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [waitingForOppo, setWaitingForOppo] = useState(false)
  const [settlementInfo, setSettlementInfo] = useState<{
    status: 'settling' | 'settled' | 'error'
    signature?: string
    error?: string
  } | null>(null)
  const [sceneReady, setSceneReady] = useState(false)
  const [minLoaderDone, setMinLoaderDone] = useState(false)
  const [clockMs, setClockMs] = useState(SHOT_CLOCK_SECONDS * 1000)
  const [dialogue, setDialogue] = useState<string>('Yo ser! Which mode should we play today?')
  const [emotion, setEmotion] = useState<WallyEmotion>('happy')
  const [summary, setSummary] = useState<MatchSummary | null>(null)

  const matchRef = useRef<DroneDefenseMatch>(match)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const recordedStartRef = useRef<number | null>(null)
  const soundEnabledRef = useRef(true)
  const liveModeRef = useRef(false)
  const liveSessionRef = useRef<LiveDevnetMatchSession | null>(null)
  const chainOpInFlightRef = useRef(false)
  const matchRunIdRef = useRef(0)
  const settledMatchIdRef = useRef<bigint | null>(null)
  const cancelHostRef = useRef(false)

  useEffect(() => {
    const id = setTimeout(() => setMinLoaderDone(true), 750)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    matchRef.current = match
  }, [match])

  useEffect(() => {
    soundEnabledRef.current = soundEnabled
  }, [soundEnabled])

  const tapPlayer = useAudioPlayer(tapSound)
  const chirpPlayer = useAudioPlayer(chirpSound)
  const alertPlayer = useAudioPlayer(alertSound)
  const celebratePlayer = useAudioPlayer(celebrateSound)

  const playSfx = useCallback(
    (kind: 'tap' | 'chirp' | 'hit' | 'celebrate') => {
      if (!soundEnabledRef.current) return
      const player =
        kind === 'hit' ? alertPlayer : kind === 'celebrate' ? celebratePlayer : kind === 'chirp' ? chirpPlayer : tapPlayer
      try {
        void player
          .seekTo(0)
          .then(() => player.play())
          .catch(() => {})
      } catch {
        // Ignore muted/headless audio errors
      }
    },
    [alertPlayer, celebratePlayer, chirpPlayer, tapPlayer],
  )

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) clearTimeout(id)
    timersRef.current = []
  }, [])

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id)
      fn()
    }, ms)
    timersRef.current.push(id)
  }, [])

  useEffect(() => clearTimers, [clearTimers])

  // Record finished match into local MMKV stats & settle Devnet Private ER match on L1
  useEffect(() => {
    if (match.status !== 'finished') return
    if (match.startedAt !== null && recordedStartRef.current === match.startedAt) return
    recordedStartRef.current = match.startedAt
    const s = computeMatchSummary(match)
    const activeSession = liveSessionRef.current
    const isLive = liveModeRef.current && activeSession !== null
    const runId = matchRunIdRef.current

    const id = setTimeout(() => {
      setSummary(s)
      if (!isLive) {
        recordMatchResult(s)
      }
      setLockTargetTile(null)
      setCameraFocus('overview')
      setIsTransitioning(false)
      setWaitingForOppo(false)
      setEmotion(s.won ? 'celebrating' : 'worried')
      setDialogue(s.won ? 'GG ser! Sky deck secured.' : 'Tough break… run it back?')
      playSfx(s.won ? 'celebrate' : 'hit')
      void Haptics.notificationAsync(
        s.won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
      ).catch(() => {})

      if (isLive && activeSession && settledMatchIdRef.current !== activeSession.matchId) {
        settledMatchIdRef.current = activeSession.matchId
        setSettlementInfo({ status: 'settling' })
        void settleMatchOnChain({
          session: activeSession,
          signTransactions: signDevnetTransactions,
          onProgress: (msg) => {
            if (matchRunIdRef.current === runId) {
              setDialogue(msg)
            }
          },
        })
          .then(({ commitSignature, playerStats }) => {
            if (matchRunIdRef.current !== runId) return
            if (playerStats) {
              syncOnchainBattleStats(playerStats)
            } else {
              recordMatchResult(s)
            }
            setSettlementInfo({ status: 'settled', signature: commitSignature })
            setDialogue(s.won ? 'GG ser! Settled on Solana Devnet.' : 'Settled on Devnet — run it back?')
          })
          .catch((err) => {
            if (matchRunIdRef.current !== runId) return
            recordMatchResult(s)
            setSettlementInfo({ status: 'error', error: formatError(err) })
          })
      }
    }, 350)
    return () => clearTimeout(id)
  }, [match, playSfx, signDevnetTransactions])

  // 5-second shot clock on player's turn with automatic random tile fire on timeout
  const playerClockRunning =
    match.status === 'playing' && match.turn === 0 && !isTransitioning && !waitingForOppo
  useEffect(() => {
    if (!playerClockRunning) return
    const deadline = match.turnStartedAt + SHOT_CLOCK_SECONDS * 1000
    const interval = setInterval(() => {
      const rem = Math.max(0, deadline - Date.now())
      setClockMs(rem)
      if (rem <= 0) {
        clearInterval(interval)
        const cur = matchRef.current
        if (cur.status !== 'playing' || cur.turn !== 0 || chainOpInFlightRef.current) return
        const autoTile = pickRandomRemainingTile(cur.p1ShotsBitmap)
        if (autoTile === null) return

        const activeSession = liveSessionRef.current
        if (liveModeRef.current && activeSession) {
          const runId = matchRunIdRef.current
          chainOpInFlightRef.current = true
          setIsTransitioning(true)
          setDialogue(`Timer hit! Auto-firing ${formatTileCoord(autoTile)} on TEE…`)
          void fireShotOnTee({ session: activeSession, targetTile: autoTile, isTimeoutAuto: false })
            .then((onchain) => {
              chainOpInFlightRef.current = false
              if (matchRunIdRef.current !== runId) return
              const next = syncMatchFromOnchain(matchRef.current, onchain, activeSession.walletAddress, {
                now: Date.now(),
                isTimeout: true,
              })
              matchRef.current = next
              setMatch(next)
              const hit = next.lastEvent?.isHit ?? false
              setEmotion(hit ? 'celebrating' : 'worried')
              setDialogue(
                hit
                  ? `Timer hit! Auto-fired ${formatTileCoord(autoTile)} — BOOM!`
                  : `Timer hit! Auto-fired ${formatTileCoord(autoTile)} — splash.`,
              )
              playSfx(hit ? 'hit' : 'tap')
              void (hit
                ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
                : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
              ).catch(() => {})
              if (next.status === 'playing') {
                schedule(() => {
                  setIsTransitioning(false)
                }, IMPACT_BEAT_MS)
              } else {
                setIsTransitioning(false)
              }
            })
            .catch((err) => {
              chainOpInFlightRef.current = false
              if (matchRunIdRef.current !== runId) return
              setIsTransitioning(false)
              setEmotion('worried')
              setDialogue(`TEE timeout shot issue: ${formatError(err)}`)
            })
          return
        }

        const next = fireShot(cur, 0, autoTile, { isTimeout: true, now: Date.now() })
        if (next.seq === cur.seq) return
        matchRef.current = next
        setMatch(next)
        const hit = next.lastEvent?.isHit ?? false
        setEmotion(hit ? 'celebrating' : 'worried')
        setDialogue(
          hit
            ? `Timer hit! Auto-fired ${formatTileCoord(autoTile)} — BOOM!`
            : `Timer hit! Auto-fired ${formatTileCoord(autoTile)} — splash.`,
        )
        playSfx(hit ? 'hit' : 'tap')
        void (hit
          ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        ).catch(() => {})
        if (next.status === 'playing') {
          setIsTransitioning(true)
          schedule(() => {
            setIsTransitioning(false)
          }, IMPACT_BEAT_MS)
        }
      }
    }, 50)
    return () => clearInterval(interval)
  }, [match.turnStartedAt, playSfx, playerClockRunning, schedule])

  // Opponent / Bot turn controller (Practice AI offline, or real-time 1v1 PvP polling on Private ER)
  useEffect(() => {
    if (match.status !== 'playing' || match.turn !== 1 || isTransitioning || waitingForOppo) return

    const activeSession = liveSessionRef.current
    if (liveModeRef.current && activeSession && !activeSession.isSolo) {
      const runId = matchRunIdRef.current
      let cancelled = false
      let timeoutSent = false
      setEmotion('happy')
      setDialogue('Waiting for challenger’s strike on Private ER…')

      const interval = setInterval(() => {
        if (cancelled || matchRunIdRef.current !== runId || chainOpInFlightRef.current) return
        void pollMatchStateOnTee(activeSession)
          .then((onchain) => {
            if (!onchain || cancelled || matchRunIdRef.current !== runId) return
            const latest = matchRef.current
            const nextPreview = syncMatchFromOnchain(latest, onchain, activeSession.walletAddress, {
              now: Date.now(),
            })
            const tile = findNewBit(latest.p2ShotsBitmap, nextPreview.p2ShotsBitmap)
            if (tile !== null) {
              clearInterval(interval)
              setLockTargetTile(tile)
              setDialogue(`Incoming strike on ${formatTileCoord(tile)}!`)
              playSfx('chirp')
              schedule(() => {
                if (cancelled || matchRunIdRef.current !== runId) return
                setLockTargetTile(null)
                matchRef.current = nextPreview
                setMatch(nextPreview)
                const hit = nextPreview.lastEvent?.isHit ?? false
                setEmotion(hit ? 'worried' : 'happy')
                setDialogue(
                  hit
                    ? `Oof! Challenger hit ${formatTileCoord(tile)}.`
                    : `Haha, missed ${formatTileCoord(tile)}! Your turn.`,
                )
                playSfx(hit ? 'hit' : 'tap')
                void (hit
                  ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
                  : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
                ).catch(() => {})
                if (nextPreview.status === 'playing') {
                  setIsTransitioning(true)
                  schedule(() => {
                    setIsTransitioning(false)
                    setClockMs(SHOT_CLOCK_SECONDS * 1000)
                    setMatch((prev) =>
                      prev.status === 'playing' && prev.turn === 0
                        ? { ...prev, turnStartedAt: Date.now() }
                        : prev,
                    )
                  }, IMPACT_BEAT_MS)
                }
              }, 420)
              return
            }

            // Auto-advance if challenger's 5s shot clock has expired on ER (>7.5s local elapsed)
            if (!timeoutSent && Date.now() - latest.turnStartedAt > 7500) {
              timeoutSent = true
              chainOpInFlightRef.current = true
              void fireShotOnTee({
                session: activeSession,
                targetTile: 0,
                isTimeoutAuto: true,
                attackerOverride: 'opponent',
              })
                .then(() => {
                  chainOpInFlightRef.current = false
                })
                .catch(() => {
                  chainOpInFlightRef.current = false
                  timeoutSent = false
                })
            }
          })
          .catch(() => {})
      }, 420)

      return () => {
        cancelled = true
        clearInterval(interval)
      }
    }

    const cur = matchRef.current
    const target = chooseBotShot(cur)
    if (target === null) return

    const thinkTimer = setTimeout(() => {
      setEmotion('worried')
      setDialogue('Shh… let’s see where the oppo aims.')
    }, 0)

    const lockTimer = setTimeout(() => {
      setLockTargetTile(target)
      setDialogue(`Heads up! Locked on ${formatTileCoord(target)}!`)
      playSfx('chirp')
    }, BOT_THINK_MS)

    const fireTimer = setTimeout(() => {
      const latest = matchRef.current
      if (latest.status !== 'playing' || latest.turn !== 1) return
      const next = fireShot(latest, 1, target, { now: Date.now() })
      setLockTargetTile(null)
      if (next.seq === latest.seq) return
      matchRef.current = next
      setMatch(next)
      const hit = next.lastEvent?.isHit ?? false
      setEmotion(hit ? 'worried' : 'happy')
      setDialogue(
        hit
          ? `Oof! Oppo got us at ${formatTileCoord(target)}.`
          : `Haha, whiffed on ${formatTileCoord(target)}! Your turn.`,
      )
      playSfx(hit ? 'hit' : 'tap')
      void (hit
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      ).catch(() => {})
      if (next.status === 'playing') {
        setIsTransitioning(true)
        schedule(() => {
          setIsTransitioning(false)
          setClockMs(SHOT_CLOCK_SECONDS * 1000)
          setMatch((prev) =>
            prev.status === 'playing' && prev.turn === 0 ? { ...prev, turnStartedAt: Date.now() } : prev,
          )
        }, IMPACT_BEAT_MS)
      }
    }, BOT_LOCK_MS)

    return () => {
      clearTimeout(thinkTimer)
      clearTimeout(lockTimer)
      clearTimeout(fireTimer)
    }
  }, [isTransitioning, match.status, match.turn, playSfx, schedule, waitingForOppo])

  // In Online 1v1, poll TEE MatchState while waiting for challenger to finish placing their 3 drones
  useEffect(() => {
    const activeSession = liveSessionRef.current
    if (match.status !== 'placing' || !waitingForOppo || !liveModeRef.current || !activeSession || activeSession.isSolo) {
      return
    }
    const runId = matchRunIdRef.current
    let cancelled = false
    const interval = setInterval(() => {
      if (cancelled || matchRunIdRef.current !== runId) return
      void pollMatchStateOnTee(activeSession)
        .then((onchain) => {
          if (!onchain || cancelled || matchRunIdRef.current !== runId) return
          if (onchain.status === 'InProgress') {
            clearInterval(interval)
            const next = syncMatchFromOnchain(matchRef.current, onchain, activeSession.walletAddress, {
              now: Date.now(),
            })
            matchRef.current = next
            setMatch(next)
            setWaitingForOppo(false)
            setClockMs(SHOT_CLOCK_SECONDS * 1000)
            setIsTransitioning(false)
            setEmotion('celebrating')
            setDialogue(
              next.turn === 0
                ? 'Both squads locked! Tap any red pad to strike first!'
                : 'Both squads locked! Challenger strikes first!',
            )
            playSfx('celebrate')
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
          }
        })
        .catch(() => {})
    }, 450)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [match.status, playSfx, waitingForOppo])

  const startPlacementWithMode = useCallback(
    (mode: BotDifficulty) => {
      clearTimers()
      matchRunIdRef.current += 1
      recordedStartRef.current = null
      settledMatchIdRef.current = null
      liveSessionRef.current = null
      liveModeRef.current = false
      chainOpInFlightRef.current = false

      setDifficulty(mode)
      setSummary(null)
      setSettlementInfo(null)
      setLockTargetTile(null)
      setWaitingForOppo(false)
      setIsTransitioning(false)
      setCameraFocus('home')
      setEmotion('happy')
      setDialogue('Yo, which areas should we deploy our drones, ser?')
      setMatch(startPlacement(mode))
      playSfx('chirp')
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
    },
    [clearTimers, playSfx],
  )

  const enterOnlineMatchPlacement = useCallback(
    (session: LiveDevnetMatchSession) => {
      clearTimers()
      matchRunIdRef.current += 1
      recordedStartRef.current = null
      settledMatchIdRef.current = null
      liveSessionRef.current = session
      liveModeRef.current = true
      chainOpInFlightRef.current = false
      cancelHostRef.current = true

      setOnlineLobbyOpen(false)
      setHostingRoom(null)
      setLobbyBusyAction(null)
      setLobbyStatus(null)
      setLobbyError(null)
      setDifficulty('tactical')
      setSummary(null)
      setSettlementInfo(null)
      setLockTargetTile(null)
      setWaitingForOppo(false)
      setIsTransitioning(false)
      setCameraFocus('home')
      setEmotion('celebrating')
      setDialogue('1v1 Private ER ready! Tap 3 blue pads to deploy, ser.')
      setMatch({ ...startPlacement('tactical'), isSolo: false })
      playSfx('celebrate')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    },
    [clearTimers, playSfx],
  )

  const refreshOpenRooms = useCallback(() => {
    setLoadingRooms(true)
    setLobbyError(null)
    void fetchOpenOnlineMatches(devnetAccount?.address)
      .then((rooms) => {
        setOpenRooms(rooms)
        setLoadingRooms(false)
      })
      .catch((err) => {
        setLoadingRooms(false)
        setLobbyError(formatError(err))
      })
  }, [devnetAccount?.address])

  const handleSelectGameMode = useCallback(
    (mode: GameMode) => {
      if (mode === 'practice') {
        startPlacementWithMode('tactical')
        return
      }
      setOnlineLobbyOpen(true)
      setHostingRoom(null)
      setLobbyBusyAction(null)
      setLobbyStatus(null)
      setLobbyError(null)
      if (devnetAccount?.address) {
        refreshOpenRooms()
      }
    },
    [devnetAccount?.address, refreshOpenRooms, startPlacementWithMode],
  )

  const handleHostOnlineRoom = useCallback(() => {
    if (!devnetAccount) return
    cancelHostRef.current = false
    setLobbyBusyAction('host')
    setLobbyError(null)
    setLobbyStatus('Authenticating with MagicBlock TEE…')

    void hostOnlineMatch({
      walletAddress: devnetAccount.address,
      walletSigners: { signTransactions: signDevnetTransactions, signMessages: signDevnetMessages },
      onProgress: (msg) => setLobbyStatus(msg),
    })
      .then((room) => {
        if (cancelHostRef.current) return
        setHostingRoom(room)
        setLobbyBusyAction(null)
        setLobbyStatus('Waiting for challenger to join on Devnet…')
        return waitForOnlineChallenger({
          room,
          isCancelled: () => cancelHostRef.current,
          onProgress: (msg) => setLobbyStatus(msg),
        })
      })
      .then((session) => {
        if (session && !cancelHostRef.current) {
          enterOnlineMatchPlacement(session)
        }
      })
      .catch((err) => {
        if (cancelHostRef.current) return
        setHostingRoom(null)
        setLobbyBusyAction(null)
        setLobbyStatus(null)
        setLobbyError(formatError(err))
      })
  }, [devnetAccount, enterOnlineMatchPlacement, signDevnetMessages, signDevnetTransactions])

  const handleJoinOnlineRoom = useCallback(
    (matchId: bigint) => {
      if (!devnetAccount) return
      setLobbyBusyAction('join')
      setLobbyError(null)
      setLobbyStatus('Checking Devnet room…')

      void joinOnlineMatch({
        matchId,
        walletAddress: devnetAccount.address,
        walletSigners: { signTransactions: signDevnetTransactions, signMessages: signDevnetMessages },
        onProgress: (msg) => setLobbyStatus(msg),
      })
        .then((session) => {
          enterOnlineMatchPlacement(session)
        })
        .catch((err) => {
          setLobbyBusyAction(null)
          setLobbyStatus(null)
          setLobbyError(formatError(err))
        })
    },
    [devnetAccount, enterOnlineMatchPlacement, signDevnetMessages, signDevnetTransactions],
  )

  const returnToModeSelect = useCallback(() => {
    clearTimers()
    matchRunIdRef.current += 1
    recordedStartRef.current = null
    settledMatchIdRef.current = null
    liveSessionRef.current = null
    liveModeRef.current = false
    chainOpInFlightRef.current = false
    setSummary(null)
    setSettlementInfo(null)
    setLockTargetTile(null)
    setWaitingForOppo(false)
    setIsTransitioning(false)
    setCameraFocus('overview')
    setEmotion('happy')
    setDialogue('Yo ser! Which mode should we play today?')
    setMatch(createMatchState(difficulty))
    playSfx('tap')
  }, [clearTimers, difficulty, playSfx])

  const updatePlacementDialogue = useCallback((count: number) => {
    setEmotion(count === DRONES_PER_SIDE ? 'celebrating' : 'happy')
    if (count === 0) setDialogue('Yo, which areas should we deploy our drones, ser?')
    else if (count === 1) setDialogue('Clean spot! Two more pads to lock.')
    else if (count === 2) setDialogue('One last drone — make it sneaky!')
    else setDialogue('Squad locked! Ready to deploy, ser.')
  }, [])

  const handleTap3DTile = useCallback(
    (board: 'home' | 'enemy', tile: number) => {
      const cur = matchRef.current
      if (cur.status === 'placing' && board === 'home' && !waitingForOppo) {
        const next = togglePlacementTile(cur, tile)
        if (next.p1DronesBitmap !== cur.p1DronesBitmap) {
          matchRef.current = next
          setMatch(next)
          updatePlacementDialogue(countBits(next.p1DronesBitmap))
          playSfx('tap')
          void Haptics.selectionAsync().catch(() => {})
        }
        return
      }
      if (
        cur.status === 'playing' &&
        board === 'enemy' &&
        cur.turn === 0 &&
        !isTransitioning &&
        !waitingForOppo &&
        !chainOpInFlightRef.current &&
        !hasBit(cur.p1ShotsBitmap, tile)
      ) {
        const activeSession = liveSessionRef.current
        if (liveModeRef.current && activeSession) {
          const runId = matchRunIdRef.current
          chainOpInFlightRef.current = true
          setIsTransitioning(true)
          setDialogue(`Firing ${formatTileCoord(tile)} on Private ER…`)
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})

          void fireShotOnTee({ session: activeSession, targetTile: tile })
            .then((onchain) => {
              chainOpInFlightRef.current = false
              if (matchRunIdRef.current !== runId) return
              const next = syncMatchFromOnchain(matchRef.current, onchain, activeSession.walletAddress, {
                now: Date.now(),
              })
              matchRef.current = next
              setMatch(next)
              const hit = next.lastEvent?.isHit ?? false
              setEmotion(hit ? 'celebrating' : 'happy')
              setDialogue(
                hit
                  ? `BOOM! Direct hit on ${formatTileCoord(tile)}!`
                  : `Splash at ${formatTileCoord(tile)}. Try another!`,
              )
              playSfx(hit ? 'hit' : 'tap')
              void (hit
                ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
                : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
              ).catch(() => {})
              if (next.status === 'playing') {
                schedule(() => {
                  setIsTransitioning(false)
                }, IMPACT_BEAT_MS)
              } else {
                setIsTransitioning(false)
              }
            })
            .catch((err) => {
              chainOpInFlightRef.current = false
              if (matchRunIdRef.current !== runId) return
              setIsTransitioning(false)
              setEmotion('worried')
              setDialogue(`ER shot failed: ${formatError(err)}`)
            })
          return
        }

        const next = fireShot(cur, 0, tile, { now: Date.now() })
        if (next.seq === cur.seq) return
        matchRef.current = next
        setMatch(next)
        const hit = next.lastEvent?.isHit ?? false
        setEmotion(hit ? 'celebrating' : 'happy')
        setDialogue(
          hit
            ? `BOOM! Direct hit on ${formatTileCoord(tile)}!`
            : `Splash at ${formatTileCoord(tile)}. Try another!`,
        )
        playSfx(hit ? 'hit' : 'tap')
        void (hit
          ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        ).catch(() => {})
        if (next.status === 'playing') {
          setIsTransitioning(true)
          schedule(() => {
            setIsTransitioning(false)
          }, IMPACT_BEAT_MS)
        }
      }
    },
    [isTransitioning, playSfx, schedule, updatePlacementDialogue, waitingForOppo],
  )

  const handleDeploy = useCallback(() => {
    const cur = matchRef.current
    if (countBits(cur.p1DronesBitmap) !== DRONES_PER_SIDE || waitingForOppo || chainOpInFlightRef.current) {
      return
    }
    clearTimers()

    const activeSession = liveSessionRef.current
    if (liveModeRef.current && activeSession && !activeSession.isSolo) {
      const tiles = tilesFromBitmap(cur.p1DronesBitmap)
      if (tiles.length !== DRONES_PER_SIDE) return
      const runId = matchRunIdRef.current
      chainOpInFlightRef.current = true
      setWaitingForOppo(true)
      setEmotion('happy')
      setCameraFocus('overview')
      setDialogue('Locking your drones on Private ER…')
      playSfx('chirp')
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})

      void deployDronesOnlineOnTee({
        session: activeSession,
        tiles: [tiles[0]!, tiles[1]!, tiles[2]!],
        onProgress: (msg) => {
          if (matchRunIdRef.current === runId) {
            setDialogue(msg)
          }
        },
      })
        .then((onchain) => {
          chainOpInFlightRef.current = false
          if (matchRunIdRef.current !== runId) return
          const next = syncMatchFromOnchain(matchRef.current, onchain, activeSession.walletAddress, {
            now: Date.now(),
          })
          matchRef.current = next
          setMatch(next)
          if (next.status === 'playing') {
            setWaitingForOppo(false)
            setClockMs(SHOT_CLOCK_SECONDS * 1000)
            setIsTransitioning(false)
            setEmotion('celebrating')
            setDialogue(
              next.turn === 0
                ? 'Both squads locked! Tap any red pad to strike!'
                : 'Both squads locked! Challenger strikes first!',
            )
            playSfx('celebrate')
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
          } else {
            // Online 1v1: placed first — keep waitingForOppo=true so the polling effect waits for challenger
            setEmotion('happy')
            setDialogue('Drones locked on Private ER! Waiting for challenger…')
          }
        })
        .catch((err) => {
          chainOpInFlightRef.current = false
          if (matchRunIdRef.current !== runId) return
          setWaitingForOppo(false)
          setCameraFocus('home')
          setEmotion('worried')
          setDialogue(`TEE deploy issue: ${formatError(err)}`)
        })
      return
    }

    setWaitingForOppo(true)
    setEmotion('happy')
    setDialogue('Hmm, let’s wait for the oppo to select his areas…')
    setCameraFocus('overview')
    playSfx('chirp')
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})

    schedule(() => {
      const latest = matchRef.current
      if (latest.status !== 'placing') return
      const next = placeDronesAndStart(latest, { now: Date.now(), firstTurn: 0 })
      matchRef.current = next
      setMatch(next)
      setWaitingForOppo(false)
      setClockMs(SHOT_CLOCK_SECONDS * 1000)
      setIsTransitioning(false)
      setEmotion('celebrating')
      setDialogue('Oppo is in! Tap any red pad to strike first!')
      playSfx('celebrate')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    }, OPPO_PLACE_WAIT_MS)
  }, [clearTimers, playSfx, schedule, waitingForOppo])

  const placedCount = countBits(match.p1DronesBitmap)
  const playerAlive = DRONES_PER_SIDE - match.p2HitsCount
  const enemyAlive = DRONES_PER_SIDE - match.p1HitsCount
  const displayClockMs = playerClockRunning ? clockMs : SHOT_CLOCK_SECONDS * 1000
  const clockRatio = Math.max(0, Math.min(1, displayClockMs / (SHOT_CLOCK_SECONDS * 1000)))
  const clockColor = clockRatio > 0.5 ? '#00E67E' : clockRatio > 0.25 ? '#FBBF24' : '#FF4D6A'
  const showLoader = !(sceneReady && minLoaderDone)

  return (
    <View style={styles.root}>
      {/* Full-Screen 3D Sky Island Twin-Grid Arena */}
      <SkyArena3D
        cameraFocus={cameraFocus}
        lockTargetTile={lockTargetTile}
        match={match}
        onSceneReady={() => setSceneReady(true)}
        onTapTile={handleTap3DTile}
      />

      {/* MODE SELECT (LOBBY) — Practice vs Online Multiplayer */}
      {!showLoader && match.status === 'lobby' && !onlineLobbyOpen ? (
        <ModeSelectOverlay
          onClose={onExit}
          onSelectMode={handleSelectGameMode}
          wins={stats.wins}
          xp={stats.xp}
        />
      ) : null}

      {/* ONLINE 1v1 MULTIPLAYER LOBBY */}
      {!showLoader && match.status === 'lobby' && onlineLobbyOpen ? (
        <OnlineLobbyCard
          busyAction={lobbyBusyAction}
          errorMessage={lobbyError}
          hostingRoom={hostingRoom}
          loadingRooms={loadingRooms}
          onBack={() => {
            cancelHostRef.current = true
            setOnlineLobbyOpen(false)
          }}
          onCancelHost={() => {
            cancelHostRef.current = true
            setHostingRoom(null)
            setLobbyBusyAction(null)
            setLobbyStatus(null)
          }}
          onConnectWallet={() => {
            void connectDevnetWallet()
              .then(() => refreshOpenRooms())
              .catch((err) => setLobbyError(formatError(err)))
          }}
          onHostRoom={handleHostOnlineRoom}
          onJoinRoom={handleJoinOnlineRoom}
          onRefreshRooms={refreshOpenRooms}
          openRooms={openRooms}
          statusMessage={lobbyStatus}
          walletAddress={devnetAccount?.address ?? null}
          walletConnected={Boolean(devnetAccount)}
        />
      ) : null}

      {/* PLACEMENT + WAITING FOR OPPO */}
      {!showLoader && match.status === 'placing' ? (
        <View pointerEvents="box-none" style={[styles.overlay, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom + 14, 24) }]}>
          <View style={styles.topRow}>
            <Pressable onPress={returnToModeSelect} style={styles.iconCircle}>
              <Ionicons color="#FFFFFF" name="chevron-back" size={20} />
            </Pressable>
            <View style={[styles.countPill, placedCount === DRONES_PER_SIDE && { borderColor: '#22C55E' }]}>
              <Text style={styles.countText}>{`${placedCount}/${DRONES_PER_SIDE}`}</Text>
            </View>
            <Pressable onPress={() => setSoundEnabled((v) => !v)} style={styles.iconCircle}>
              <Ionicons color="#FFFFFF" name={soundEnabled ? 'volume-high' : 'volume-mute'} size={18} />
            </Pressable>
          </View>

          {/* Wally Companion Bubble */}
          <View pointerEvents="none" style={styles.companionRow}>
            <View style={styles.companionAvatar}>
              <Image resizeMode="contain" source={getWallyAvatar(emotion)} style={styles.companionImg} />
            </View>
            <View style={styles.companionBubble}>
              <Text style={styles.companionText}>{dialogue}</Text>
            </View>
          </View>

          <View style={{ flex: 1 }} />

          {!waitingForOppo ? (
            <View style={styles.footer}>
              <View style={styles.placeActions}>
                <Pressable
                  onPress={() => {
                    const next = randomizePlayerDrones(matchRef.current)
                    matchRef.current = next
                    setMatch(next)
                    updatePlacementDialogue(countBits(next.p1DronesBitmap))
                    playSfx('chirp')
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
                  }}
                  style={styles.secondaryBtn}
                >
                  <Ionicons color="#FFFFFF" name="shuffle" size={16} />
                  <Text style={styles.secondaryText}>Random</Text>
                </Pressable>
                <Pressable
                  disabled={placedCount === 0}
                  onPress={() => {
                    const next = clearPlayerDrones(matchRef.current)
                    matchRef.current = next
                    setMatch(next)
                    updatePlacementDialogue(0)
                    playSfx('tap')
                  }}
                  style={[styles.secondaryBtn, placedCount === 0 && { opacity: 0.45 }]}
                >
                  <Ionicons color="#FFFFFF" name="trash-outline" size={16} />
                  <Text style={styles.secondaryText}>Clear</Text>
                </Pressable>
              </View>

              <Pressable
                disabled={placedCount !== DRONES_PER_SIDE}
                onPress={handleDeploy}
                style={({ pressed }) => [
                  styles.playBtn,
                  placedCount !== DRONES_PER_SIDE && { opacity: 0.42 },
                  { transform: [{ scale: pressed && placedCount === DRONES_PER_SIDE ? 0.96 : 1 }] },
                ]}
              >
                <Ionicons color="#082F49" name="rocket" size={20} />
                <Text style={styles.playBtnText}>Deploy Drones</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* COMBAT */}
      {!showLoader && match.status === 'playing' ? (
        <View pointerEvents="box-none" style={[styles.overlay, { paddingTop: insets.top + 10, paddingBottom: Math.max(insets.bottom + 14, 22) }]}>
          <View style={styles.hudCard}>
            <View style={styles.scoreRow}>
              <View style={styles.teamSide}>
                <Text style={[styles.teamLabel, { color: '#38E8FF' }]}>YOU</Text>
                <View style={styles.pipRow}>
                  {Array.from({ length: DRONES_PER_SIDE }, (_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.pip,
                        { backgroundColor: i < playerAlive ? '#38E8FF' : 'rgba(255,255,255,0.16)' },
                      ]}
                    />
                  ))}
                </View>
              </View>

              <View style={styles.clockBox}>
                <Text style={[styles.clockVal, { color: match.turn === 0 ? clockColor : '#FF6B81' }]}>
                  {match.turn === 0 ? `${(displayClockMs / 1000).toFixed(1)}s` : match.isSolo ? 'BOT' : 'PVP'}
                </Text>
                <Text style={styles.clockSub}>
                  {match.turn === 0
                    ? 'YOUR TURN'
                    : lockTargetTile !== null
                      ? 'FIRING'
                      : match.isSolo
                        ? 'CHOOSING'
                        : 'OPPO TURN'}
                </Text>
              </View>

              <View style={[styles.teamSide, { alignItems: 'flex-end' }]}>
                <Text style={[styles.teamLabel, { color: '#FF4D6A' }]}>{`OPPO · ${enemyAlive}`}</Text>
                <View style={styles.pipRow}>
                  {Array.from({ length: DRONES_PER_SIDE }, (_, i) => (
                    <View
                      key={i}
                      style={[
                        styles.pip,
                        { backgroundColor: i < enemyAlive ? '#FF4D6A' : 'rgba(255,255,255,0.16)' },
                      ]}
                    />
                  ))}
                </View>
              </View>
            </View>

            <View style={{ paddingHorizontal: 6, paddingTop: 2, paddingBottom: 4 }}>
              <ArcadeProgressBar
                dimmed={match.turn !== 0}
                height={18}
                progress={match.turn === 0 ? clockRatio : 1}
                tone={match.turn !== 0 ? 'red' : clockRatio > 0.5 ? 'green' : clockRatio > 0.25 ? 'amber' : 'red'}
              />
            </View>
          </View>

          {/* Wally Live Companion Reaction */}
          <View pointerEvents="none" style={styles.companionRow}>
            <View style={styles.companionAvatar}>
              <Image resizeMode="contain" source={getWallyAvatar(emotion)} style={styles.companionImg} />
            </View>
            <View style={styles.companionBubble}>
              <Text style={styles.companionText}>{dialogue}</Text>
            </View>
          </View>

          <View style={{ flex: 1 }} />

          <View style={styles.bottomHudRow}>
            <Pressable onPress={onExit ?? returnToModeSelect} style={styles.iconCircle}>
              <Ionicons color="#FFFFFF" name="close" size={18} />
            </Pressable>

            <View style={styles.camSwitch}>
              {(
                [
                  { id: 'home', label: 'HOME' },
                  { id: 'enemy', label: 'OPPO' },
                  { id: 'overview', label: 'ALL' },
                ] as const
              ).map((c) => {
                const active = cameraFocus === c.id
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      setCameraFocus(c.id)
                      playSfx('tap')
                    }}
                    style={[styles.camBtn, active && styles.camBtnActive]}
                  >
                    <Text style={[styles.camText, active && styles.camTextActive]}>{c.label}</Text>
                  </Pressable>
                )
              })}
            </View>

            <Pressable onPress={() => setSoundEnabled((v) => !v)} style={styles.iconCircle}>
              <Ionicons color="#FFFFFF" name={soundEnabled ? 'volume-high' : 'volume-mute'} size={18} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* FINISHED */}
      {!showLoader && match.status === 'finished' ? (
        <View pointerEvents="box-none" style={[styles.overlay, { paddingTop: insets.top + 20, paddingBottom: Math.max(insets.bottom + 14, 26) }]}>
          <View style={styles.resultHeader}>
            <Image
              resizeMode="contain"
              source={match.winner === 0 ? wallyCelebratingImg : wallyWorriedImg}
              style={styles.resultAvatar}
            />
            <Text style={styles.resultTitle}>{match.winner === 0 ? 'VICTORY!' : 'DEFEAT'}</Text>
            <Text style={styles.resultDialogue}>{dialogue}</Text>
          </View>

          <View style={{ flex: 1 }} />

          <View style={styles.footer}>
            {settlementInfo ? (
              <View style={styles.settlementBadge}>
                {settlementInfo.status === 'settling' ? (
                  <ActivityIndicator color="#38E8FF" size="small" />
                ) : (
                  <Ionicons
                    color={settlementInfo.status === 'settled' ? '#22C55E' : '#FBBF24'}
                    name={settlementInfo.status === 'settled' ? 'checkmark-circle' : 'alert-circle'}
                    size={16}
                  />
                )}
                <Text style={styles.settlementText}>
                  {settlementInfo.status === 'settling'
                    ? 'Settling match to Solana Devnet…'
                    : settlementInfo.status === 'settled'
                      ? `Settled on Devnet · ${ellipsify(settlementInfo.signature ?? '', 6)}`
                      : `Local saved · ${settlementInfo.error ?? 'Settlement skipped'}`}
                </Text>
              </View>
            ) : null}

            {summary ? (
              <View style={styles.resultStatsBar}>
                <View style={styles.resultCell}>
                  <Text style={styles.resultVal}>{`+${summary.xpEarned}`}</Text>
                  <Text style={styles.resultLbl}>XP</Text>
                </View>
                <View style={styles.resultCell}>
                  <Text style={styles.resultVal}>{`${summary.accuracyPct}%`}</Text>
                  <Text style={styles.resultLbl}>AIM</Text>
                </View>
                <View style={styles.resultCell}>
                  <Text style={styles.resultVal}>{`${Math.max(1, Math.round(summary.durationMs / 1000))}s`}</Text>
                  <Text style={styles.resultLbl}>TIME</Text>
                </View>
                <View style={styles.resultCell}>
                  <Text style={[styles.resultVal, { color: '#38E8FF' }]}>{stats.currentStreak}</Text>
                  <Text style={styles.resultLbl}>STREAK</Text>
                </View>
              </View>
            ) : null}

            <View style={styles.resultBtns}>
              <Pressable
                onPress={() => {
                  if (match.isSolo) {
                    startPlacementWithMode(difficulty)
                  } else {
                    returnToModeSelect()
                    setOnlineLobbyOpen(true)
                    if (devnetAccount?.address) refreshOpenRooms()
                  }
                }}
                style={({ pressed }) => [styles.playBtn, { flex: 1, transform: [{ scale: pressed ? 0.96 : 1 }] }]}
              >
                <Ionicons color="#082F49" name="refresh" size={20} />
                <Text style={styles.playBtnText}>{match.isSolo ? 'Rematch' : 'Play Again'}</Text>
              </Pressable>
              <Pressable onPress={onExit ?? returnToModeSelect} style={styles.menuBtn}>
                <Text style={styles.secondaryText}>Done</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* FULL-SCREEN LOADER */}
      {showLoader ? <FullScreenLoader /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    paddingHorizontal: 16,
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#0A1228',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  loaderAvatarWrap: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(56, 232, 255, 0.14)',
    borderWidth: 2,
    borderColor: 'rgba(56, 232, 255, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderAvatar: {
    width: 92,
    height: 92,
  },
  loaderTitle: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 26,
    letterSpacing: 2,
  },
  loaderBarWrap: {
    width: 248,
    paddingVertical: 6,
  },
  loaderSub: {
    color: '#94A3B8',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10, 18, 36, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  countPill: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 18, 36, 0.68)',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 232, 255, 0.5)',
  },
  countText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    letterSpacing: 1,
  },
  wallyModeCard: {
    borderRadius: 26,
    padding: 16,
    gap: 14,
    backgroundColor: 'rgba(10, 18, 36, 0.82)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  wallyGreetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  wallyAvatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(56, 232, 255, 0.14)',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 232, 255, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wallyAvatarImg: {
    width: 58,
    height: 58,
  },
  speechBubble: {
    flex: 1,
    gap: 2,
  },
  wallyName: {
    color: '#38E8FF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12,
    letterSpacing: 0.6,
  },
  speechText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_700Bold',
    fontSize: 17,
    lineHeight: 22,
  },
  modeBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modeSelectBtn: {
    flex: 1,
    height: 54,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modeSelectCasual: {
    backgroundColor: '#38E8FF',
  },
  modeSelectTactical: {
    backgroundColor: '#FF4D6A',
  },
  modeSelectPrimaryText: {
    color: '#082F49',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
  },
  modeSelectSecondaryText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
  },
  companionRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  companionAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(10, 18, 36, 0.78)',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 232, 255, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  companionImg: {
    width: 38,
    height: 38,
  },
  companionBubble: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    backgroundColor: 'rgba(10, 18, 36, 0.76)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  companionText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    lineHeight: 18,
  },
  footer: {
    gap: 10,
    alignItems: 'center',
  },
  placeActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  secondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(10, 18, 36, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  secondaryText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    height: 52,
    borderRadius: 26,
    backgroundColor: '#38E8FF',
  },
  playBtnText: {
    color: '#082F49',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
  },
  hudCard: {
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: 'rgba(10, 18, 36, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  teamSide: {
    flex: 1,
    gap: 5,
  },
  teamLabel: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.8,
  },
  pipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  pip: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  clockBox: {
    alignItems: 'center',
    minWidth: 88,
  },
  clockVal: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 19,
    lineHeight: 22,
  },
  clockSub: {
    color: '#CBD5E1',
    fontFamily: 'Manrope_700Bold',
    fontSize: 9,
    letterSpacing: 0.8,
  },
  clockTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  clockFill: {
    height: '100%',
    borderRadius: 3,
  },
  bottomHudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  camSwitch: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 18, 36, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  camBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  camBtnActive: {
    backgroundColor: '#38E8FF',
  },
  camText: {
    color: '#CBD5E1',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10,
    letterSpacing: 0.8,
  },
  camTextActive: {
    color: '#082F49',
  },
  resultHeader: {
    alignItems: 'center',
    gap: 6,
  },
  resultAvatar: {
    width: 82,
    height: 82,
  },
  resultTitle: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 40,
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.48)',
    textShadowRadius: 10,
  },
  resultDialogue: {
    color: '#E2E8F0',
    fontFamily: 'Manrope_700Bold',
    fontSize: 14,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 6,
  },
  resultStatsBar: {
    flexDirection: 'row',
    width: '100%',
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(10, 18, 36, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  resultCell: {
    flex: 1,
    alignItems: 'center',
  },
  resultVal: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 19,
  },
  resultLbl: {
    color: '#94A3B8',
    fontFamily: 'Manrope_700Bold',
    fontSize: 9,
    letterSpacing: 0.8,
    marginTop: 2,
  },
  resultBtns: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  menuBtn: {
    height: 52,
    paddingHorizontal: 22,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10, 18, 36, 0.74)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  chainStatusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: 'rgba(10, 18, 36, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(56, 232, 255, 0.4)',
  },
  chainStatusText: {
    color: '#E2E8F0',
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
  },
  chainErrorBox: {
    width: '100%',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(127, 29, 29, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.5)',
  },
  chainErrorText: {
    color: '#FEE2E2',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    textAlign: 'center',
  },
  settlementBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 18, 36, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(56, 232, 255, 0.3)',
  },
  settlementText: {
    color: '#E2E8F0',
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
  },
})
