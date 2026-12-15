import AsyncStorage from '@react-native-async-storage/async-storage'

import type { WallyMood } from '@/features/caretaker/types'

export const DIALOGUE_MEMORY_STORAGE_KEY = '@wally/dialogue_memory_v1'

export interface WallyLine {
  headline: string
  subtext: string
}

export type FearGreedBand =
  | 'extremeFear' // 0 - 24
  | 'fear' // 25 - 44
  | 'neutral' // 45 - 55
  | 'greed' // 56 - 74
  | 'extremeGreed' // 75 - 100

export type WallyExpression = 'roast' | 'concerned' | 'hyped' | 'shocked' | 'chill'

export interface WallyDialogueContext {
  healthScore: number
  prevHealthScore?: number
  worstThinPool?: { symbol: string; liquidityUsd: number }
  worstDrawdown?: { symbol: string; pnlPct: number }
  topConcentration?: { symbol: string; sharePct: number }
  topBagMover?: { symbol: string; change24h: number; symbolName?: string }
  topTrending?: { symbol: string; change24h: number; liquidityUsd?: number }
  hotTrendingCount: number
  deadDustCount: number
  salvageDustCount: number
  reclaimableSol: number
  reclaimableCount: number
  fearGreed: number
  checkedInToday: boolean
  hourOfDay: number
  hoursSinceLastOpen?: number
  opensLast10Min: number
  newTopSymbol?: string
  userName?: string
  isSeekerVerified: boolean
  isDemoMode: boolean
}

export type WallyDialogueTrigger = 'tap' | 'tap_spam' | 'shake' | 'tilt' | 'sweep_done'

export interface WallyMessage {
  ruleId: string
  lines: string[]
  expression: WallyExpression
  sfx?: 'tap' | 'chirp' | 'celebrate' | 'alert'
  suggestedAction?: 'brief_me' | 'reclaim' | 'portfolio' | 'insights'
}

export interface WallyDialogueMemory {
  lastHealthScore?: number
  lastTopSymbol?: string
  lastOpenedAt?: number
  recentOpenTimestamps: number[]
  recentRuleIds: string[]
  lastOpener?: string
}

// --- Legacy Phrase Banks (retained for WallyDetailSheet & wally-animation) ---

export const WALLY_DIALOGUE = {
  market: {
    extremeFear: [
      {
        headline: 'Trenches are spooked rn',
        subtext: "Fear & Greed at {fg} · Deep breaths, don't panic-click",
      },
      {
        headline: 'Full panic mode out there',
        subtext: 'F&G sitting at {fg} · My sensors say chill & guard capital',
      },
      {
        headline: 'Market looks cooked today!',
        subtext: 'Fear & Greed is {fg} · Let weak hands shake out first',
      },
    ],
    fear: [
      {
        headline: 'Charts look a lil shaky',
        subtext: 'Fear & Greed at {fg} · Stay picky with entries',
      },
      {
        headline: 'Lowkey nervous out there',
        subtext: 'F&G at {fg} · Good day to watch, not blindly ape',
      },
    ],
    neutral: [
      {
        headline: "Market's just vibing",
        subtext: 'Fear & Greed at {fg} · No chaos on my radar',
      },
      {
        headline: 'Quiet day on Solana',
        subtext: 'F&G at {fg} · Good time to tidy up your bags',
      },
    ],
    greed: [
      {
        headline: 'Market pulse is heated',
        subtext: "Fear & Greed at {fg} · Lock gains before greed takes 'em",
      },
      {
        headline: "Everyone's feeling brave",
        subtext: 'F&G at {fg} · Watch out for FOMO green candles',
      },
    ],
    extremeGreed: [
      {
        headline: 'Way too heated out there',
        subtext: "Fear & Greed at {fg} · Peak euphoria, don't get rugged",
      },
      {
        headline: 'Euphoria sensors maxed',
        subtext: "F&G hit {fg} · Maybe trim a lil so you don't round-trip",
      },
    ],
  } satisfies Record<FearGreedBand, WallyLine[]>,

  risk: {
    thinLiquidity: [
      {
        headline: 'Yo, {symbol} is paper thin',
        subtext: "Only {liq} pool liquidity · Tap to audit before you're stuck",
      },
      {
        headline: 'Side-eyeing {symbol} rn',
        subtext: "Pool reserve is {liq} · Let's check top holders real quick",
      },
    ],
    highConcentration: [
      {
        headline: 'All in on {symbol} rn',
        subtext: '{pct}% of your bag in one spot · Even my circuits are sweating',
      },
      {
        headline: 'Heavy on {symbol}, bestie',
        subtext: "Sitting at {pct}% exposure · One wick and we're both crying",
      },
    ],
    heavyDrawdown: [
      {
        headline: 'Bag took a hit, chill',
        subtext: 'Down {drawdown} unrealized · No revenge trades on my watch',
      },
      {
        headline: "Red day, we're fine tho",
        subtext: 'Unrealized {drawdown} · Step back before emotions drive',
      },
    ],
  },

  rent: {
    found: [
      {
        headline: 'Free SOL on the floor',
        subtext: '{count} empty accounts locking {sol} SOL · Let me sweep it',
      },
      {
        headline: 'You left {sol} SOL behind',
        subtext: '{count} dead token accounts idle · Hold to vacuum it back',
      },
      {
        headline: 'Dust bunnies detected',
        subtext: 'Found {sol} SOL trapped in {count} accounts · Easy reclaim',
      },
    ],
    clean: [
      {
        headline: 'Zero dust on my floor',
        subtext: 'No trapped SOL found · Tap check-in to keep our streak',
      },
    ],
  },

  healthy: [
    {
      headline: 'Wallet looking crispy',
      subtext: 'Health {score}/100 · Solid liquidity, zero drama',
    },
    {
      headline: 'Locked in & safe',
      subtext: "Score {score}/100 · My sensors are chill, you're cooking",
    },
  ],

  celebrating: [
    {
      headline: 'Boom! +{sol} SOL back',
      subtext: "Wallet's cleaner and heavier · Best robot caretaker, ngl",
    },
    {
      headline: 'Swept clean. Easy SOL.',
      subtext: 'Recovered {sol} SOL · Doing a quick backflip for you',
    },
    {
      headline: 'Check-in locked onchain',
      subtext: 'Streak alive · Thanks for checking on your little guy',
    },
  ],

  sleeping: [
    {
      headline: 'Low-power mode rn',
      subtext: 'Nothing moving here · Connect a bag or preview a trencher',
    },
    {
      headline: 'Zzz... waiting on alpha',
      subtext: "Wallet's quiet · Wake me up when you ape something",
    },
  ],

  petted: [
    "Hehe stop, you're gonna bend my antennas.",
    '10/10 head pats. Still auditing your bags tho.',
    'System status: blushing. Go sweep that rent.',
    'Careful, my ceramic shell is freshly polished.',
    "Okay okay I'm awake, checking the market rn.",
    "Petting me won't fix a thin pool, bestie.",
  ],

  greeting: {
    withDomain: 'Hey {name}',
    demo: 'Hey Trencher',
    default: 'Hey fren',
  },
} as const

export function getFearGreedBand(value: number): FearGreedBand {
  if (value < 25) return 'extremeFear'
  if (value < 45) return 'fear'
  if (value <= 55) return 'neutral'
  if (value < 75) return 'greed'
  return 'extremeGreed'
}

export function pickWallyLine(
  lines: readonly WallyLine[],
  vars: Record<string, string | number> = {},
  seed = 0,
): WallyLine {
  const chosen = lines[Math.abs(seed) % lines.length] ?? lines[0]!
  const fill = (text: string) =>
    text.replace(/\{(\w+)\}/g, (_, key: string) => (vars[key] !== undefined ? String(vars[key]) : ''))

  return {
    headline: fill(chosen.headline),
    subtext: fill(chosen.subtext),
  }
}

// --- Human-Shorthand Formatting Helpers ---

export function fmtUsdCompact(n: number): string {
  const abs = Math.abs(n)
  if (abs >= 1_000_000) {
    return `$${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  }
  if (abs >= 10_000) {
    return `$${Math.round(n / 1_000)}K`
  }
  if (abs >= 1_000) {
    return `$${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  }
  return `$${Math.round(n)}`
}

export function fmtPct(n: number): number {
  return Math.round(Math.abs(n))
}

export function fmtSol(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0'
  return n.toFixed(3).replace(/\.?0+$/, '')
}

export function fmtTimeShort(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24
  if (h === 0) return 'midnight'
  if (h === 12) return 'noon'
  return h < 12 ? `${h}am` : `${h - 12}pm`
}

export function fmtSymbol(sym: string): string {
  const clean = sym.trim().replace(/^\$+/, '')
  return clean ? `$${clean}` : '$TOKEN'
}

// --- Expression Mapping ---

export function mapExpressionToMood(expression: WallyExpression): WallyMood {
  switch (expression) {
    case 'hyped':
      return 'celebrating'
    case 'roast':
    case 'concerned':
      return 'worried'
    case 'shocked':
      return 'alert'
    case 'chill':
    default:
      return 'happy'
  }
}

// --- Combinatorial Phrase Banks ---

const OPENERS = {
  hype: ['Broo', 'Yo!!', 'Wait hold up,', 'Okay damn,', 'Ngl'],
  cooked: ['Hmm,', 'Bro...', 'Not gonna lie,', 'Hate to say it,', 'Yo check this -'],
  chart: ['Charts look crazy -', 'Are you seeing this?', 'Wake up,', "Market's awake -", 'Hold on,'],
  chill: ['Yo,', 'Hey,', 'Real quick,', 'Just saying,', 'Lowkey'],
} as const

const CLOSERS = {
  roast: [
    'might wanna look at that.',
    'we in the trenches fr.',
    'bold strategy ngl.',
    'who let you buy this.',
    'pray for the exit liquidity.',
  ],
  hype: [
    'damn!',
    'actually clean.',
    'respect.',
    'built different fr.',
    "keep doing whatever you're doing.",
  ],
} as const

// --- Local Dialogue Memory ---

function createDefaultDialogueMemory(): WallyDialogueMemory {
  return {
    recentOpenTimestamps: [],
    recentRuleIds: [],
  }
}

let memoryCache: WallyDialogueMemory = createDefaultDialogueMemory()

export function getDialogueMemorySnapshot(): WallyDialogueMemory {
  return {
    ...memoryCache,
    recentOpenTimestamps: [...memoryCache.recentOpenTimestamps],
    recentRuleIds: [...memoryCache.recentRuleIds],
  }
}

export function resetDialogueMemoryCache(): void {
  memoryCache = createDefaultDialogueMemory()
}

export async function loadDialogueMemory(): Promise<WallyDialogueMemory> {
  try {
    const raw = await AsyncStorage.getItem(DIALOGUE_MEMORY_STORAGE_KEY)
    if (!raw) {
      memoryCache = createDefaultDialogueMemory()
      return getDialogueMemorySnapshot()
    }
    const parsed = JSON.parse(raw) as Partial<WallyDialogueMemory>
    const cutoff = Date.now() - 10 * 60 * 1000
    memoryCache = {
      lastHealthScore: typeof parsed.lastHealthScore === 'number' ? parsed.lastHealthScore : undefined,
      lastTopSymbol: typeof parsed.lastTopSymbol === 'string' ? parsed.lastTopSymbol : undefined,
      lastOpenedAt: typeof parsed.lastOpenedAt === 'number' ? parsed.lastOpenedAt : undefined,
      recentOpenTimestamps: Array.isArray(parsed.recentOpenTimestamps)
        ? parsed.recentOpenTimestamps.filter((ts): ts is number => typeof ts === 'number' && ts >= cutoff)
        : [],
      recentRuleIds: Array.isArray(parsed.recentRuleIds)
        ? parsed.recentRuleIds.filter((id): id is string => typeof id === 'string').slice(-8)
        : [],
      lastOpener: typeof parsed.lastOpener === 'string' ? parsed.lastOpener : undefined,
    }
  } catch {
    memoryCache = createDefaultDialogueMemory()
  }
  return getDialogueMemorySnapshot()
}

export async function saveDialogueMemory(memory: WallyDialogueMemory): Promise<void> {
  memoryCache = {
    ...memory,
    recentOpenTimestamps: [...memory.recentOpenTimestamps],
    recentRuleIds: memory.recentRuleIds.slice(-8),
  }
  try {
    await AsyncStorage.setItem(DIALOGUE_MEMORY_STORAGE_KEY, JSON.stringify(memoryCache))
  } catch {
    // Best-effort local persistence
  }
}

export async function clearDialogueMemory(): Promise<void> {
  memoryCache = createDefaultDialogueMemory()
  try {
    await AsyncStorage.removeItem(DIALOGUE_MEMORY_STORAGE_KEY)
  } catch {
    // Ignore storage wipe errors
  }
}

export async function recordDialogueOpen(snapshot: {
  healthScore?: number
  topSymbol?: string
}): Promise<WallyDialogueMemory> {
  const now = Date.now()
  const cutoff = now - 10 * 60 * 1000
  const current = await loadDialogueMemory()
  const recentOpenTimestamps = [...current.recentOpenTimestamps.filter((ts) => ts >= cutoff), now]
  const next: WallyDialogueMemory = {
    ...current,
    lastHealthScore: typeof snapshot.healthScore === 'number' ? snapshot.healthScore : current.lastHealthScore,
    lastTopSymbol: snapshot.topSymbol ?? current.lastTopSymbol,
    lastOpenedAt: now,
    recentOpenTimestamps,
  }
  await saveDialogueMemory(next)
  return next
}

// --- Rule Catalog ---

interface DialogueRule {
  id: string
  priority: number
  when: (ctx: WallyDialogueContext) => boolean
  build: (ctx: WallyDialogueContext, pickOpener: (group: keyof typeof OPENERS) => string) => WallyMessage
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] ?? items[0]!
}

function splitBeats(template: string): string[] {
  return template
    .split('||')
    .map((part) => part.trim())
    .filter(Boolean)
}

const PROACTIVE_RULES: DialogueRule[] = [
  // Tier A — Specific Bag Risks & Live Bag Movers (Priority 92–100)
  {
    id: 'risk_multi_red',
    priority: 100,
    when: (ctx) => Boolean(ctx.worstThinPool && ctx.worstDrawdown),
    build: (ctx, pickOpener) => ({
      ruleId: 'risk_multi_red',
      lines: splitBeats(
        `${pickOpener('cooked')} your wallet is fighting for its life || Thin pool on ${fmtSymbol(ctx.worstThinPool!.symbol)} AND red bags across the board.`,
      ),
      expression: 'roast',
      sfx: 'alert',
      suggestedAction: 'brief_me',
    }),
  },
  {
    id: 'risk_thin_pool',
    priority: 98,
    when: (ctx) => Boolean(ctx.worstThinPool),
    build: (ctx, pickOpener) => ({
      ruleId: 'risk_thin_pool',
      lines: splitBeats(
        `${pickOpener('cooked')} your wallet is cooked || I saw ${fmtSymbol(ctx.worstThinPool!.symbol)} only has ${fmtUsdCompact(ctx.worstThinPool!.liquidityUsd)} liquidity - ${pickRandom(CLOSERS.roast)}`,
      ),
      expression: 'roast',
      sfx: 'alert',
      suggestedAction: 'brief_me',
    }),
  },
  {
    id: 'risk_thin_pool_alt',
    priority: 96,
    when: (ctx) => Boolean(ctx.worstThinPool),
    build: (ctx) => ({
      ruleId: 'risk_thin_pool_alt',
      lines: splitBeats(
        `Yo ${fmtSymbol(ctx.worstThinPool!.symbol)} pool is super thin (${fmtUsdCompact(ctx.worstThinPool!.liquidityUsd)}). || If one whale sneezes that chart disappears.`,
      ),
      expression: 'concerned',
      sfx: 'alert',
      suggestedAction: 'portfolio',
    }),
  },
  {
    id: 'risk_heavy_drawdown_deep',
    priority: 96,
    when: (ctx) => Boolean(ctx.worstDrawdown && ctx.worstDrawdown.pnlPct <= -40),
    build: (ctx, pickOpener) => ({
      ruleId: 'risk_heavy_drawdown_deep',
      lines: splitBeats(
        `${pickOpener('cooked')} I checked ${fmtSymbol(ctx.worstDrawdown!.symbol)} (-${fmtPct(ctx.worstDrawdown!.pnlPct)}%) || I'm not even gonna roast you, just sending thoughts and prayers.`,
      ),
      expression: 'roast',
      sfx: 'tap',
      suggestedAction: 'portfolio',
    }),
  },
  {
    id: 'risk_heavy_drawdown',
    priority: 94,
    when: (ctx) => Boolean(ctx.worstDrawdown && ctx.worstDrawdown.pnlPct <= -20),
    build: (ctx) => ({
      ruleId: 'risk_heavy_drawdown',
      lines: splitBeats(
        `Bro... ${fmtSymbol(ctx.worstDrawdown!.symbol)} is down ${fmtPct(ctx.worstDrawdown!.pnlPct)}% || Are we holding out of conviction or pure stubbornness?`,
      ),
      expression: 'roast',
      sfx: 'alert',
      suggestedAction: 'portfolio',
    }),
  },
  {
    id: 'bag_pumping_big',
    priority: 94,
    when: (ctx) => Boolean(ctx.topBagMover && ctx.topBagMover.change24h >= 20),
    build: (ctx, pickOpener) => ({
      ruleId: 'bag_pumping_big',
      lines: splitBeats(
        `${pickOpener('hype')} ${fmtSymbol(ctx.topBagMover!.symbol)} in your bag is up +${fmtPct(ctx.topBagMover!.change24h)}%!! || Don't forget what the sell button looks like.`,
      ),
      expression: 'hyped',
      sfx: 'celebrate',
      suggestedAction: 'portfolio',
    }),
  },
  {
    id: 'bag_dumping',
    priority: 93,
    when: (ctx) => Boolean(ctx.topBagMover && ctx.topBagMover.change24h <= -15),
    build: (ctx) => ({
      ruleId: 'bag_dumping',
      lines: splitBeats(
        `Heads up - ${fmtSymbol(ctx.topBagMover!.symbol)} took a -${fmtPct(ctx.topBagMover!.change24h)}% hit today. || Might be worth a quick audit check.`,
      ),
      expression: 'concerned',
      sfx: 'alert',
      suggestedAction: 'portfolio',
    }),
  },
  {
    id: 'risk_concentration',
    priority: 92,
    when: (ctx) => Boolean(ctx.topConcentration && ctx.topConcentration.sharePct > 45),
    build: (ctx, pickOpener) => ({
      ruleId: 'risk_concentration',
      lines: splitBeats(
        `${pickOpener('chill')} ${Math.round(ctx.topConcentration!.sharePct)}% of your bag is in ${fmtSymbol(ctx.topConcentration!.symbol)}. || That's a whole lot of eggs in one Solana basket.`,
      ),
      expression: 'concerned',
      sfx: 'chirp',
      suggestedAction: 'portfolio',
    }),
  },

  // Tier B — Diffs, Health Extremes & Trending Movers (Priority 82–91)
  {
    id: 'diff_glow_up',
    priority: 91,
    when: (ctx) => typeof ctx.prevHealthScore === 'number' && ctx.healthScore - ctx.prevHealthScore >= 8,
    build: (ctx) => ({
      ruleId: 'diff_glow_up',
      lines: splitBeats(
        `Wait did you clean up your bags? || Health jumped from ${Math.round(ctx.prevHealthScore!)} to ${Math.round(ctx.healthScore)} - love to see it.`,
      ),
      expression: 'hyped',
      sfx: 'celebrate',
      suggestedAction: 'portfolio',
    }),
  },
  {
    id: 'diff_tanked',
    priority: 91,
    when: (ctx) => typeof ctx.prevHealthScore === 'number' && ctx.prevHealthScore - ctx.healthScore >= 8,
    build: (ctx) => ({
      ruleId: 'diff_tanked',
      lines: splitBeats(
        `Oof, we were at ${Math.round(ctx.prevHealthScore!)} last time and now ${Math.round(ctx.healthScore)}. || What happened while I blinked?`,
      ),
      expression: 'concerned',
      sfx: 'alert',
      suggestedAction: 'brief_me',
    }),
  },
  {
    id: 'health_90_plus',
    priority: 90,
    when: (ctx) => ctx.healthScore >= 90,
    build: (ctx, pickOpener) => ({
      ruleId: 'health_90_plus',
      lines: splitBeats(
        `${pickOpener('hype')} your wallet health score is ${Math.round(ctx.healthScore)}/100 ${pickRandom(CLOSERS.hype)}`,
      ),
      expression: 'hyped',
      sfx: 'celebrate',
      suggestedAction: 'portfolio',
    }),
  },
  {
    id: 'health_under_35',
    priority: 89,
    when: (ctx) => ctx.healthScore < 35,
    build: (ctx, pickOpener) => ({
      ruleId: 'health_under_35',
      lines: splitBeats(
        `${pickOpener('cooked')} your wallet is cooked (${Math.round(ctx.healthScore)}/100) || Tap Brief Me before it gets worse.`,
      ),
      expression: 'roast',
      sfx: 'alert',
      suggestedAction: 'brief_me',
    }),
  },
  {
    id: 'health_90_alt',
    priority: 88,
    when: (ctx) => ctx.healthScore >= 90,
    build: (ctx) => ({
      ruleId: 'health_90_alt',
      lines: splitBeats(
        `Wait ${Math.round(ctx.healthScore)}/100 health? || Okay who are you and what did you do with the degen`,
      ),
      expression: 'hyped',
      sfx: 'chirp',
    }),
  },
  {
    id: 'diff_chart_addict',
    priority: 88,
    when: (ctx) => ctx.opensLast10Min >= 4,
    build: (ctx) => ({
      ruleId: 'diff_chart_addict',
      lines: splitBeats(
        `Bro that's the ${ctx.opensLast10Min}th time you checked in 10 minutes. || Staring harder won't make it pump.`,
      ),
      expression: 'roast',
      sfx: 'tap',
    }),
  },
  {
    id: 'trending_mover_safe',
    priority: 87,
    when: (ctx) =>
      Boolean(ctx.topTrending && ctx.topTrending.change24h >= 15 && (ctx.topTrending.liquidityUsd ?? 0) >= 50_000),
    build: (ctx, pickOpener) => ({
      ruleId: 'trending_mover_safe',
      lines: splitBeats(
        `${pickOpener('chart')} ${fmtSymbol(ctx.topTrending!.symbol)} is moving +${fmtPct(ctx.topTrending!.change24h)}% with real liquidity (${fmtUsdCompact(ctx.topTrending!.liquidityUsd ?? 0)}). || Rare non-rug sighting.`,
      ),
      expression: 'shocked',
      sfx: 'chirp',
      suggestedAction: 'insights',
    }),
  },
  {
    id: 'trending_mover_hot',
    priority: 86,
    when: (ctx) => Boolean(ctx.topTrending && ctx.topTrending.change24h >= 30),
    build: (ctx, pickOpener) => ({
      ruleId: 'trending_mover_hot',
      lines: splitBeats(
        `${pickOpener('chart')} ${fmtSymbol(ctx.topTrending!.symbol)} is moving (+${fmtPct(ctx.topTrending!.change24h)}%) || Whole timeline's gonna wake up to this.`,
      ),
      expression: 'shocked',
      sfx: 'chirp',
      suggestedAction: 'insights',
    }),
  },
  {
    id: 'trending_chaos',
    priority: 84,
    when: (ctx) => ctx.hotTrendingCount >= 3 && Boolean(ctx.topTrending),
    build: (ctx) => ({
      ruleId: 'trending_chaos',
      lines: splitBeats(
        `Solana trenches are wide awake right now - ${fmtSymbol(ctx.topTrending!.symbol)} is already up +${fmtPct(ctx.topTrending!.change24h)}%.`,
      ),
      expression: 'shocked',
      sfx: 'chirp',
      suggestedAction: 'insights',
    }),
  },
  {
    id: 'bag_pumping_mild',
    priority: 82,
    when: (ctx) => Boolean(ctx.topBagMover && ctx.topBagMover.change24h >= 8 && ctx.topBagMover.change24h <= 19),
    build: (ctx) => ({
      ruleId: 'bag_pumping_mild',
      lines: splitBeats(
        `${fmtSymbol(ctx.topBagMover!.symbol)} is quietly cooking (+${fmtPct(ctx.topBagMover!.change24h)}% today). || Nice little green candle for the soul.`,
      ),
      expression: 'hyped',
      sfx: 'chirp',
      suggestedAction: 'portfolio',
    }),
  },

  // Tier C — Rent, Identity, Memory & Time Context (Priority 70–81)
  {
    id: 'rent_big',
    priority: 81,
    when: (ctx) => ctx.reclaimableSol >= 0.02 && ctx.reclaimableCount > 0,
    build: (ctx) => ({
      ruleId: 'rent_big',
      lines: splitBeats(
        `Yo you left ${fmtSol(ctx.reclaimableSol)} SOL trapped in ${ctx.reclaimableCount} empty accounts. || Sweep that free money bro.`,
      ),
      expression: 'hyped',
      sfx: 'chirp',
      suggestedAction: 'reclaim',
    }),
  },
  {
    id: 'diff_new_token',
    priority: 80,
    when: (ctx) => Boolean(ctx.newTopSymbol),
    build: (ctx) => ({
      ruleId: 'diff_new_token',
      lines: splitBeats(
        `Ohhh new face in the wallet - ${fmtSymbol(ctx.newTopSymbol!)}. || Hope you ran an audit before aping.`,
      ),
      expression: 'shocked',
      sfx: 'chirp',
      suggestedAction: 'portfolio',
    }),
  },
  {
    id: 'diff_long_absence',
    priority: 79,
    when: (ctx) => typeof ctx.hoursSinceLastOpen === 'number' && ctx.hoursSinceLastOpen >= 48,
    build: () => ({
      ruleId: 'diff_long_absence',
      lines: splitBeats(
        `Look who finally remembered they have a wallet. || Missed you bro, let's check the damage.`,
      ),
      expression: 'chill',
      sfx: 'chirp',
      suggestedAction: 'brief_me',
    }),
  },
  {
    id: 'identity_skr_flex',
    priority: 78,
    when: (ctx) => Boolean(ctx.isSeekerVerified && ctx.userName && ctx.userName !== 'bro' && ctx.healthScore >= 75),
    build: (ctx) => ({
      ruleId: 'identity_skr_flex',
      lines: splitBeats(
        `Seeker gang (${ctx.userName}) with ${Math.round(ctx.healthScore)}/100 health? || Okay main character energy.`,
      ),
      expression: 'hyped',
      sfx: 'celebrate',
    }),
  },
  {
    id: 'demo_wallet_mode',
    priority: 77,
    when: (ctx) => ctx.isDemoMode,
    build: () => ({
      ruleId: 'demo_wallet_mode',
      lines: splitBeats(
        `Just previewing the trench wallet rn. || Connect yours when you're ready for the real roast.`,
      ),
      expression: 'chill',
      sfx: 'tap',
    }),
  },
  {
    id: 'rent_small',
    priority: 75,
    when: (ctx) => ctx.reclaimableCount >= 2 && ctx.reclaimableSol > 0,
    build: (ctx) => ({
      ruleId: 'rent_small',
      lines: splitBeats(
        `Found ${ctx.reclaimableCount} empty token accounts holding ${fmtSol(ctx.reclaimableSol)} SOL. || Not life-changing, still yours though.`,
      ),
      expression: 'chill',
      sfx: 'chirp',
      suggestedAction: 'reclaim',
    }),
  },
  {
    id: 'time_late_night',
    priority: 74,
    when: (ctx) => ctx.hourOfDay >= 0 && ctx.hourOfDay <= 4 && Boolean(ctx.topTrending),
    build: (ctx) => ({
      ruleId: 'time_late_night',
      lines: splitBeats(
        `Bro it's ${fmtTimeShort(ctx.hourOfDay)}, go to sleep. || ${fmtSymbol(ctx.topTrending!.symbol)} will still be volatile in the morning.`,
      ),
      expression: 'concerned',
      sfx: 'tap',
    }),
  },
  {
    id: 'time_late_night_solo',
    priority: 72,
    when: (ctx) => ctx.hourOfDay >= 0 && ctx.hourOfDay <= 4,
    build: (ctx) => ({
      ruleId: 'time_late_night_solo',
      lines: splitBeats(
        `Checking Solana at ${fmtTimeShort(ctx.hourOfDay)}? || True trench discipline, terrible sleep schedule.`,
      ),
      expression: 'roast',
      sfx: 'tap',
    }),
  },
  {
    id: 'time_morning',
    priority: 70,
    when: (ctx) => ctx.hourOfDay >= 6 && ctx.hourOfDay <= 9,
    build: (ctx) => ({
      ruleId: 'time_morning',
      lines: splitBeats(
        `Gm ${ctx.userName?.trim() || 'bro'}. || Coffee first, charts second - health's at ${Math.round(ctx.healthScore)}/100.`,
      ),
      expression: 'chill',
      sfx: 'chirp',
    }),
  },

  // Tier D — Health Bands, Dust, Check-In & 5-Band Fear & Greed (Priority 50–69)
  {
    id: 'health_35_54',
    priority: 68,
    when: (ctx) => ctx.healthScore >= 35 && ctx.healthScore <= 54,
    build: (ctx, pickOpener) => ({
      ruleId: 'health_35_54',
      lines: splitBeats(
        `${pickOpener('cooked')} health dropped to ${Math.round(ctx.healthScore)}/100 || Starting to look a little sketchy in here.`,
      ),
      expression: 'concerned',
      sfx: 'alert',
    }),
  },
  {
    id: 'health_75_89',
    priority: 66,
    when: (ctx) => ctx.healthScore >= 75 && ctx.healthScore <= 89,
    build: (ctx) => ({
      ruleId: 'health_75_89',
      lines: splitBeats(
        `Wallet's sitting at ${Math.round(ctx.healthScore)}/100 - actually solid. || Nothing crazy burning right now.`,
      ),
      expression: 'chill',
      sfx: 'chirp',
    }),
  },
  {
    id: 'health_55_74',
    priority: 65,
    when: (ctx) => ctx.healthScore >= 55 && ctx.healthScore <= 74,
    build: (ctx) => ({
      ruleId: 'health_55_74',
      lines: splitBeats(
        `Health is ${Math.round(ctx.healthScore)}/100. Not terrible, not great. || Just a couple spots I'd keep an eye on.`,
      ),
      expression: 'chill',
      sfx: 'tap',
    }),
  },
  {
    id: 'risk_dead_dust',
    priority: 64,
    when: (ctx) => ctx.deadDustCount >= 4,
    build: (ctx) => ({
      ruleId: 'risk_dead_dust',
      lines: splitBeats(
        `You got ${ctx.deadDustCount} dead dust tokens just collecting cobwebs in here. || Graveyard vibes.`,
      ),
      expression: 'roast',
      sfx: 'tap',
    }),
  },
  {
    id: 'risk_salvage_dust',
    priority: 62,
    when: (ctx) => ctx.salvageDustCount >= 3,
    build: (ctx) => ({
      ruleId: 'risk_salvage_dust',
      lines: splitBeats(
        `Found ${ctx.salvageDustCount} tiny leftover bags you could clean up. || Not rich-rich, just tidier.`,
      ),
      expression: 'chill',
      sfx: 'chirp',
    }),
  },
  {
    id: 'checkin_ready',
    priority: 60,
    when: (ctx) => !ctx.checkedInToday,
    build: () => ({
      ruleId: 'checkin_ready',
      lines: splitBeats(
        `Haven't logged your on-chain check-in today yet. || Takes two seconds, keeps the streak alive.`,
      ),
      expression: 'chill',
      sfx: 'chirp',
    }),
  },
  {
    id: 'fg_extreme_fear',
    priority: 58,
    when: (ctx) => ctx.fearGreed <= 24,
    build: (ctx) => ({
      ruleId: 'fg_extreme_fear',
      lines: splitBeats(
        `Fear & Greed is at ${Math.round(ctx.fearGreed)} - pure panic out there. || Everyone's terrified, so don't do anything reckless.`,
      ),
      expression: 'concerned',
      sfx: 'tap',
    }),
  },
  {
    id: 'fg_extreme_greed',
    priority: 58,
    when: (ctx) => ctx.fearGreed >= 75,
    build: (ctx) => ({
      ruleId: 'fg_extreme_greed',
      lines: splitBeats(
        `Fear & Greed hit ${Math.round(ctx.fearGreed)} - full euphoria mode. || Usually when people forget risk exists, so don't be that guy.`,
      ),
      expression: 'shocked',
      sfx: 'alert',
    }),
  },
  {
    id: 'fg_extreme_fear_alt',
    priority: 57,
    when: (ctx) => ctx.fearGreed <= 24,
    build: (ctx) => ({
      ruleId: 'fg_extreme_fear_alt',
      lines: splitBeats(
        `Market mood is ${Math.round(ctx.fearGreed)}/100 (Extreme Fear). || Blood on the timeline - stay sharp.`,
      ),
      expression: 'concerned',
      sfx: 'alert',
    }),
  },
  {
    id: 'fg_fear',
    priority: 56,
    when: (ctx) => ctx.fearGreed >= 25 && ctx.fearGreed <= 44,
    build: (ctx) => ({
      ruleId: 'fg_fear',
      lines: splitBeats(
        `Sentiment's shaky at ${Math.round(ctx.fearGreed)}. || People are jumpy right now, good time to double-check thin pools.`,
      ),
      expression: 'chill',
      sfx: 'tap',
    }),
  },
  {
    id: 'fg_greed',
    priority: 56,
    when: (ctx) => ctx.fearGreed >= 56 && ctx.fearGreed <= 74,
    build: (ctx) => ({
      ruleId: 'fg_greed',
      lines: splitBeats(
        `Vibes are getting greedy (${Math.round(ctx.fearGreed)}/100). || Everybody thinks they're a genius when charts are green.`,
      ),
      expression: 'hyped',
      sfx: 'chirp',
    }),
  },
  {
    id: 'fg_neutral',
    priority: 55,
    when: (ctx) => ctx.fearGreed >= 45 && ctx.fearGreed <= 55,
    build: (ctx) => ({
      ruleId: 'fg_neutral',
      lines: splitBeats(
        `Fear & Greed is dead center at ${Math.round(ctx.fearGreed)}. || Nobody knows if we're pumping or dumping next.`,
      ),
      expression: 'chill',
      sfx: 'tap',
    }),
  },
  {
    id: 'market_flat',
    priority: 52,
    when: (ctx) => Boolean(ctx.topTrending && ctx.topTrending.change24h >= -5 && ctx.topTrending.change24h <= 5),
    build: () => ({
      ruleId: 'market_flat',
      lines: splitBeats(`Charts are dead flat right now. || Honestly a great day to touch grass.`),
      expression: 'chill',
      sfx: 'tap',
    }),
  },
  {
    id: 'rent_clean',
    priority: 50,
    when: (ctx) => ctx.reclaimableCount === 0,
    build: () => ({
      ruleId: 'rent_clean',
      lines: splitBeats(`Zero trapped rent accounts. || Cleanest wallet floor on Solana.`),
      expression: 'chill',
      sfx: 'tap',
    }),
  },
]

function pickOpenerForMemory(group: keyof typeof OPENERS): string {
  const bank = OPENERS[group]
  const candidates = bank.filter((item) => item !== memoryCache.lastOpener)
  const chosen = pickRandom(candidates.length > 0 ? candidates : bank)
  memoryCache.lastOpener = chosen
  return chosen
}

export function getWallyProactiveMessage(ctx: WallyDialogueContext): WallyMessage {
  const matched = PROACTIVE_RULES.filter((rule) => rule.when(ctx))
  const recentSet = new Set(memoryCache.recentRuleIds)
  const fresh = matched.filter((rule) => !recentSet.has(rule.id))
  const pool = fresh.length > 0 ? fresh : matched

  if (pool.length === 0) {
    return {
      ruleId: 'fallback_chill',
      lines: ['All sensors green.', 'Solana bags are synced and ready.'],
      expression: 'chill',
      sfx: 'tap',
    }
  }

  const sorted = [...pool].sort((a, b) => b.priority - a.priority)
  const topPriority = sorted[0]!.priority
  const candidates = sorted.filter((rule) => topPriority - rule.priority <= 12).slice(0, 3)
  const selected = pickRandom(candidates)

  const nextRecent = [...memoryCache.recentRuleIds.filter((id) => id !== selected.id), selected.id].slice(-8)
  memoryCache = {
    ...memoryCache,
    recentRuleIds: nextRecent,
  }

  const message = selected.build(ctx, pickOpenerForMemory)
  void saveDialogueMemory(memoryCache)
  return message
}

export function getWallyMessagePool(ctx: WallyDialogueContext, limit = 6): WallyMessage[] {
  const matched = PROACTIVE_RULES.filter((rule) => rule.when(ctx)).sort((a, b) => b.priority - a.priority)
  const picked: WallyMessage[] = []
  let prevOpener = memoryCache.lastOpener

  for (const rule of matched) {
    if (picked.length >= limit) break
    const msg = rule.build(ctx, (group) => {
      const bank = OPENERS[group]
      const candidates = bank.filter((item) => item !== prevOpener)
      const chosen = pickRandom(candidates.length > 0 ? candidates : bank)
      prevOpener = chosen
      return chosen
    })
    picked.push(msg)
  }
  return picked
}

const REACTION_BANK: Record<
  WallyDialogueTrigger,
  {
    templates: readonly string[]
    expression: WallyExpression
    sfx: WallyMessage['sfx']
  }
> = {
  tap: {
    templates: [
      'Yo easy on the visor, I just polished it.',
      'Yep, still watching your bags.',
      'Need a roast or a real brief?',
    ],
    expression: 'chill',
    sfx: 'tap',
  },
  tap_spam: {
    templates: [
      "BRO CHILL you're gonna crack my screen!!",
      "Okay okay I'm awake! What do you want?",
    ],
    expression: 'shocked',
    sfx: 'alert',
  },
  shake: {
    templates: [
      'Whoa!! Stop shaking me, my RPC nodes are dizzy.',
      "Shaking the phone doesn't shake out weak hands bro.",
    ],
    expression: 'shocked',
    sfx: 'alert',
  },
  tilt: {
    templates: [
      'Hey watch the gravity, almost slid off your Seeker.',
      "Tilting the chart sideways doesn't make it go up.",
    ],
    expression: 'roast',
    sfx: 'chirp',
  },
  sweep_done: {
    templates: [
      'Boom - {sol} SOL back where it belongs. || Lunch is on Solana today.',
      'Clean sweep! Reclaimed {sol} SOL from {count} dead accounts.',
    ],
    expression: 'hyped',
    sfx: 'celebrate',
  },
}

export function getWallyReactionMessage(
  trigger: WallyDialogueTrigger,
  ctx?: Partial<WallyDialogueContext>,
): WallyMessage {
  const entry = REACTION_BANK[trigger]
  const raw = pickRandom(entry.templates)
  const solText = fmtSol(ctx?.reclaimableSol ?? 0)
  const countText = String(ctx?.reclaimableCount ?? 0)
  const filled = raw.replace(/\{sol\}/g, solText).replace(/\{count\}/g, countText)

  return {
    ruleId: `reaction_${trigger}`,
    lines: splitBeats(filled),
    expression: entry.expression,
    sfx: entry.sfx,
  }
}
