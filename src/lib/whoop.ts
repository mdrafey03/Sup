import type { WhoopDay } from '../../worker/src/whoop'
import { dayIndexOf, fromDateKey, weekKeyOf } from './dates'
import { blankFitnessDay, blankWeek } from './factory'
import { deriveKeys } from './sync/crypto'
import { SYNC_URL, useSync } from './sync/runtime'
import type { Member } from './types'

/**
 * WHOOP in the app. Everything goes through the sync service, which holds the WHOOP
 * access and answers only to this hub's sync login. So WHOOP needs sync switched on.
 */

export type WhoopError = 'no_sync' | 'not_configured' | 'pending' | 'reauthorize' | 'limit' | 'offline' | 'server'

export class WhoopFailure extends Error {
  readonly kind: WhoopError
  constructor(kind: WhoopError) {
    super(kind)
    this.kind = kind
  }
}

export const WHOOP_MESSAGES: Record<WhoopError, string> = {
  no_sync: 'Turn on sync in Settings first: WHOOP connects through it.',
  not_configured: 'The WHOOP connection isn’t switched on on the sync service yet.',
  pending: 'Waiting for the WHOOP account owner to approve.',
  reauthorize: 'WHOOP access ended. Connect again to resume.',
  limit: 'The WHOOP app has reached its member limit (10 until WHOOP reviews it).',
  offline: 'No connection. Try again when you’re online.',
  server: 'WHOOP didn’t answer. Try again in a minute.',
}

async function call(path: string, init: RequestInit = {}) {
  const code = useSync.getState().code
  if (!SYNC_URL || !code) throw new WhoopFailure('no_sync')
  const { token } = await deriveKeys(code)
  let response: Response
  try {
    response = await fetch(`${SYNC_URL}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers } })
  } catch {
    throw new WhoopFailure('offline')
  }
  if (response.ok) return response
  const body = (await response.json().catch(() => ({}))) as { error?: string }
  if (response.status === 503) throw new WhoopFailure('not_configured')
  if (response.status === 403) throw new WhoopFailure('limit')
  if (body.error === 'pending' || body.error === 'reauthorize') throw new WhoopFailure(body.error)
  throw new WhoopFailure('server')
}

export async function createWhoopLink() {
  return (await (await call('/v1/whoop/links', { method: 'POST' })).json()) as { linkId: string; authUrl: string }
}

export async function fetchWhoopDays(linkId: string, days = 14) {
  return (await (await call(`/v1/whoop/links/${linkId}/data?days=${days}`)).json()) as {
    name: string | null
    days: WhoopDay[]
    /** False when the link was approved before steps and calories were added. */
    cycles?: boolean
  }
}

export async function removeWhoopLink(linkId: string) {
  await call(`/v1/whoop/links/${linkId}`, { method: 'DELETE' })
}

/**
 * Writes WHOOP's numbers into the person's days. WHOOP is the source for sleep, resting
 * heart rate, HRV and recovery, and for steps and calories burned once it reports them.
 */
export function applyWhoopDays(member: Member, days: WhoopDay[]) {
  let changed = 0
  for (const day of days) {
    const date = fromDateKey(day.date)
    const week = (member.weeks[weekKeyOf(date)] ??= blankWeek())
    const fitness = (week.fitness[dayIndexOf(date)] ??= blankFitnessDay())
    const set = (key: 'sleep' | 'rhr' | 'hrv' | 'recovery' | 'steps' | 'burn', value: number | null | undefined) => {
      if (value === null || value === undefined || fitness[key] === String(value)) return
      fitness[key] = String(value)
      changed++
    }
    set('sleep', day.sleep)
    set('rhr', day.rhr)
    set('hrv', day.hrv)
    set('recovery', day.recovery)
    // Zero steps is how an ongoing day looks before the band reports; never wipe a number with it.
    if (day.steps) set('steps', day.steps)
    if (day.burn) set('burn', day.burn)
  }
  return changed
}

/** How long to wait between automatic WHOOP syncs for one person. */
export const AUTO_SYNC_MS = 2 * 60 * 60 * 1000
