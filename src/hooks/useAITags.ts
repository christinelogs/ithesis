import { useState, useEffect, useRef } from 'react'

interface AITagsCache {
  tags: string[]
  timestamp: number
}

// In-memory cache by thesisId (session lifetime)
const tagsCache = new Map<number, AITagsCache>()
// In-flight requests deduplication by content key
const inflight = new Map<string, Promise<string[]>>()
const CACHE_DURATION = 24 * 60 * 60 * 1000 // 24 hours
const REQUEST_TIMEOUT_MS = 10000 // 10s

// Concurrency limiter to avoid too many simultaneous AI requests
const MAX_CONCURRENT_REQUESTS = 3
let activeRequests = 0
const queueResolvers: Array<() => void> = []
async function withConcurrency<T>(fn: () => Promise<T>): Promise<T> {
  if (activeRequests >= MAX_CONCURRENT_REQUESTS) {
    await new Promise<void>((resolve) => queueResolvers.push(resolve))
  }
  activeRequests++
  try {
    return await fn()
  } finally {
    activeRequests--
    const next = queueResolvers.shift()
    if (next) next()
  }
}

function simpleHash(input: string): string {
  let hash = 5381
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash) ^ input.charCodeAt(i)
  }
  // Convert to unsigned and base36 for compactness
  return (hash >>> 0).toString(36)
}

function makeContentKey(thesisId: number | null, title: string, abstract: string, keywords: string) {
  return `${thesisId ?? 0}|${title.trim()}|${abstract.trim()}|${keywords.trim()}`
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit, timeoutMs: number, controller: AbortController) {
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(input, { ...init, signal: controller.signal })
    return res
  } finally {
    clearTimeout(timeoutId)
  }
}

interface UseAITagsResult {
  tags: string[]
  loading: boolean
  error: string | null
}

/**
 * Custom hook to fetch and cache AI-generated tags for a thesis
 * Tags are cached per thesis ID to avoid redundant API calls.
 * 
 * Now analyzes the full PDF document for maximum accuracy.
 */
export function useAITags(
  thesisId: number | null,
  title: string,
  abstract: string,
  keywords: string,
  options?: { enabled?: boolean; preferDirect?: boolean }
): UseAITagsResult {
  const [tags, setTags] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const lastKeyRef = useRef<string>('')

  useEffect(() => {
    // Reset state when thesis changes
    setTags([])
    setError(null)

    const enabled = options?.enabled ?? true
    const preferDirect = options?.preferDirect ?? false

    // Don't fetch if no thesis ID or disabled
    if (!thesisId || !enabled) {
      return
    }

    const contentKey = makeContentKey(thesisId, title, abstract, keywords)
    lastKeyRef.current = contentKey
    const lsKey = `ai_enrich_cache:${simpleHash(contentKey)}`

    // Check cache first
    const cached = tagsCache.get(thesisId)
    const now = Date.now()
    
    if (cached && (now - cached.timestamp) < CACHE_DURATION) {
      setTags(cached.tags)
      return
    }

    try {
      const raw = localStorage.getItem(lsKey)
      if (raw) {
        const parsed = JSON.parse(raw) as { tags: string[]; ts: number }
        if (Array.isArray(parsed?.tags) && now - parsed.ts < CACHE_DURATION) {
          setTags(parsed.tags)
          tagsCache.set(thesisId, { tags: parsed.tags, timestamp: parsed.ts })
          return
        }
      }
    } catch {}

    // Cancel any pending request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    // Fetch tags from API - now with thesis_id for PDF analysis
    const fetchTags = async () => {
      setLoading(true)
      setError(null)

      const controller = new AbortController()
      abortControllerRef.current = controller

      const run = async (): Promise<string[]> => {
        // Prefer direct enrichment first if requested (faster for list cards)
        if (preferDirect) {
          try {
            const directFirst = await fetchWithTimeout('http://127.0.0.1:8000/api/nlp/enrich', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                thesis_id: thesisId,
                title: title.trim(),
                abstract: abstract.trim(),
                keywords: keywords.trim()
              })
            }, REQUEST_TIMEOUT_MS, controller)
            if (directFirst.ok) {
              const df = await directFirst.json().catch(() => ({}))
              return Array.isArray(df?.tags) ? df.tags.slice(0, 3) : []
            }
          } catch (e: any) {
            if (e?.name === 'AbortError') throw e
            // Fall through to queue-first flow
          }
        }

        // First try async queue endpoint
        try {
          const res = await fetchWithTimeout('http://127.0.0.1:8000/api/nlp/enrich/queue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              thesis_id: thesisId,
              title: title.trim(),
              abstract: abstract.trim(),
              keywords: keywords.trim()
            })
          }, REQUEST_TIMEOUT_MS, controller)

          if (res.status === 200) {
            const data = await res.json().catch(() => ({}))
            const aiTags = Array.isArray(data?.result?.tags) ? data.result.tags.slice(0, 3) : []
            return aiTags
          }

          if (res.status === 202) {
            const data = await res.json().catch(() => ({}))
            const jobId = data?.jobId
            if (jobId) {
              // Use SSE for real-time updates instead of polling
              return new Promise<string[]>((resolve, reject) => {
                const eventSource = new EventSource(`http://127.0.0.1:8000/api/nlp/enrich/sse/${jobId}`)
                    const timeoutId = setTimeout(() => {
                  eventSource.close()
                  reject(new Error('SSE timeout'))
                    }, 15000) // shorter max wait

                    // Ensure we close SSE if the request is aborted (component unmounted / refetch)
                    const onAbort = () => {
                      try { eventSource.close() } catch {}
                      reject(new Error('aborted'))
                    }
                    controller.signal.addEventListener('abort', onAbort)
                
                eventSource.onmessage = (event) => {
                  try {
                    const parsed = JSON.parse(event.data)
                    if (parsed.status === 'done' && Array.isArray(parsed?.result?.tags)) {
                      clearTimeout(timeoutId)
                      eventSource.close()
                          controller.signal.removeEventListener('abort', onAbort)
                      resolve(parsed.result.tags.slice(0, 3))
                    } else if (parsed.status === 'timeout' || parsed.status === 'disabled') {
                      clearTimeout(timeoutId)
                      eventSource.close()
                          controller.signal.removeEventListener('abort', onAbort)
                      reject(new Error(parsed.error || 'Job timeout or disabled'))
                    }
                  } catch (e) {
                    // Ignore parse errors, continue listening
                  }
                }
                
                eventSource.onerror = () => {
                  clearTimeout(timeoutId)
                  eventSource.close()
                      controller.signal.removeEventListener('abort', onAbort)
                  // Fallback to polling if SSE fails
                  const pollFallback = async () => {
                        const started = Date.now()
                        while (Date.now() - started < 2000) {
                          await new Promise((r) => setTimeout(r, 400))
                      try {
                        const st = await fetchWithTimeout(`http://127.0.0.1:8000/api/nlp/enrich/status/${jobId}`, {
                          method: 'GET'
                        }, REQUEST_TIMEOUT_MS, controller)
                        if (st.ok) {
                          const sdata = await st.json().catch(() => ({}))
                          if (sdata?.status === 'done' && Array.isArray(sdata?.result?.tags)) {
                            return sdata.result.tags.slice(0, 3)
                          }
                        }
                      } catch {}
                    }
                    throw new Error('Polling fallback timeout')
                  }
                  pollFallback().then(resolve).catch(reject)
                }
              })
            }
          }
        } catch (e: any) {
          if (e?.name === 'AbortError') throw e
          // Fall through to direct endpoint
        }

        // Fallback: direct synchronous endpoint (with timeout)
        const direct = await fetchWithTimeout('http://127.0.0.1:8000/api/nlp/enrich', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            thesis_id: thesisId,
            title: title.trim(),
            abstract: abstract.trim(),
            keywords: keywords.trim()
          })
        }, REQUEST_TIMEOUT_MS, controller)

        if (!direct.ok) throw new Error('Failed to fetch AI tags')
        const d = await direct.json().catch(() => ({}))
        return Array.isArray(d?.tags) ? d.tags.slice(0, 3) : []
      }

      try {
        const existing = inflight.get(contentKey)
        const promise = existing ?? withConcurrency(run)
        if (!existing) inflight.set(contentKey, promise)
        const aiTags = await promise

        // Cache in-memory and localStorage
        tagsCache.set(thesisId, { tags: aiTags, timestamp: now })
        try {
          localStorage.setItem(lsKey, JSON.stringify({ tags: aiTags, ts: now }))
        } catch {}

        // Only apply if latest request
        if (lastKeyRef.current === contentKey) {
          setTags(aiTags)
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        console.error('Error fetching AI tags:', err)
        setError('Failed to load tags')
      } finally {
        inflight.delete(contentKey)
        setLoading(false)
      }
    }

    fetchTags()

    // Cleanup function
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [thesisId, title, abstract, keywords, options?.enabled, options?.preferDirect])

  return { tags, loading, error }
}

