import { HttpError, jsonResponse } from '../lib/http.js'
import { issueSiwsChallenge, verifySeekerChallenge, type SgtMintLookup } from '../lib/siws.js'
import type { Env } from '../types.js'

export function handleSiwsNonce(env: Env, corsHeaders: Record<string, string>): Response {
  const payload = issueSiwsChallenge(Date.now(), env)
  return jsonResponse(payload, { status: 200, cacheSeconds: 0, corsHeaders })
}

export async function handleSiwsVerify(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
  lookupSgtMints?: SgtMintLookup,
): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    throw new HttpError(400, 'Invalid JSON payload.')
  }

  const result = await verifySeekerChallenge(
    body,
    env,
    lookupSgtMints ? { lookupSgtMints } : {},
  )

  return jsonResponse(result, { status: 200, cacheSeconds: 0, corsHeaders })
}
