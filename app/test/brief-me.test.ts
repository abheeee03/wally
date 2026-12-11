import { describe, expect, it } from 'vitest'

import { buildWallyBriefReadouts, getBriefSignalSummary, pickWallyBriefReadout } from '@/features/caretaker/brief-me'
import { evaluateWalletHealth } from '@/features/caretaker/health-engine'
import type { CryptoNewsItem, MarketPulseResponse, WalletSummaryResponse } from '@/services/proxy-client'

const SAMPLE_WALLET: WalletSummaryResponse = {
  address: 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg',
  totalValueUsd: 500,
  totalHoldings: 2,
  realizedPnlUsd: -12,
  unrealizedPnlUsd: 25,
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
      liquidityUsd: 15_000,
    },
  ],
  lastUpdatedAt: '2026-12-08T12:00:00Z',
  attribution: 'Powered by CoinGecko',
}

const SAMPLE_PULSE: MarketPulseResponse = {
  fearAndGreed: { value: 23, label: 'extreme_fear', timestamp: 1796601600000 },
  trendingPools: [
    {
      poolAddress: 'pool-safe',
      name: 'JUP / SOL',
      baseTokenMint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
      baseTokenSymbol: 'JUP',
      baseTokenName: 'Jupiter',
      baseTokenImageUrl: null,
      priceUsd: 1.05,
      priceChange24h: 14.2,
      volume24hUsd: 4_200_000,
      liquidityUsd: 650_000,
      fdvUsd: 1_000_000_000,
      marketCapUsd: 900_000_000,
    },
  ],
  updatedAt: '2026-12-08T12:00:00Z',
  attribution: 'Powered by CoinGecko',
}

const SAMPLE_ARTICLES: CryptoNewsItem[] = [
  {
    title: 'Solana DEX volume surges as memecoin traders rotate into deeper pools',
    url: 'https://www.coingecko.com/news/sample',
    imageUrl: null,
    author: 'CoinGecko',
    postedAt: '2026-12-08T11:30:00Z',
    type: 'news',
    sourceName: 'CoinGecko News',
    relatedCoinIds: ['solana'],
  },
]

describe('brief-me', () => {
  it('signals Roast Me with pulse dot when thin-pool risk exists', () => {
    const evaluation = evaluateWalletHealth(SAMPLE_WALLET, null, SAMPLE_PULSE)
    const signal = getBriefSignalSummary({
      evaluation,
      marketPulse: SAMPLE_PULSE,
      articles: SAMPLE_ARTICLES,
    })

    expect(signal.hasFreshInsightOrRisk).toBe(true)
    expect(signal.hasRisk).toBe(true)
    expect(signal.buttonLabel).toBe('Roast Me')
    expect(signal.buttonSublabel).toContain('MMEME')
  })

  it('calls out riskiest thin-pool bag first and cycles CoinGecko /insights readouts', () => {
    const evaluation = evaluateWalletHealth(SAMPLE_WALLET, null, SAMPLE_PULSE)
    const readouts = buildWallyBriefReadouts({
      walletSummary: SAMPLE_WALLET,
      evaluation,
      marketPulse: SAMPLE_PULSE,
      articles: SAMPLE_ARTICLES,
      rentScan: null,
    })

    expect(readouts[0]?.mode).toBe('roast')
    expect(readouts[0]?.heroHeadline).toContain('MMEME')
    expect(readouts[0]?.wallyAnimation).toBe('Mixamo_Hook_Punch')
    expect(readouts[0]?.inspectMint).toBe('ThinMint111111111111111111111111111111111')

    const second = pickWallyBriefReadout({
      walletSummary: SAMPLE_WALLET,
      evaluation,
      marketPulse: SAMPLE_PULSE,
      articles: SAMPLE_ARTICLES,
      rentScan: null,
      index: 1,
    })
    expect(second.mode).toBe('brief')
    expect(second.badge).toBe('CoinGecko /insights')
  })

  it('switches to Brief Me when wallet is clean and insights are available', () => {
    const cleanWallet: WalletSummaryResponse = {
      ...SAMPLE_WALLET,
      totalValueUsd: 300,
      holdings: [SAMPLE_WALLET.holdings[0]!],
    }
    const calmPulse: MarketPulseResponse = {
      ...SAMPLE_PULSE,
      fearAndGreed: { value: 56, label: 'greed', timestamp: 1796601600000 },
    }
    const evaluation = evaluateWalletHealth(cleanWallet, null, calmPulse)
    const signal = getBriefSignalSummary({
      evaluation,
      marketPulse: calmPulse,
      articles: SAMPLE_ARTICLES,
    })

    expect(signal.hasFreshInsightOrRisk).toBe(true)
    expect(signal.hasRisk).toBe(false)
    expect(signal.buttonLabel).toBe('Brief Me')
  })
})
