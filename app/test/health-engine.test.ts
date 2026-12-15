import { describe, expect, it } from 'vitest'

import { classifyHoldingTier, evaluateWalletHealth } from '@/features/caretaker/health-engine'
import { buildDialogueChipReply, resolveCaretakerMood } from '@/features/caretaker/mood-mapper'
import {
  pickCompanionTapReaction,
  pickReactionAnimation,
  resolveWallyAnimation,
  shouldShowMouth,
  shouldShowTears,
} from '@/features/caretaker/wally-animation'
import type { RentScanResult } from '@/features/caretaker/types'
import type { MarketPulseResponse, WalletHolding, WalletSummaryResponse } from '@/services/proxy-client'

const SOL_HOLDING: WalletHolding = {
  network: 'solana',
  mint: '11111111111111111111111111111111',
  tokenType: 'native',
  name: 'Solana',
  symbol: 'SOL',
  decimals: 9,
  coingeckoCoinId: 'solana',
  balanceRaw: '5000000000',
  balance: 5,
  priceUsd: 100,
  valueUsd: 500,
  priceChange24h: 2,
  liquidityUsd: 50_000_000,
}

const USDC_HOLDING: WalletHolding = {
  network: 'solana',
  mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  tokenType: 'spl',
  name: 'USD Coin',
  symbol: 'USDC',
  decimals: 6,
  coingeckoCoinId: 'usd-coin',
  balanceRaw: '500000000',
  balance: 500,
  priceUsd: 1,
  valueUsd: 500,
  priceChange24h: 0,
  liquidityUsd: 200_000_000,
}

const THIN_MEME_HOLDING: WalletHolding = {
  network: 'solana',
  mint: 'SmogMint111111111111111111111111111111111111',
  tokenType: 'spl',
  name: 'Thin Meme',
  symbol: 'THIN',
  decimals: 6,
  coingeckoCoinId: null,
  balanceRaw: '100000000',
  balance: 100,
  priceUsd: 0.5,
  valueUsd: 50,
  priceChange24h: 5,
  liquidityUsd: 16_000,
}

const EMPTY_RENT: RentScanResult = {
  emptyAccounts: [],
  emptyAccountCount: 0,
  reclaimableLamports: 0,
  reclaimableSol: 0,
}

const CALM_PULSE: MarketPulseResponse = {
  fearAndGreed: { value: 55, label: 'neutral', timestamp: 1700000000000 },
  trendingPools: [
    {
      poolAddress: 'Pool111',
      name: 'WIF / SOL',
      baseTokenMint: 'WifMint111',
      baseTokenSymbol: 'WIF',
      baseTokenName: 'dogwifhat',
      baseTokenImageUrl: null,
      priceUsd: 2.1,
      priceChange24h: 12,
      volume24hUsd: 5_000_000,
      liquidityUsd: 2_000_000,
      fdvUsd: 100_000_000,
      marketCapUsd: 100_000_000,
    },
  ],
  updatedAt: '2026-12-07T00:00:00Z',
  attribution: 'Powered by CoinGecko',
}

describe('health-engine & mood-mapper', () => {
  it('returns sleeping mood on empty/quiet wallet', () => {
    const emptyWallet: WalletSummaryResponse = {
      address: '11111111111111111111111111111111',
      totalValueUsd: 0,
      totalHoldings: 0,
      realizedPnlUsd: 0,
      unrealizedPnlUsd: 0,
      holdings: [],
      lastUpdatedAt: '2026-12-07T00:00:00Z',
      attribution: 'Powered by CoinGecko',
    }

    const evalRes = evaluateWalletHealth(emptyWallet, EMPTY_RENT, CALM_PULSE)
    expect(evalRes.score).toBe(100)
    expect(evalRes.flags).toHaveLength(0)

    const mood = resolveCaretakerMood(
      { walletSummary: emptyWallet, rentScan: EMPTY_RENT, marketPulse: CALM_PULSE },
      evalRes,
    )
    expect(mood.mood).toBe('sleeping')
    expect(mood.ctaAction).toBe('check_in')
  })

  it('returns happy mood on healthy diversified wallet without flags', () => {
    const healthyWallet: WalletSummaryResponse = {
      address: '11111111111111111111111111111111',
      totalValueUsd: 1000,
      totalHoldings: 2,
      realizedPnlUsd: 100,
      unrealizedPnlUsd: 50,
      holdings: [SOL_HOLDING, USDC_HOLDING],
      lastUpdatedAt: '2026-12-07T00:00:00Z',
      attribution: 'Powered by CoinGecko',
    }

    const evalRes = evaluateWalletHealth(healthyWallet, EMPTY_RENT, CALM_PULSE)
    expect(evalRes.score).toBe(100)
    expect(evalRes.flags).toHaveLength(0)

    const mood = resolveCaretakerMood(
      { walletSummary: healthyWallet, rentScan: EMPTY_RENT, marketPulse: CALM_PULSE, displayName: 'abhay.skr' },
      evalRes,
    )
    expect(mood.mood).toBe('happy')
    expect(mood.message).toContain('abhay.skr')
  })

  it('returns alert mood when trapped rent is found and wallet has no critical risks', () => {
    const healthyWallet: WalletSummaryResponse = {
      address: '11111111111111111111111111111111',
      totalValueUsd: 1000,
      totalHoldings: 2,
      realizedPnlUsd: 0,
      unrealizedPnlUsd: 0,
      holdings: [SOL_HOLDING, USDC_HOLDING],
      lastUpdatedAt: '2026-12-07T00:00:00Z',
      attribution: 'Powered by CoinGecko',
    }
    const rentFound: RentScanResult = {
      emptyAccounts: [
        {
          address: 'TokenAcct1',
          mint: 'Mint1',
          programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
          lamports: 2_039_280,
          isToken2022: false,
        },
        {
          address: 'TokenAcct2',
          mint: 'Mint2',
          programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
          lamports: 2_039_280,
          isToken2022: false,
        },
      ],
      emptyAccountCount: 2,
      reclaimableLamports: 4_078_560,
      reclaimableSol: 0.00407856,
    }

    const evalRes = evaluateWalletHealth(healthyWallet, rentFound, CALM_PULSE)
    expect(evalRes.score).toBe(100)
    expect(evalRes.flags.map((f) => f.code)).toContain('RENT_CLAIMABLE')

    const mood = resolveCaretakerMood(
      { walletSummary: healthyWallet, rentScan: rentFound, marketPulse: CALM_PULSE },
      evalRes,
    )
    expect(mood.mood).toBe('alert')
    expect(mood.ctaAction).toBe('reclaim')
  })

  it('returns worried mood on thin-pool exposure and high concentration', () => {
    const riskyWallet: WalletSummaryResponse = {
      address: '11111111111111111111111111111111',
      totalValueUsd: 100,
      totalHoldings: 2,
      realizedPnlUsd: 0,
      unrealizedPnlUsd: -30, // -30% drawdown
      holdings: [
        { ...THIN_MEME_HOLDING, valueUsd: 70 }, // 70% concentration + thin liquidity
        { ...SOL_HOLDING, valueUsd: 30 },
      ],
      lastUpdatedAt: '2026-12-07T00:00:00Z',
      attribution: 'Powered by CoinGecko',
    }

    const evalRes = evaluateWalletHealth(riskyWallet, EMPTY_RENT, CALM_PULSE)
    expect(evalRes.flags.map((f) => f.code)).toEqual(['THIN_LIQUIDITY', 'HIGH_CONCENTRATION', 'HEAVY_DRAWDOWN'])
    // 100 - 25 (thin) - 20 (concentration) - 15 (drawdown) = 40
    expect(evalRes.score).toBe(40)

    const mood = resolveCaretakerMood(
      { walletSummary: riskyWallet, rentScan: EMPTY_RENT, marketPulse: CALM_PULSE },
      evalRes,
    )
    expect(mood.mood).toBe('worried')
    expect(mood.ctaAction).toBe('inspect_risk')
    expect(mood.primaryRiskMint).toBe(THIN_MEME_HOLDING.mint)
  })

  it('prioritizes celebrating above worried and alert when active', () => {
    const riskyWallet: WalletSummaryResponse = {
      address: '11111111111111111111111111111111',
      totalValueUsd: 100,
      totalHoldings: 1,
      realizedPnlUsd: 0,
      unrealizedPnlUsd: 0,
      holdings: [{ ...THIN_MEME_HOLDING, valueUsd: 100 }],
      lastUpdatedAt: '2026-12-07T00:00:00Z',
      attribution: 'Powered by CoinGecko',
    }
    const evalRes = evaluateWalletHealth(riskyWallet, EMPTY_RENT, CALM_PULSE)
    const mood = resolveCaretakerMood(
      { walletSummary: riskyWallet, rentScan: EMPTY_RENT, marketPulse: CALM_PULSE, isCelebrating: true },
      evalRes,
    )
    expect(mood.mood).toBe('celebrating')
  })

  it('triggers MARKET_VOLATILITY on extreme fear or trending overlap and classifies dust', () => {
    const deadDust: WalletHolding = {
      ...THIN_MEME_HOLDING,
      symbol: 'DUST',
      valueUsd: 0.5,
      liquidityUsd: 100,
    }
    const fearPulse: MarketPulseResponse = {
      ...CALM_PULSE,
      fearAndGreed: { value: 15, label: 'extreme_fear', timestamp: 1700000000000 },
    }
    const wallet: WalletSummaryResponse = {
      address: '11111111111111111111111111111111',
      totalValueUsd: 500.5,
      totalHoldings: 2,
      realizedPnlUsd: 0,
      unrealizedPnlUsd: 0,
      holdings: [USDC_HOLDING, deadDust],
      lastUpdatedAt: '2026-12-07T00:00:00Z',
      attribution: 'Powered by CoinGecko',
    }

    const evalRes = evaluateWalletHealth(wallet, EMPTY_RENT, fearPulse)
    expect(evalRes.score).toBe(95)
    expect(evalRes.flags.map((f) => f.code)).toEqual(['MARKET_VOLATILITY'])
    expect(evalRes.deadDustHoldings).toHaveLength(1)
    expect(classifyHoldingTier(deadDust)).toBe('dead_dust')

    const chipReply = buildDialogueChipReply('market_pulse', wallet, EMPTY_RENT, fearPulse, evalRes)
    expect(chipReply.message).toContain('15/100')
    expect(chipReply.message).toContain('WIF / SOL')
  })

  it('maps moods, scanning state, and dialogue chips to wally.glb animations', () => {
    expect(
      resolveWallyAnimation({ mood: 'celebrating', healthScore: 100, isScanningOrLoading: true, activeChip: null }),
    ).toBe('Mixamo_Twist_Dance')
    expect(
      resolveWallyAnimation({ mood: 'happy', healthScore: 100, isScanningOrLoading: true, activeChip: null }),
    ).toBe('Wally_Idle')
    expect(
      resolveWallyAnimation({
        mood: 'happy',
        healthScore: 100,
        isScanningOrLoading: true,
        activeChip: 'scan_rent',
      }),
    ).toBe('Mixamo_Nervously_Look_Around')
    expect(
      resolveWallyAnimation({ mood: 'worried', healthScore: 30, isScanningOrLoading: false, activeChip: null }),
    ).toBe('Mixamo_Hook_Punch')
    expect(
      resolveWallyAnimation({ mood: 'worried', healthScore: 55, isScanningOrLoading: false, activeChip: null }),
    ).toBe('Mixamo_Sad_Idle')
    expect(
      resolveWallyAnimation({ mood: 'alert', healthScore: 90, isScanningOrLoading: false, activeChip: null }),
    ).toBe('Mixamo_Nervously_Look_Around')
    expect(
      resolveWallyAnimation({ mood: 'sleeping', healthScore: 100, isScanningOrLoading: false, activeChip: null }),
    ).toBe('Wally_Idle')
    expect(
      resolveWallyAnimation({ mood: 'happy', healthScore: 100, isScanningOrLoading: false, activeChip: null }),
    ).toBe('Mixamo_Happy_Idle')
    expect(
      resolveWallyAnimation({
        mood: 'happy',
        healthScore: 100,
        isScanningOrLoading: false,
        activeChip: 'scan_rent',
        hasRentClaimable: true,
      }),
    ).toBe('Mixamo_Happy_Idle')
    expect(pickReactionAnimation(0)).toBe('Wally_Hello')
    expect(pickReactionAnimation(1)).toBe('Idle')
    expect(pickReactionAnimation(2)).toBe('Wally_Hello')
    expect(pickCompanionTapReaction(0)).toBe('Wally_Hello')
    expect(pickCompanionTapReaction(1)).toBe('Mixamo_Acknowledging')
    expect(pickCompanionTapReaction(2)).toBe('Happy')
    expect(pickCompanionTapReaction(5)).toBe('Mixamo_Twist_Dance')
    expect(shouldShowMouth('Idle')).toBe(false)
    expect(shouldShowMouth('Sleep')).toBe(false)
    expect(shouldShowMouth('Happy')).toBe(true)
    expect(shouldShowMouth('Surprised')).toBe(true)
    expect(shouldShowTears('Idle')).toBe(false)
    expect(shouldShowTears('Surprised')).toBe(false)
    expect(shouldShowTears('Sad')).toBe(true)
  })
})
