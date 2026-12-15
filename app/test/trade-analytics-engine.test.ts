import { describe, expect, it } from 'vitest'

import {
  buildTradeDnaReport,
  detectTiltClusters,
  evaluateActivePosition,
  evaluateTradeOutcome,
} from '@/features/trades/trade-analytics-engine'
import type { NormalizedWalletTrade, WalletHolding, WalletSummaryResponse } from '@/services/proxy-client'

const SOL_MINT = 'So11111111111111111111111111111111111111112'
const TOKEN_A = 'TokenAMint1111111111111111111111111111111111'

function makeTrade(
  overrides: Partial<NormalizedWalletTrade> & {
    execPrice?: number | null
    spotPrice?: number | null
    reserveUsd?: number | null
  } = {},
): NormalizedWalletTrade {
  const { execPrice = 1, spotPrice = 1, reserveUsd = 120_000, ...rest } = overrides
  return {
    id: 't1',
    txHash: 'tx1',
    blockNumber: 100,
    timestamp: '2026-12-15T10:00:00Z',
    kind: 'buy',
    poolAddress: 'pool1',
    dex: 'Raydium',
    volumeUsd: 200,
    fromToken: {
      mint: SOL_MINT,
      symbol: 'SOL',
      name: 'Solana',
      imageUrl: null,
      amount: 1,
      executionPriceUsd: 200,
      currentPriceUsd: 200,
      reserveUsd: 50_000_000,
    },
    toToken: {
      mint: TOKEN_A,
      symbol: 'ALPHA',
      name: 'Alpha Token',
      imageUrl: null,
      amount: 200,
      executionPriceUsd: execPrice,
      currentPriceUsd: spotPrice,
      reserveUsd,
    },
    ...rest,
  }
}

describe('trade-analytics-engine', () => {
  it('evaluateTradeOutcome classifies buy and sell outcomes with valid moods & animations', () => {
    const sniper = evaluateTradeOutcome(makeTrade({ kind: 'buy', execPrice: 1, spotPrice: 1.4 }))
    expect(sniper.verdict).toBe('sniper_entry')
    expect(sniper.mood).toBe('celebrating')
    expect(sniper.angles).toHaveLength(3)

    const underwater = evaluateTradeOutcome(makeTrade({ kind: 'buy', execPrice: 1, spotPrice: 0.7 }))
    expect(underwater.verdict).toBe('underwater')
    expect(underwater.mood).toBe('worried')

    const thinApe = evaluateTradeOutcome(makeTrade({ kind: 'buy', execPrice: 1, spotPrice: 1.02, reserveUsd: 18_000 }))
    expect(thinApe.verdict).toBe('thin_ape')
    expect(thinApe.mood).toBe('alert')

    const dodged = evaluateTradeOutcome(
      makeTrade({
        kind: 'sell',
        fromToken: {
          mint: TOKEN_A,
          symbol: 'ALPHA',
          name: 'Alpha Token',
          imageUrl: null,
          amount: 200,
          executionPriceUsd: 1,
          currentPriceUsd: 0.6,
          reserveUsd: 80_000,
        },
        toToken: {
          mint: SOL_MINT,
          symbol: 'SOL',
          name: 'Solana',
          imageUrl: null,
          amount: 1,
          executionPriceUsd: 200,
          currentPriceUsd: 200,
          reserveUsd: 50_000_000,
        },
      }),
    )
    expect(dodged.verdict).toBe('dodged_rug')
    expect(dodged.mood).toBe('celebrating')

    const paperHands = evaluateTradeOutcome(
      makeTrade({
        kind: 'sell',
        fromToken: {
          mint: TOKEN_A,
          symbol: 'ALPHA',
          name: 'Alpha Token',
          imageUrl: null,
          amount: 200,
          executionPriceUsd: 1,
          currentPriceUsd: 1.6,
          reserveUsd: 80_000,
        },
        toToken: {
          mint: SOL_MINT,
          symbol: 'SOL',
          name: 'Solana',
          imageUrl: null,
          amount: 1,
          executionPriceUsd: 200,
          currentPriceUsd: 200,
          reserveUsd: 50_000_000,
        },
      }),
    )
    expect(paperHands.verdict).toBe('paper_hands')
    expect(paperHands.mood).toBe('worried')
  })

  it('evaluateActivePosition classifies holdings cleanly', () => {
    const baseHolding: WalletHolding = {
      network: 'solana',
      mint: TOKEN_A,
      tokenType: 'spl',
      name: 'Alpha',
      symbol: 'ALPHA',
      decimals: 6,
      coingeckoCoinId: null,
      balanceRaw: '100',
      balance: 100,
      priceUsd: 2,
      valueUsd: 200,
      priceChange24h: 10,
      liquidityUsd: 100_000,
    }

    const sniper = evaluateActivePosition(baseHolding, {
      mint: TOKEN_A,
      realizedPnlUsd: 0,
      unrealizedPnlUsd: 60,
      totalBuyUsd: 140,
      totalSellUsd: 0,
    })
    expect(sniper.tag).toBe('Sniper')
    expect(sniper.mood).toBe('celebrating')

    const protect = evaluateActivePosition(
      { ...baseHolding, liquidityUsd: 25_000 },
      { mint: TOKEN_A, realizedPnlUsd: 0, unrealizedPnlUsd: 20, totalBuyUsd: 100, totalSellUsd: 0 },
    )
    expect(protect.tag).toBe('Protect Gains')

    const thinTrap = evaluateActivePosition(
      { ...baseHolding, liquidityUsd: 20_000 },
      { mint: TOKEN_A, realizedPnlUsd: 0, unrealizedPnlUsd: -10, totalBuyUsd: 100, totalSellUsd: 0 },
    )
    expect(thinTrap.tag).toBe('Thin Trap')
    expect(thinTrap.mood).toBe('worried')
  })

  it('detectTiltClusters: 2 swaps in 15m = false; 3 in 14m = true; 3 over 20m = false', () => {
    const twoIn15m = detectTiltClusters([
      makeTrade({ id: 'a1', timestamp: '2026-12-15T10:00:00Z' }),
      makeTrade({ id: 'a2', timestamp: '2026-12-15T10:10:00Z' }),
    ])
    expect(twoIn15m.clusters).toHaveLength(0)
    expect(twoIn15m.clusterTradeIds.size).toBe(0)

    const threeIn14m = detectTiltClusters([
      makeTrade({ id: 'b1', timestamp: '2026-12-15T10:00:00Z', volumeUsd: 100 }),
      makeTrade({ id: 'b2', timestamp: '2026-12-15T10:07:00Z', volumeUsd: 150 }),
      makeTrade({ id: 'b3', timestamp: '2026-12-15T10:14:00Z', volumeUsd: 200 }),
    ])
    expect(threeIn14m.clusters).toHaveLength(1)
    expect(threeIn14m.clusters[0]!.count).toBe(3)
    expect(threeIn14m.clusters[0]!.totalVolumeUsd).toBe(450)
    expect(threeIn14m.clusterTradeIds.has('b1')).toBe(true)
    expect(threeIn14m.clusterTradeIds.has('b2')).toBe(true)
    expect(threeIn14m.clusterTradeIds.has('b3')).toBe(true)

    const threeOver20m = detectTiltClusters([
      makeTrade({ id: 'c1', timestamp: '2026-12-15T10:00:00Z' }),
      makeTrade({ id: 'c2', timestamp: '2026-12-15T10:10:00Z' }),
      makeTrade({ id: 'c3', timestamp: '2026-12-15T10:20:00Z' }),
    ])
    expect(threeOver20m.clusters).toHaveLength(0)
    expect(threeOver20m.clusterTradeIds.size).toBe(0)
  })

  it('buildTradeDnaReport computes dexBreakdown, winRatePct, bestPlay, worstPlay, and archetype', () => {
    const trades = [
      makeTrade({
        id: 't1',
        dex: 'Raydium',
        volumeUsd: 300,
        execPrice: 1,
        spotPrice: 1.5,
        timestamp: '2026-12-15T09:00:00Z',
      }),
      makeTrade({
        id: 't2',
        dex: 'Raydium',
        volumeUsd: 100,
        execPrice: 1,
        spotPrice: 0.6,
        timestamp: '2026-12-15T10:00:00Z',
      }),
      makeTrade({
        id: 't3',
        dex: 'Meteora',
        volumeUsd: 200,
        execPrice: 1,
        spotPrice: 1.25,
        timestamp: '2026-12-15T11:00:00Z',
      }),
    ]
    const summary: WalletSummaryResponse = {
      address: SOL_MINT,
      totalValueUsd: 1000,
      totalHoldings: 2,
      realizedPnlUsd: 180,
      unrealizedPnlUsd: 90,
      tokenPnl: [
        { mint: 'm1', realizedPnlUsd: 200, unrealizedPnlUsd: 0, totalBuyUsd: 300, totalSellUsd: 500 },
        { mint: 'm2', realizedPnlUsd: 50, unrealizedPnlUsd: 40, totalBuyUsd: 100, totalSellUsd: 150 },
        { mint: 'm3', realizedPnlUsd: -70, unrealizedPnlUsd: 0, totalBuyUsd: 150, totalSellUsd: 80 },
      ],
      holdings: [],
      lastUpdatedAt: '2026-12-15T11:00:00Z',
      attribution: 'Powered by CoinGecko',
    }

    const report = buildTradeDnaReport(trades, summary)
    expect(report.totalSwaps).toBe(3)
    expect(report.buyCount).toBe(3)
    expect(report.winRatePct).toBe(67)
    expect(report.dexBreakdown[0]?.dex).toBe('Raydium')
    expect(report.dexBreakdown[0]?.count).toBe(2)
    expect(report.bestPlay?.trade.id).toBe('t1')
    expect(report.worstPlay?.trade.id).toBe('t2')
    expect(report.archetype).toBe('Cold-Blooded Sniper')
  })
})
