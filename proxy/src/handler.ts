import type { Env } from './types.js'
import type { Fetcher } from './lib/coingecko.js'
import {
  buildCorsHeaders,
  HttpError,
  isOriginAllowed,
  jsonResponse,
} from './lib/http.js'
import { handleHealth } from './routes/health.js'
import { handleMarketPulse } from './routes/market-pulse.js'
import { handleNews } from './routes/news.js'
import { handleRpc } from './routes/rpc.js'
import { handleTokenAudit } from './routes/token-audit.js'
import { handleWalletSummary } from './routes/wallet-summary.js'
import { handleWalletTrades } from './routes/wallet-trades.js'

function normalizePathname(pathname: string): string {
  const withoutApiPrefix = pathname.startsWith('/api/')
    ? pathname.slice('/api'.length)
    : pathname === '/api'
      ? '/'
      : pathname
  return withoutApiPrefix.length > 1
    ? withoutApiPrefix.replace(/\/+$/, '')
    : withoutApiPrefix
}

export async function handleRequest(
  request: Request,
  env: Env,
  fetcher: Fetcher = fetch,
): Promise<Response> {
  const corsHeaders = buildCorsHeaders(request, env)

  if (!isOriginAllowed(request, env)) {
    return jsonResponse(
      { error: 'Origin not allowed' },
      { status: 403, corsHeaders },
    )
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...corsHeaders,
        'Cache-Control': 'no-store',
      },
    })
  }

  const pathname = normalizePathname(new URL(request.url).pathname)

  try {
    if (request.method === 'GET' && pathname === '/health') {
      return handleHealth(corsHeaders)
    }

    if (request.method === 'GET' && pathname === '/wallet-summary') {
      return await handleWalletSummary(request, env, corsHeaders, fetcher)
    }

    if (request.method === 'GET' && pathname === '/wallet-trades') {
      return await handleWalletTrades(request, env, corsHeaders, fetcher)
    }

    if (request.method === 'GET' && pathname === '/market-pulse') {
      return await handleMarketPulse(env, corsHeaders, fetcher)
    }

    if (request.method === 'GET' && pathname === '/news') {
      return await handleNews(request, env, corsHeaders, fetcher)
    }

    if (request.method === 'GET' && pathname === '/token-audit') {
      return await handleTokenAudit(request, env, corsHeaders, fetcher)
    }

    if (request.method === 'POST' && pathname === '/rpc') {
      return await handleRpc(request, env, corsHeaders, fetcher)
    }

    if (request.method === 'POST' && pathname === '/siws/nonce') {
      const { handleSiwsNonce } = await import('./routes/siws.js')
      return handleSiwsNonce(env, corsHeaders)
    }

    if (request.method === 'POST' && pathname === '/siws/verify') {
      const { handleSiwsVerify } = await import('./routes/siws.js')
      return await handleSiwsVerify(request, env, corsHeaders)
    }

    if (
      pathname === '/health' ||
      pathname === '/wallet-summary' ||
      pathname === '/wallet-trades' ||
      pathname === '/market-pulse' ||
      pathname === '/news' ||
      pathname === '/token-audit' ||
      pathname === '/rpc' ||
      pathname === '/siws/nonce' ||
      pathname === '/siws/verify'
    ) {
      return jsonResponse(
        { error: `Method ${request.method} not allowed` },
        { status: 405, corsHeaders },
      )
    }

    return jsonResponse(
      { error: 'Not found' },
      { status: 404, corsHeaders },
    )
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse(
        { error: err.message },
        { status: err.status, corsHeaders },
      )
    }

    console.error('Unhandled proxy error:', err)
    return jsonResponse(
      { error: 'Internal proxy error' },
      { status: 500, corsHeaders },
    )
  }
}
