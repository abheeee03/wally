import { describe, expect, it } from 'vitest'

import { evaluateWalletHealth } from '../src/features/caretaker/health-engine'
import {
  buildBagInsights,
  buildTradeCoachReport,
  classifyTrenchMover,
  extractBagCoinFilters,
  selectBagNewsArticles,
} from '../src/features/caretaker/insights-engine'
import type {
  CryptoNewsItem,
  MarketPulseResponse,
  TrendingPoolItem,
  WalletSummaryResponse,
} from '../src/services/proxy-client'

const SAMPLE_WALLET: WalletSummaryResponse = {
  address: 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg',
  totalValueUsd: 500,
  totalHoldings: 2,
  realizedPnlUsd: -24.5,
  unrealizedPnlUsd: 12,
  holdings: [
    {
      network: 'solana',
      mint: 'So11111111111111111111111111111111111111112',
      tokenType: 'native',
      name: 'Solana',
      symbol: 'SOL',
      decimals: 9,
      coingeckoCoinId: 'solana',
      balanceRaw: '2000000000',
      balance: 2,
      priceUsd: 150,
      valueUsd: 300,
      priceChange24h: 4.5,
      liquidityUsd: 120_000_000,
    },
    {
      network: 'solana',
      mint: 'ThinMint111111111111111111111111111111111',
      tokenType: 'spl',
      name: 'MicroMeme',
      symbol: 'MMEME',
      decimals: 6,
      coingeckoCoinId: 'micromeme',
      balanceRaw: '100000000',
      balance: 100,
      priceUsd: 2,
      valueUsd: 200,
      priceChange24h: 32.0,
      liquidityUsd: 18_000,
    },
  ],
  lastUpdatedAt: '2026-12-08T12:00:00Z',
  attribution: 'Powered by CoinGecko',
}

const SAMPLE_PULSE: MarketPulseResponse = {
  fearAndGreed: { value: 22, label: 'extreme_fear', timestamp: 1796601600000 },
  trendingPools: [],
  updatedAt: '2026-12-08T12:00:00Z',
  attribution: 'Powered by CoinGecko',
}

describe('insights-engine', () => {
  it('classifies thin vs deep Solana movers accurately', () => {
    const thinPool: TrendingPoolItem = {
      poolAddress: 'pool-1',
      name: 'RUG / SOL',
      baseTokenMint: 'mint-1',
      baseTokenSymbol: 'RUG',
      baseTokenName: 'Rug',
      baseTokenImageUrl: null,
      priceUsd: 0.001,
      priceChange24h: 420,
      volume24hUsd: 80_000,
      liquidityUsd: 12_000,
      fdvUsd: 100_000,
      marketCapUsd: null,
    }
    const deepPool: TrendingPoolItem = {
      ...thinPool,
      poolAddress: 'pool-2',
      name: 'JUP / SOL',
      priceChange24h: 18,
      liquidityUsd: 540_000,
    }

    expect(classifyTrenchMover(thinPool).tier).toBe('risky')
    expect(classifyTrenchMover(deepPool)).toMatchObject({ tier: 'safe', badge: 'Deep Safe' })
  })

  it('extracts held CoinGecko filters and flags thin bag risks', () => {
    const evaluation = evaluateWalletHealth(SAMPLE_WALLET, null, SAMPLE_PULSE)
    const filters = extractBagCoinFilters(SAMPLE_WALLET)
    const insights = buildBagInsights({
      walletSummary: SAMPLE_WALLET,
      evaluation,
      marketPulse: SAMPLE_PULSE,
    })

    expect(filters.map((f) => f.label)).toContain('SOL')
    expect(filters.map((f) => f.label)).toContain('MMEME')
    expect(insights[0]?.tone).toBe('warning')
    expect(insights[0]?.inspectMint).toBe('ThinMint111111111111111111111111111111111')
  })

  it('flags rapid revenge-trading bursts within 15 minutes', () => {
    const evaluation = evaluateWalletHealth(SAMPLE_WALLET, null, SAMPLE_PULSE)
    const nowSec = 1_800_000_000
    const report = buildTradeCoachReport({
      activity: [
        { signature: 's1', blockTime: nowSec - 120, hasError: false },
        { signature: 's2', blockTime: nowSec - 360, hasError: false },
        { signature: 's3', blockTime: nowSec - 620, hasError: false },
      ],
      walletSummary: SAMPLE_WALLET,
      marketPulse: SAMPLE_PULSE,
      evaluation,
      nowSec,
    })

    expect(report.rapidBurstCount).toBe(2)
    expect(report.statusLabel).toBe('Cooldown Needed')
    expect(report.summaryLine).toContain('3 Solana swaps/txs this week')
    expect(report.summaryLine).toContain('-$24.50')
  })

  it('selects bag-matched articles for All Bags and exact coin feed when filtered', () => {
    const filters = extractBagCoinFilters(SAMPLE_WALLET)
    const solArticle: CryptoNewsItem = {
      title: 'Solana staking hits new high',
      url: 'https://example.com/sol',
      imageUrl: null,
      author: 'CoinGecko',
      postedAt: '2026-12-08T10:00:00Z',
      type: 'news',
      sourceName: 'CoinGecko News',
      relatedCoinIds: ['solana'],
    }
    const btcArticle: CryptoNewsItem = {
      title: 'Bitcoin ETF inflows continue',
      url: 'https://example.com/btc',
      imageUrl: null,
      author: 'CoinGecko',
      postedAt: '2026-12-08T11:00:00Z',
      type: 'news',
      sourceName: 'CoinGecko News',
      relatedCoinIds: ['bitcoin'],
    }
    const bagSpecificArticle: CryptoNewsItem = {
      title: 'MicroMeme liquidity update',
      url: 'https://example.com/mmeme',
      imageUrl: null,
      author: 'CoinGecko',
      postedAt: '2026-12-08T09:00:00Z',
      type: 'news',
      sourceName: 'CoinGecko News',
      relatedCoinIds: ['micromeme'],
    }

    const allBags = selectBagNewsArticles({
      selectedCoinId: null,
      bagCoinArticles: [bagSpecificArticle, solArticle],
      allArticles: [btcArticle, solArticle],
      coinFilters: filters,
    })
    expect(allBags.map((a) => a.url)).toEqual(['https://example.com/sol', 'https://example.com/mmeme'])

    const filteredOnly = selectBagNewsArticles({
      selectedCoinId: 'micromeme',
      bagCoinArticles: [bagSpecificArticle],
      allArticles: [btcArticle, solArticle],
      coinFilters: filters,
    })
    expect(filteredOnly.map((a) => a.url)).toEqual(['https://example.com/mmeme'])
  })
})
