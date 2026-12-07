/**
 * Bounded in-memory TTL cache for warm Vercel serverless instances.
 * Edge-wide caching is handled via `Cache-Control: s-maxage=...` headers on HTTP responses.
 */

interface CacheEntry<T> {
  value: T
  expiresAt: number
}

const MAX_CACHE_ENTRIES = 1000
const store = new Map<string, CacheEntry<unknown>>()

export function clearCache(): void {
  store.clear()
}

export async function withTtlCache<T>(
  cacheKey: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
): Promise<{ data: T; cacheHit: boolean }> {
  const now = Date.now()
  const existing = store.get(cacheKey) as CacheEntry<T> | undefined

  if (existing && existing.expiresAt > now) {
    return { data: existing.value, cacheHit: true }
  }

  if (existing) {
    store.delete(cacheKey)
  }

  const data = await loader()

  if (ttlSeconds > 0) {
    if (store.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = store.keys().next().value
      if (oldestKey !== undefined) {
        store.delete(oldestKey)
      }
    }
    store.set(cacheKey, {
      value: data,
      expiresAt: now + ttlSeconds * 1000,
    })
  }

  return { data, cacheHit: false }
}
