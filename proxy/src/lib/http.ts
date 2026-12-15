import type { Env } from '../types.js'

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

export function getEnvFromProcess(): Env {
  return {
    COINGECKO_API_KEY: process.env.COINGECKO_API_KEY,
    COINGECKO_API_BASE_URL: process.env.COINGECKO_API_BASE_URL,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
    SOLANA_MAINNET_RPC_URL: process.env.SOLANA_MAINNET_RPC_URL,
    SEEKER_DEV_ALLOWLIST: process.env.SEEKER_DEV_ALLOWLIST,
    SIWS_SECRET: process.env.SIWS_SECRET,
  }
}

export function getAllowedOrigins(env: Env): string[] {
  return (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

export function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const allowedOrigins = getAllowedOrigins(env)
  const origin = request.headers.get('Origin')

  let allowOrigin = '*'
  if (allowedOrigins.length > 0) {
    allowOrigin = origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0]!
  } else if (origin) {
    allowOrigin = origin
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

export function isOriginAllowed(request: Request, env: Env): boolean {
  const allowedOrigins = getAllowedOrigins(env)
  if (allowedOrigins.length === 0) return true
  const origin = request.headers.get('Origin')
  if (!origin) return true
  return allowedOrigins.includes(origin)
}

export function jsonResponse(
  data: unknown,
  options: {
    status?: number
    cacheSeconds?: number
    corsHeaders?: Record<string, string>
    extraHeaders?: Record<string, string>
  } = {},
): Response {
  const { status = 200, cacheSeconds = 0, corsHeaders = {}, extraHeaders = {} } = options

  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control':
        cacheSeconds > 0
          ? `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds}`
          : 'no-store',
      ...corsHeaders,
      ...extraHeaders,
    },
  })
}

export function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return fallback
    const parsed = Number(trimmed)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  return fallback
}
