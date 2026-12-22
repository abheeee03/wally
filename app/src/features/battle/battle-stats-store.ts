import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

import type { MatchSummary } from '@/features/battle/drone-defense-core'
import type { DecodedWallyPlayer } from '@/features/battle/onchain/program-client'

/**
 * Local offline mirror of plan.md's persistent `WallyPlayer` account.
 * Zero RPC or network calls — persisted strictly in MMKV on device.
 */
export interface LocalWallyPlayerStats {
  xp: number
  wins: number
  losses: number
  currentStreak: number
  bestStreak: number
  dronesDestroyed: number
  matchesPlayed: number
}

const DEFAULT_STATS: LocalWallyPlayerStats = {
  xp: 0,
  wins: 0,
  losses: 0,
  currentStreak: 0,
  bestStreak: 0,
  dronesDestroyed: 0,
  matchesPlayed: 0,
}

const STORAGE_KEY = 'wally:drone-defense:player:v3'
const storage = createMMKV({ id: 'wally' })

function readInitialStats(): LocalWallyPlayerStats {
  try {
    const raw = storage.getString(STORAGE_KEY)
    if (!raw) return DEFAULT_STATS
    const parsed = JSON.parse(raw) as Partial<LocalWallyPlayerStats>
    return {
      xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? parsed.xp : 0,
      wins: typeof parsed.wins === 'number' && Number.isFinite(parsed.wins) ? parsed.wins : 0,
      losses: typeof parsed.losses === 'number' && Number.isFinite(parsed.losses) ? parsed.losses : 0,
      currentStreak:
        typeof parsed.currentStreak === 'number' && Number.isFinite(parsed.currentStreak) ? parsed.currentStreak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak) ? parsed.bestStreak : 0,
      dronesDestroyed:
        typeof parsed.dronesDestroyed === 'number' && Number.isFinite(parsed.dronesDestroyed)
          ? parsed.dronesDestroyed
          : 0,
      matchesPlayed:
        typeof parsed.matchesPlayed === 'number' && Number.isFinite(parsed.matchesPlayed) ? parsed.matchesPlayed : 0,
    }
  } catch {
    return DEFAULT_STATS
  }
}

function persistStats(stats: LocalWallyPlayerStats): void {
  try {
    storage.set(STORAGE_KEY, JSON.stringify(stats))
  } catch {
    // Ignore storage write errors
  }
}

export const $battleStats = atom<LocalWallyPlayerStats>(readInitialStats())

export function syncOnchainBattleStats(onchain: DecodedWallyPlayer): LocalWallyPlayerStats {
  const next: LocalWallyPlayerStats = {
    xp: onchain.xp,
    wins: onchain.wins,
    losses: onchain.losses,
    currentStreak: onchain.currentStreak,
    bestStreak: onchain.bestStreak,
    dronesDestroyed: onchain.dronesDestroyed,
    matchesPlayed: onchain.matchesPlayed,
  }
  $battleStats.set(next)
  persistStats(next)
  return next
}

export function recordMatchResult(summary: MatchSummary): LocalWallyPlayerStats {
  const prev = $battleStats.get()
  const nextStreak = summary.won ? prev.currentStreak + 1 : 0
  const next: LocalWallyPlayerStats = {
    xp: prev.xp + summary.xpEarned,
    wins: prev.wins + (summary.won ? 1 : 0),
    losses: prev.losses + (summary.won ? 0 : 1),
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    dronesDestroyed: prev.dronesDestroyed + summary.dronesDestroyed,
    matchesPlayed: prev.matchesPlayed + 1,
  }
  $battleStats.set(next)
  persistStats(next)
  return next
}

export function resetBattleStats(): void {
  $battleStats.set(DEFAULT_STATS)
  persistStats(DEFAULT_STATS)
}

export function computeBattleRank(xp: number): string {
  if (xp >= 1500) return 'Sky Legend'
  if (xp >= 900) return 'Ace Pilot'
  if (xp >= 450) return 'Vanguard'
  if (xp >= 180) return 'Scout'
  return 'Cadet'
}
