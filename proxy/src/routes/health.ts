import type { HealthResponse } from '../types.js'
import { jsonResponse } from '../lib/http.js'

export function handleHealth(corsHeaders: Record<string, string>): Response {
  const body: HealthResponse = {
    ok: true,
    service: 'wally-proxy',
  }
  return jsonResponse(body, { status: 200, corsHeaders })
}
