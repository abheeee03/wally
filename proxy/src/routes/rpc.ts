import type { Env } from '../types.js'
import type { Fetcher } from '../lib/coingecko.js'
import { HttpError, jsonResponse } from '../lib/http.js'

const DEFAULT_MAINNET_RPC_URL = 'https://api.mainnet-beta.solana.com'
const MAX_RPC_BODY_BYTES = 256 * 1024
const MAX_BATCH_SIZE = 10

const ALLOWED_RPC_METHODS = new Set<string>([
  'getAccountInfo',
  'getBalance',
  'getBlock',
  'getBlockHeight',
  'getBlockTime',
  'getEpochInfo',
  'getFeeForMessage',
  'getGenesisHash',
  'getHealth',
  'getLatestBlockhash',
  'getMinimumBalanceForRentExemption',
  'getMultipleAccounts',
  'getProgramAccounts',
  'getRecentPrioritizationFees',
  'getSignaturesForAddress',
  'getSignatureStatuses',
  'getSlot',
  'getTokenAccountBalance',
  'getTokenAccountsByOwner',
  'getTokenSupply',
  'getTransaction',
  'getVersion',
  'isBlockhashValid',
  'sendTransaction',
  'simulateTransaction',
])

interface JsonRpcPayload {
  jsonrpc?: unknown
  method?: unknown
}

function validateJsonRpcItem(item: unknown): void {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    throw new HttpError(400, 'Invalid JSON-RPC request object')
  }
  const rpc = item as JsonRpcPayload
  if (rpc.jsonrpc !== '2.0' || typeof rpc.method !== 'string' || !rpc.method.trim()) {
    throw new HttpError(400, 'JSON-RPC 2.0 request with valid method is required')
  }
  if (!ALLOWED_RPC_METHODS.has(rpc.method)) {
    throw new HttpError(400, `RPC method "${rpc.method}" is not allowlisted`)
  }
}

export async function handleRpc(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  fetcher: Fetcher = fetch,
): Promise<Response> {
  const rawBody = await request.text()
  if (!rawBody || rawBody.length > MAX_RPC_BODY_BYTES) {
    throw new HttpError(400, 'RPC payload missing or exceeds size limit')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    throw new HttpError(400, 'Invalid JSON body')
  }

  if (Array.isArray(parsed)) {
    if (parsed.length === 0 || parsed.length > MAX_BATCH_SIZE) {
      throw new HttpError(400, `RPC batch must contain 1 to ${MAX_BATCH_SIZE} requests`)
    }
    for (const item of parsed) {
      validateJsonRpcItem(item)
    }
  } else {
    validateJsonRpcItem(parsed)
  }

  const rpcUrl = env.SOLANA_MAINNET_RPC_URL?.trim() || DEFAULT_MAINNET_RPC_URL
  const upstream = await fetcher(rpcUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: rawBody,
  })

  if (!upstream.ok) {
    const details = await upstream.text().catch(() => '')
    throw new HttpError(
      upstream.status >= 500 ? 502 : upstream.status,
      `Upstream Solana RPC error (${upstream.status})`,
      details.slice(0, 300),
    )
  }

  const responseData = (await upstream.json()) as unknown
  return jsonResponse(responseData, {
    status: 200,
    cacheSeconds: 0,
    corsHeaders,
  })
}
