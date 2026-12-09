import type { Config, Sample } from '../types'
import { resolveTtl } from './ttl'
import { expiryToast } from './warn'

export { TOAST_MS } from './warn'

/** What register.tsx keeps in its warnedFor atom: the gap and lead already toasted. */
export type Warned = { at: number; lead: number } | null

/**
 * Timer step: the toast due for this idle gap before the TTL runs out, or null.
 * register.tsx reads the values, shows the toast and records it.
 */
export function dueToast(list: readonly Sample[], now: number, config: Config, on: boolean, warned: Warned) {
  return expiryToast(list, now, resolveTtl(config, list), on, warned)
}

/** Shown once per load when the saved-settings file cannot be read; the meter keeps working on defaults. */
export const STORE_TOAST =
  "CachePulse could not read its saved settings, so it uses defaults and will not save changes. Deleting its file in Claude Code's plugins/store folder repairs this."
export const STORE_TOAST_MS = 20_000
