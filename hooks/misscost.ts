import type { Config, Sample, Ttl } from '../types'
import { formatTokens } from './meter'
import { PRICES_AS_OF, formatUsd, priceFor, priceKey, unverifiedNote } from './prices'
import type { Price } from './prices'
import { resolveTtl } from './ttl'

/**
 * What the miss and next-message figures need: whether the dollar figures are switched on
 * (the Cost estimate switch, off by default), the TTL whose write price applies, and how
 * that TTL is known. Token counts are always shown; dollars only when `on`.
 */
export type CostCtx = { on: boolean; ttl: Ttl | null; basis: string }

/** The context from the config and the samples; an unknown TTL is priced as 5m and says so. */
export function costCtx(config: Config, samples: readonly Sample[], on: boolean): CostCtx {
  const r = resolveTtl(config, samples)
  return { on, ttl: r.ttl, basis: r.ttl === null ? 'TTL unknown, 5m write price used' : `${r.ttl} TTL, ${r.kind}` }
}

const writeRate = (p: Price, ttl: Ttl | null): number => (ttl === '1h' ? p.write1h : p.write5m)
const note = (c: CostCtx, model: string): string => `estimate, ${c.basis}, list prices as of ${PRICES_AS_OF}${unverifiedNote(model)}`

/**
 * What a request's cache writes cost beyond reading the same tokens from cache:
 * written x (write price - read price), in USD; null with no price for the model.
 */
export function missExtraUsd(s: Sample, ttl: Ttl | null): number | null {
  const p = priceFor(s)
  return p === null ? null : (s.written * (writeRate(p, ttl) - p.read)) / 1_000_000
}

/** One line for a miss or partial hit: tokens re-cached always, the extra cost only with the switch on. */
export function missCostLine(s: Sample, c: CostCtx, cause: string | null = null): string {
  const tokens = `Re-cached ${formatTokens(s.written)} tokens.`
  if (!c.on) return tokens
  const usd = missExtraUsd(s, c.ttl)
  if (usd === null) return `${tokens} No price for ${priceKey(s.model)}; no dollar figure.`

  // A compaction writes a new summary that is paid for either way, so the extra is an upper bound.
  if (cause === 'compaction') return `${tokens} Up to ${formatUsd(usd)} more than reading them from cache; an upper bound, as it includes the new summary (${note(c, s.model)}).`

  return `${tokens} About ${formatUsd(usd)} more than reading them from cache (${note(c, s.model)}).`
}

/**
 * The next message's context: what the last main-conversation response left to re-send
 * (read + written + uncached + output, the host's own definition), your new prompt not counted.
 * Tokens always; the cold and warm cost only with the switch on. Empty with no main request.
 */
export function nextMessageLines(samples: readonly Sample[], c: CostCtx): string[] {
  const last = [...samples].reverse().find(s => s.agentId === undefined && s.state === 'data')
  if (last === undefined) return []
  const ctx = last.read + last.written + last.uncached + last.output
  const lines = [`Next message re-sends about ${formatTokens(ctx)} tokens (context only, not your new prompt).`]
  if (!c.on) return lines
  const p = priceFor(last)
  if (p === null) return [...lines, `No price for ${priceKey(last.model)}; no dollar figure.`]
  const cold = (ctx * writeRate(p, c.ttl)) / 1_000_000
  const warm = (ctx * p.read) / 1_000_000
  lines.push(`About ${formatUsd(cold)} if the cache has expired, ${formatUsd(warm)} if it is warm (${note(c, last.model)}).`)

  return lines
}
