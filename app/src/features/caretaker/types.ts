import type { MarketPulseResponse, WalletHolding, WalletSummaryResponse } from '@/services/proxy-client'

export type RiskFlagCode =
  'THIN_LIQUIDITY' | 'HIGH_CONCENTRATION' | 'HEAVY_DRAWDOWN' | 'RENT_CLAIMABLE' | 'MARKET_VOLATILITY'

export type WallyMood = 'happy' | 'alert' | 'worried' | 'sleeping' | 'celebrating'

export type HoldingLiquidityTier = 'deep' | 'thin' | 'dead_dust' | 'salvageable_dust'

export interface RentAccountItem {
  address: string
  mint: string
  programId: string
  lamports: number
  isToken2022: boolean
}

export interface RentScanResult {
  emptyAccounts: RentAccountItem[]
  emptyAccountCount: number
  reclaimableLamports: number
  reclaimableSol: number
}

export interface HealthFlag {
  code: RiskFlagCode
  label: string
  detail: string
  impact: number
}

export interface HealthEvaluation {
  score: number
  flags: HealthFlag[]
  thinLiquidityHoldings: WalletHolding[]
  concentratedHoldings: WalletHolding[]
  deadDustHoldings: WalletHolding[]
  salvageableDustHoldings: WalletHolding[]
  overlappingTrendingMints: string[]
}

export type SpeechCtaAction = 'reclaim' | 'inspect_risk' | 'check_in' | null

export interface CaretakerMoodResult {
  mood: WallyMood
  headline: string
  message: string
  ctaLabel: string | null
  ctaAction: SpeechCtaAction
  primaryRiskMint: string | null
}

export type DialogueChipKind = 'check_health' | 'scan_rent' | 'market_pulse'

export interface CaretakerInput {
  walletSummary: WalletSummaryResponse | null
  rentScan: RentScanResult | null
  marketPulse: MarketPulseResponse | null
  displayName?: string | null
  isCelebrating?: boolean
}
