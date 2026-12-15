import { beforeEach, describe, expect, it, vi } from 'vitest'

import { clearCache } from '../src/lib/cache.js'
import { parseSolanaAddress } from '../src/lib/solana.js'
import { handleRequest } from '../src/handler.js'
import type { Env } from '../src/types.js'

const VALID_WALLET = 'So11111111111111111111111111111111111111112'
const VALID_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const SYSTEM_PROGRAM = '11111111111111111111111111111111'

const baseEnv: Env = {
  COINGECKO_API_KEY: 'cg-test-analyst-key',
  COINGECKO_API_BASE_URL: 'https://pro-api.coingecko.com/api/v3',
}

describe('parseSolanaAddress', () => {
  it('accepts valid 32-byte Base58 Solana public keys', () => {
    expect(parseSolanaAddress(VALID_WALLET)).toBe(VALID_WALLET)
    expect(parseSolanaAddress(VALID_MINT)).toBe(VALID_MINT)
    expect(parseSolanaAddress(SYSTEM_PROGRAM)).toBe(SYSTEM_PROGRAM)
  })

  it('rejects invalid Base58 strings and wrong byte lengths', () => {
    expect(parseSolanaAddress(null)).toBeNull()
    expect(parseSolanaAddress('')).toBeNull()
    expect(parseSolanaAddress('not-a-solana-pubkey')).toBeNull()
    expect(parseSolanaAddress('0OIl11111111111111111111111111111111')).toBeNull()
    expect(parseSolanaAddress('1111111111111111111111111111111')).toBeNull()
    expect(parseSolanaAddress('ffffffffffffffffffffffffffffffffffffffffffff')).toBeNull()
  })
})

describe('wally-proxy', () => {
  beforeEach(() => {
    clearCache()
    vi.restoreAllMocks()
  })

  it('GET /health returns ok payload', async () => {
    const res = await handleRequest(new Request('https://proxy.test/health'), baseEnv)
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ ok: true, service: 'wally-proxy' })
  })

  it('GET /api/health alias also works', async () => {
    const res = await handleRequest(new Request('https://proxy.test/api/health'), baseEnv)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, service: 'wally-proxy' })
  })

  it('GET /wallet-summary returns 400 on missing or invalid pubkey', async () => {
    const missing = await handleRequest(new Request('https://proxy.test/wallet-summary'), baseEnv)
    expect(missing.status).toBe(400)

    const invalid = await handleRequest(
      new Request('https://proxy.test/wallet-summary?address=not-a-solana-pubkey'),
      baseEnv,
    )
    expect(invalid.status).toBe(400)
  })

  it('GET /wallet-summary normalizes CoinGecko balances, null price/balance fallback, and PnL', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString()
      const headers = new Headers(init?.headers)
      expect(headers.get('x-cg-pro-api-key')).toBe('cg-test-analyst-key')

      if (url.includes('/balances')) {
        return new Response(
          JSON.stringify({
            data: {
              id: VALID_WALLET,
              type: 'wallet_balance',
              attributes: {
                wallet_address: VALID_WALLET,
                total_value_usd: '125.5',
                total_holdings: 2,
                networks: [
                  {
                    network: 'solana',
                    value_usd: '125.5',
                    holdings: 2,
                    last_updated_at: '2026-12-07T17:00:00Z',
                  },
                ],
                balances: [
                  {
                    network: 'solana',
                    address: VALID_MINT,
                    token_type: 'spl',
                    name: 'USD Coin',
                    symbol: 'USDC',
                    decimals: 6,
                    coingecko_coin_id: 'usd-coin',
                    balance_raw: '125500000',
                    balance: '125.5',
                    price_usd: '1.0',
                    value_usd: '125.5',
                    h24_price_change_percentage: '0.01',
                    total_reserve_in_usd: '50000000',
                  },
                  {
                    network: 'solana',
                    address: 'DeadDustMint11111111111111111111111111111111',
                    token_type: 'spl',
                    name: 'Dead Token',
                    symbol: 'DEAD',
                    decimals: 6,
                    coingecko_coin_id: null,
                    balance_raw: '2500000',
                    balance: null,
                    price_usd: null,
                    value_usd: null,
                    h24_price_change_percentage: null,
                    total_reserve_in_usd: null,
                  },
                ],
              },
            },
          }),
          { status: 200 },
        )
      }

      if (url.includes('/pnl')) {
        return new Response(
          JSON.stringify({
            data: {
              id: VALID_WALLET,
              type: 'wallet_pnl',
              attributes: {
                wallet_address: VALID_WALLET,
                total_realized_pnl_usd: '42.25',
                total_unrealized_pnl_usd: '-10.5',
                total_tokens: 3,
                networks: [],
              },
            },
          }),
          { status: 200 },
        )
      }

      throw new Error(`Unexpected URL: ${url}`)
    })

    const res = await handleRequest(
      new Request(`https://proxy.test/wallet-summary?address=${VALID_WALLET}`),
      baseEnv,
      fetcher,
    )

    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=15')
    const json = (await res.json()) as Record<string, unknown>

    expect(json).toMatchObject({
      address: VALID_WALLET,
      totalValueUsd: 125.5,
      totalHoldings: 2,
      realizedPnlUsd: 42.25,
      unrealizedPnlUsd: -10.5,
      attribution: 'Powered by CoinGecko',
    })

    const holdings = json.holdings as Array<Record<string, unknown>>
    expect(holdings).toHaveLength(2)
    expect(holdings[0]).toMatchObject({
      mint: VALID_MINT,
      symbol: 'USDC',
      balance: 125.5,
      priceUsd: 1,
      valueUsd: 125.5,
      liquidityUsd: 50000000,
    })
    expect(holdings[1]).toMatchObject({
      symbol: 'DEAD',
      balance: 2.5,
      priceUsd: 0,
      valueUsd: 0,
      priceChange24h: 0,
      liquidityUsd: 0,
    })

    // Second call uses TTL cache and does not invoke upstream CoinGecko again
    const callsBefore = fetcher.mock.calls.length
    const cachedRes = await handleRequest(
      new Request(`https://proxy.test/wallet-summary?address=${VALID_WALLET}`),
      baseEnv,
      fetcher,
    )
    expect(cachedRes.status).toBe(200)
    expect(fetcher.mock.calls.length).toBe(callsBefore)
  })

  it('GET /wallet-summary returns graceful 200 for empty/fresh Solana wallet', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response('Not Found', { status: 404 }))

    const res = await handleRequest(
      new Request(`https://proxy.test/wallet-summary?address=${VALID_WALLET}`),
      baseEnv,
      fetcher,
    )

    expect(res.status).toBe(200)
    const json = (await res.json()) as Record<string, unknown>
    expect(json).toMatchObject({
      address: VALID_WALLET,
      totalValueUsd: 0,
      totalHoldings: 0,
      realizedPnlUsd: 0,
      unrealizedPnlUsd: 0,
      holdings: [],
    })
  })

  it('GET /market-pulse slices top 10 trending pools and falls back fear & greed on failure', async () => {
    const pools = Array.from({ length: 12 }, (_, idx) => ({
      id: `solana_pool_${idx}`,
      type: 'pool',
      attributes: {
        address: `PoolAddress${idx}`,
        name: `TOKEN${idx} / SOL`,
        base_token_price_usd: '0.5',
        fdv_usd: '1000000',
        market_cap_usd: null,
        price_change_percentage: { h24: '25.5' },
        volume_usd: { h24: String(100000 - idx * 1000) },
        reserve_in_usd: '250000',
      },
      relationships: {
        base_token: { data: { id: `solana_Mint${idx}`, type: 'token' } },
      },
    }))

    const included = pools.map((_, idx) => ({
      id: `solana_Mint${idx}`,
      type: 'token',
      attributes: {
        address: `Mint${idx}`,
        name: `Token ${idx}`,
        symbol: `TOK${idx}`,
        image_url: `https://img.example/${idx}.png`,
      },
    }))

    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('trending_pools')) {
        return new Response(JSON.stringify({ data: pools, included }), { status: 200 })
      }
      if (url.includes('fear_and_greed_chart')) {
        return new Response('Upstream Error', { status: 503 })
      }
      throw new Error(`Unexpected URL: ${url}`)
    })

    const res = await handleRequest(new Request('https://proxy.test/market-pulse'), baseEnv, fetcher)
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=60')

    const json = (await res.json()) as {
      fearAndGreed: { value: number; label: string; timestamp: number | null }
      trendingPools: Array<{ baseTokenSymbol: string | null; priceChange24h: number }>
    }

    expect(json.fearAndGreed).toEqual({ value: 50, label: 'neutral', timestamp: null })
    expect(json.trendingPools).toHaveLength(10)
    expect(json.trendingPools[0]?.baseTokenSymbol).toBe('TOK0')
    expect(json.trendingPools[0]?.priceChange24h).toBe(25.5)
  })

  it('GET /market-pulse parses latest Fear & Greed tuple', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('trending_pools')) {
        return new Response(JSON.stringify({ data: [], included: [] }), { status: 200 })
      }
      if (url.includes('fear_and_greed_chart')) {
        return new Response(
          JSON.stringify({
            fear_and_greed: [
              [1792281600000, 22, 'extreme_fear'],
              [1792368000000, 28, 'extreme_fear'],
            ],
          }),
          { status: 200 },
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    })

    const res = await handleRequest(new Request('https://proxy.test/market-pulse'), baseEnv, fetcher)
    expect(res.status).toBe(200)
    const json = (await res.json()) as {
      fearAndGreed: { value: number; label: string; timestamp: number | null }
    }
    expect(json.fearAndGreed).toEqual({
      value: 28,
      label: 'extreme_fear',
      timestamp: 1792368000000,
    })
  })

  it('GET /token-audit validates mint and aggregates security + top 10 holders', async () => {
    const bad = await handleRequest(new Request('https://proxy.test/token-audit?mint=bad'), baseEnv)
    expect(bad.status).toBe(400)

    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.endsWith(`/tokens/${VALID_MINT}/info`)) {
        return new Response(
          JSON.stringify({
            data: {
              id: `solana_${VALID_MINT}`,
              type: 'token',
              attributes: {
                address: VALID_MINT,
                name: 'USD Coin',
                symbol: 'USDC',
                decimals: 6,
                image_url: 'https://img.example/usdc.png',
                coingecko_coin_id: 'usd-coin',
                gt_score: 95,
                gt_verified: true,
                mint_authority: 'yes',
                freeze_authority: 'yes',
                is_honeypot: false,
                is_nsfw: false,
                holders: { count: 1500000 },
                developer_address: null,
                developer_holding_percentage: '0.5',
                websites: ['https://centre.io'],
                twitter_handle: 'circle',
              },
            },
          }),
          { status: 200 },
        )
      }
      if (url.includes('/top_holders')) {
        return new Response(
          JSON.stringify({
            data: {
              id: `solana_${VALID_MINT}`,
              type: 'top_holder',
              attributes: {
                last_updated_at: '2026-12-07T17:00:00Z',
                holders: [
                  {
                    rank: 1,
                    address: 'Holder1',
                    label: 'Exchange',
                    amount: '100',
                    percentage: '12.345',
                    value: '100',
                  },
                  {
                    rank: 2,
                    address: 'Holder2',
                    label: null,
                    amount: '50',
                    percentage: '7.655',
                    value: '50',
                  },
                ],
              },
            },
          }),
          { status: 200 },
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    })

    const res = await handleRequest(
      new Request(`https://proxy.test/token-audit?mint=${VALID_MINT}`),
      baseEnv,
      fetcher,
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=60')

    const json = (await res.json()) as Record<string, unknown>
    expect(json).toMatchObject({
      mint: VALID_MINT,
      symbol: 'USDC',
      mintAuthority: 'yes',
      freezeAuthority: 'yes',
      isHoneypot: false,
      gtScore: 95,
      gtVerified: true,
      holdersCount: 1500000,
      top10HolderPercent: 20,
      developerHoldingPercent: 0.5,
      attribution: 'Powered by CoinGecko',
    })
  })

  it('handles OPTIONS preflight and 404/405 responses', async () => {
    const preflight = await handleRequest(
      new Request('https://proxy.test/wallet-summary', { method: 'OPTIONS' }),
      baseEnv,
    )
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('Access-Control-Allow-Methods')).toContain('GET')

    const wrongMethod = await handleRequest(
      new Request('https://proxy.test/health', { method: 'POST' }),
      baseEnv,
    )
    expect(wrongMethod.status).toBe(405)

    const notFound = await handleRequest(
      new Request('https://proxy.test/unknown-route', { method: 'POST' }),
      baseEnv,
    )
    expect(notFound.status).toBe(404)
  })

  it('POST /rpc forwards allowlisted JSON-RPC methods to SOLANA_MAINNET_RPC_URL and blocks disallowed methods', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toBe('https://rpc.test.example')
      expect(init?.method).toBe('POST')
      return new Response(
        JSON.stringify({ jsonrpc: '2.0', id: 1, result: { context: { slot: 123 }, value: 500000000 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const rpcEnv: Env = {
      ...baseEnv,
      SOLANA_MAINNET_RPC_URL: 'https://rpc.test.example',
    }

    const okRes = await handleRequest(
      new Request('https://proxy.test/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'getBalance',
          params: ['vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg'],
        }),
      }),
      rpcEnv,
      fetcher,
    )

    expect(okRes.status).toBe(200)
    const okJson = (await okRes.json()) as { result: { value: number } }
    expect(okJson.result.value).toBe(500000000)

    const blockedRes = await handleRequest(
      new Request('https://proxy.test/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'requestAirdrop',
          params: ['vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg', 1000000000],
        }),
      }),
      rpcEnv,
      fetcher,
    )
    expect(blockedRes.status).toBe(400)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('GET /news normalizes CoinGecko news articles and forwards coin_id filter', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString()
      const headers = new Headers(init?.headers)
      expect(headers.get('x-cg-pro-api-key')).toBe('cg-test-analyst-key')
      expect(url).toContain('/news?')
      expect(url).toContain('coin_id=solana')
      expect(url).toContain('per_page=5')

      return new Response(
        JSON.stringify([
          {
            title: 'Solana DEX Volume Hits Monthly High',
            url: 'https://www.coingecko.com/en/news/solana-dex-volume',
            image: 'https://assets.coingecko.com/articles/images/1/large/test.png',
            author: 'CoinGecko Team',
            posted_at: '2026-12-08T14:00:00Z',
            type: 'news',
            source_name: 'CoinGecko',
            related_coin_ids: ['solana'],
          },
        ]),
        { status: 200 },
      )
    })

    const res = await handleRequest(
      new Request('https://proxy.test/news?coin_id=solana&per_page=5'),
      baseEnv,
      fetcher,
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=120')

    const json = (await res.json()) as { articles: Array<Record<string, unknown>>; attribution: string }
    expect(json.attribution).toBe('Powered by CoinGecko')
    expect(json.articles).toHaveLength(1)
    expect(json.articles[0]).toMatchObject({
      title: 'Solana DEX Volume Hits Monthly High',
      sourceName: 'CoinGecko',
      type: 'news',
      relatedCoinIds: ['solana'],
    })
  })

  it('GET /wallet-trades validates address, from/to pairing, and 30-day window', async () => {
    const badAddr = await handleRequest(
      new Request('https://proxy.test/wallet-trades?address=bad-addr'),
      baseEnv,
    )
    expect(badAddr.status).toBe(400)

    const onlyFrom = await handleRequest(
      new Request(`https://proxy.test/wallet-trades?address=${VALID_WALLET}&from=2026-12-01`),
      baseEnv,
    )
    expect(onlyFrom.status).toBe(400)

    const over30d = await handleRequest(
      new Request(
        `https://proxy.test/wallet-trades?address=${VALID_WALLET}&from=2026-10-01&to=2026-12-01`,
      ),
      baseEnv,
    )
    expect(over30d.status).toBe(400)
  })

  it('GET /wallet-trades normalizes trades, enriches via tokens/multi, and returns nextCursor', async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/wallets/') && url.includes('/trades')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'trade-1',
                type: 'trade',
                attributes: {
                  tx_hash: '5xTxHash1111111111111111111111111111111111111',
                  block_number: 310000000,
                  block_timestamp: '2026-12-15T10:00:00Z',
                  kind: 'buy',
                  volume_in_usd: '250.5',
                  from_token_address: VALID_WALLET,
                  to_token_address: VALID_MINT,
                  from_token_amount: '1.25',
                  to_token_amount: '250.5',
                  price_from_in_usd: '200.4',
                  price_to_in_usd: '1.0',
                },
                relationships: {
                  pool: { data: { id: 'solana_PoolAddr111', type: 'pool' } },
                  dex: { data: { id: 'raydium', type: 'dex' } },
                },
              },
            ],
            meta: { next_cursor: 'cursor-page-2' },
          }),
          { status: 200 },
        )
      }

      if (url.includes('/tokens/multi/')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: `solana_${VALID_WALLET}`,
                type: 'token',
                attributes: {
                  address: VALID_WALLET,
                  name: 'Wrapped SOL',
                  symbol: 'SOL',
                  image_url: 'https://assets.coingecko.com/sol.png',
                  price_usd: '210.0',
                  total_reserve_in_usd: '90000000',
                },
              },
              {
                id: `solana_${VALID_MINT}`,
                type: 'token',
                attributes: {
                  address: VALID_MINT,
                  name: 'USD Coin',
                  symbol: 'USDC',
                  image_url: 'https://assets.coingecko.com/usdc.png',
                  price_usd: '1.0',
                  total_reserve_in_usd: '50000000',
                },
              },
            ],
          }),
          { status: 200 },
        )
      }

      return new Response('Not found', { status: 404 })
    })

    const res = await handleRequest(
      new Request(`https://proxy.test/wallet-trades?address=${VALID_WALLET}&per_page=25`),
      baseEnv,
      fetcher,
    )
    expect(res.status).toBe(200)
    const json = (await res.json()) as {
      address: string
      nextCursor: string | null
      trades: Array<Record<string, unknown>>
      attribution: string
    }
    expect(json.address).toBe(VALID_WALLET)
    expect(json.nextCursor).toBe('cursor-page-2')
    expect(json.attribution).toBe('Powered by CoinGecko')
    expect(json.trades).toHaveLength(1)
    expect(json.trades[0]).toMatchObject({
      id: 'trade-1',
      kind: 'buy',
      dex: 'Raydium',
      poolAddress: 'PoolAddr111',
      volumeUsd: 250.5,
      fromToken: {
        mint: VALID_WALLET,
        symbol: 'SOL',
        currentPriceUsd: 210,
      },
      toToken: {
        mint: VALID_MINT,
        symbol: 'USDC',
        reserveUsd: 50000000,
      },
    })
  })

  it('GET /wallet-trades returns empty trades list on upstream 404', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response('Not found', { status: 404 }))
    const res = await handleRequest(
      new Request(`https://proxy.test/wallet-trades?address=${VALID_WALLET}`),
      baseEnv,
      fetcher,
    )
    expect(res.status).toBe(200)
    const json = (await res.json()) as { trades: unknown[]; nextCursor: string | null }
    expect(json.trades).toEqual([])
    expect(json.nextCursor).toBeNull()
  })
})
