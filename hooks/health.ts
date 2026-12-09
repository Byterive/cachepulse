import type { Marker, Sample, Ttl } from '../types'
import { classify } from './classify'
import type { Cause } from './classify'
import { GOOD, MUTED, ORANGE, RED, WARN } from './style'

/** Requests the grade looks at: the newest main-conversation requests that carried token counts. */
export const WINDOW = 10
/** Fewer counted requests than this: no grade. */
export const MIN_COUNTED = 3
/** Read share at or above this over the window is healthy; at or above DRIFT_AT is drifting; below is poor. Heuristics, not Claude Code's own. */
export const HEALTHY_AT = 0.9
export const DRIFT_AT = 0.8
/** A request whose read share fell this far (0..1) from the one before is a cliff. */
export const CLIFF_DROP = 0.5

/** Misses with these causes are rebuilds Claude Code or the user made on purpose, or a lapsed TTL: not held against the grade. */
const EXPECTED: readonly Cause[] = ['first-request', 'new-session', 'clear', 'compaction', 'model-change', 'ttl-expired']

export type Level = 'healthy' | 'drifting' | 'poor' | 'nodata'

export type Health = {
  level: Level
  /** A counted request in the window fell CLIFF_DROP or more from the request before it. */
  cliff: boolean
  /** Token-weighted read share of the counted requests; null with no grade. */
  share: number | null
  /** Requests that count toward the grade. */
  counted: number
  /** Requests in the window left out as expected rebuilds. */
  expected: number
}

/**
 * Session cache health from the main conversation's samples and markers, inferred from
 * CachePulse's own counts (Claude Code's own verdict is not readable by a mod).
 * Subagent samples are ignored. Expected rebuilds are left out and counted.
 */
export function cacheHealth(samples: readonly Sample[], markers: readonly Marker[], ttl: Ttl | null): Health {
  const idx: number[] = []
  samples.forEach((s, i) => {
    if (s.agentId === undefined && s.state === 'data' && s.hitShare !== null) idx.push(i)
  })
  const window = idx.slice(-WINDOW)
  let read = 0
  let total = 0
  let counted = 0
  let expected = 0
  let cliff = false
  for (const i of window) {
    const cur = samples[i] as Sample
    const verdict = classify(samples, markers, i, ttl)
    const isExpected = verdict !== null && verdict.kind !== 'hit' && verdict.cause !== null && EXPECTED.includes(verdict.cause)
    if (isExpected) {
      expected++
      continue
    }
    counted++
    read += cur.read
    total += cur.read + cur.written + cur.uncached
    const before = idx[idx.indexOf(i) - 1]
    const prev = before === undefined ? undefined : samples[before]
    if (prev !== undefined && prev.hitShare !== null && cur.hitShare !== null && prev.hitShare - cur.hitShare >= CLIFF_DROP) cliff = true
  }
  if (counted < MIN_COUNTED || total === 0) return { level: 'nodata', cliff, share: null, counted, expected }
  const share = read / total
  const level: Level = share >= HEALTHY_AT ? 'healthy' : share >= DRIFT_AT ? 'drifting' : 'poor'

  return { level, cliff, share, counted, expected }
}

const NAMES: Record<Level, string> = { healthy: 'Healthy', drifting: 'Drifting', poor: 'Poor', nodata: 'Not enough data' }

export function healthColor(h: Health): string {
  if (h.level === 'nodata') return MUTED
  if (h.level === 'poor') return RED
  if (h.cliff) return ORANGE

  return h.level === 'drifting' ? WARN : GOOD
}

/** The band's short word: nothing while healthy with no cliff, or without a grade. */
export function healthWord(h: Health): string | null {
  if (h.level === 'nodata' || h.level === 'healthy') return h.cliff ? 'Cliff' : null

  return h.cliff ? `${NAMES[h.level]}, cliff` : NAMES[h.level]
}

/** Pane lines: the grade with its basis, then what was left out. Always labelled inferred. */
export function healthLines(h: Health): string[] {
  const left = h.expected === 0 ? '' : ` ${h.expected} expected rebuild(s) left out.`
  if (h.level === 'nodata') {
    return [`Not enough data: ${h.counted} of ${MIN_COUNTED} requests needed (inferred).${left}`]
  }
  const pct = ((h.share ?? 0) * 100).toFixed(1)
  const lines = [`${NAMES[h.level]}: ${pct}% read over the last ${h.counted} counted request(s) (inferred).${left}`]
  if (h.cliff) lines.push(`Cliff: one request's read share fell ${Math.round(CLIFF_DROP * 100)} points or more.`)

  return lines
}
