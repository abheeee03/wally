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

export const WALLY_DIALOGUE = {
  // 1. Market Pulse (Fear & Greed accurately mapped)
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

  // 2. Wallet Risks & Caretaker Alerts (Higher priority than ambient market)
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

  // 3. Trapped SOL Rent Recovery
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

  // 4. Mood & Interactive States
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

  // 5. Tap-to-Pet Quips (cycles on tapping 3D Wally)
  petted: [
    "Hehe stop, you're gonna bend my antennas.",
    '10/10 head pats. Still auditing your bags tho.',
    'System status: blushing. Go sweep that rent.',
    'Careful, my ceramic shell is freshly polished.',
    "Okay okay I'm awake, checking the market rn.",
    "Petting me won't fix a thin pool, bestie.",
  ],

  // 6. Greeting prefixes (top of hero)
  greeting: {
    withDomain: 'Hey {name}',
    demo: 'Hey Trencher',
    default: 'Hey fren',
  },
} as const

// --- Helpers ---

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
