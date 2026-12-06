/**
 * WHOOP connection. One "link" per person: the hub creates it, the person approves
 * Fit Track on WHOOP's own sign-in page, and from then on the hub can ask for their
 * recent sleep and recovery. Tokens are stored encrypted and never leave this Worker.
 * Every call except the OAuth callback needs the hub's sync login, and a link can only
 * be read by the vault that created it.
 */

const AUTH_URL = 'https://api.prod.whoop.com/oauth/oauth2/auth'
const TOKEN_URL = 'https://api.prod.whoop.com/oauth/oauth2/token'
const API = 'https://api.prod.whoop.com/developer/v2'
const SCOPES = 'offline read:recovery read:sleep read:cycles read:profile'

/** The slice of D1 this file uses, so it also type-checks (and tests) outside Workers. */
export interface WhoopDb {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>
      first<T = Record<string, unknown>>(): Promise<T | null>
    }
    first<T = Record<string, unknown>>(): Promise<T | null>
  }
}

export interface WhoopConfig {
  db: WhoopDb
  clientId: string
  clientSecret: string
  redirectUri: string
  maxLinks: number
}

interface LinkRow {
  id: string
  vault: string
  state: string | null
  name: string | null
  access_token: string | null
  refresh_token: string | null
  expires_at: number | null
}

export interface WhoopDay {
  /** Local calendar date of waking up, YYYY-MM-DD. */
  date: string
  /** Hours asleep (in bed minus awake and no-data time). */
  sleep: number | null
  rhr: number | null
  hrv: number | null
  recovery: number | null
  /** Steps WHOOP counted that day. */
  steps?: number | null
  /** Calories WHOOP measured over that day (its whole energy total, resting included), kcal. */
  burn?: number | null
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const randomHex = (bytes: number) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')

/** WHOOP asks for an eight-character state. */
function randomState() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => alphabet[b % alphabet.length]).join('')
}

/* ---------- Token encryption at rest ---------- */

async function tokenKey(secret: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`fittrack-whoop-tokens:${secret}`))
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

async function seal(secret: string, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await tokenKey(secret), new TextEncoder().encode(text))
  return `${btoa(String.fromCharCode(...iv))}.${btoa(String.fromCharCode(...new Uint8Array(data)))}`
}

async function open(secret: string, sealed: string) {
  const [iv, data] = sealed.split('.').map((part) => Uint8Array.from(atob(part), (c) => c.charCodeAt(0)))
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await tokenKey(secret), data)
  return new TextDecoder().decode(plain)
}

/* ---------- Pages a person sees after approving ---------- */

function page(title: string, body: string, ok: boolean) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#140b09;color:#fbeee8;font:16px/1.5 system-ui,sans-serif}
main{max-width:380px;padding:32px;text-align:center}.mark{font-size:44px;color:${ok ? '#3fd0a4' : '#ff7a66'}}
h1{font-size:24px;margin:8px 0}p{color:#c9aaa0}</style></head>
<body><main><div class="mark">${ok ? '✓' : '!'}</div><h1>${title}</h1><p>${body}</p></main></body></html>`
  return new Response(html, { status: ok ? 200 : 400, headers: { 'content-type': 'text/html; charset=utf-8' } })
}

/* ---------- The service ---------- */

export function whoopService(config: WhoopConfig) {
  const { db } = config

  async function saveTokens(id: string, token: { access_token: string; refresh_token?: string; expires_in: number }, current?: LinkRow) {
    const refresh = token.refresh_token ?? (current?.refresh_token ? await open(config.clientSecret, current.refresh_token) : null)
    await db
      .prepare('UPDATE whoop_links SET access_token = ?, refresh_token = ?, expires_at = ?, state = NULL WHERE id = ?')
      .bind(
        await seal(config.clientSecret, token.access_token),
        refresh ? await seal(config.clientSecret, refresh) : null,
        Date.now() + token.expires_in * 1000,
        id,
      )
      .run()
  }

  async function exchange(params: Record<string, string>) {
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, ...params }),
    })
    if (!response.ok) throw new Error(`whoop_token_${response.status}`)
    return (await response.json()) as { access_token: string; refresh_token?: string; expires_in: number }
  }

  /** A fresh access token. WHOOP rotates refresh tokens, so the new one is stored at once. */
  async function accessToken(row: LinkRow) {
    if (!row.access_token) return null
    if ((row.expires_at ?? 0) > Date.now() + 60_000) return open(config.clientSecret, row.access_token)
    if (!row.refresh_token) return null
    try {
      const token = await exchange({
        grant_type: 'refresh_token',
        refresh_token: await open(config.clientSecret, row.refresh_token),
        scope: 'offline',
      })
      await saveTokens(row.id, token, row)
      return token.access_token
    } catch {
      return null
    }
  }

  async function collection(token: string, path: string, start: string) {
    const records: Record<string, unknown>[] = []
    let next: string | undefined
    for (let page = 0; page < 8; page++) {
      const url = new URL(`${API}${path}`)
      url.searchParams.set('limit', '25')
      url.searchParams.set('start', start)
      if (next) url.searchParams.set('nextToken', next)
      const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } })
      if (!response.ok) throw new Error(`whoop_api_${response.status}`)
      const body = (await response.json()) as { records: Record<string, unknown>[]; next_token?: string | null }
      records.push(...body.records)
      next = body.next_token ?? undefined
      if (!next) break
    }
    return records
  }

  async function linkFor(vault: string, id: string) {
    return db.prepare('SELECT * FROM whoop_links WHERE id = ? AND vault = ?').bind(id, vault).first<LinkRow>()
  }

  return {
    /** A new link and the WHOOP approval page to open (or send to a client). */
    async start(vault: string) {
      const count = (await db.prepare('SELECT COUNT(*) AS n FROM whoop_links').first<{ n: number }>())?.n ?? 0
      if (count >= config.maxLinks) return json({ error: 'link_limit' }, 403)
      const id = randomHex(24)
      const state = randomState()
      await db
        .prepare('INSERT INTO whoop_links (id, vault, state, created_at) VALUES (?, ?, ?, ?)')
        .bind(id, vault, state, Date.now())
        .run()
      const url = new URL(AUTH_URL)
      url.searchParams.set('response_type', 'code')
      url.searchParams.set('client_id', config.clientId)
      url.searchParams.set('redirect_uri', config.redirectUri)
      url.searchParams.set('scope', SCOPES)
      url.searchParams.set('state', state)
      return json({ linkId: id, authUrl: url.toString() }, 201)
    },

    /** WHOOP sends the person back here after they approve (or decline). */
    async callback(url: URL) {
      const state = url.searchParams.get('state') ?? ''
      const code = url.searchParams.get('code')
      if (url.searchParams.get('error') || !code) {
        return page('Not connected', 'WHOOP access was not approved. You can ask your coach for a new link.', false)
      }
      const row = await db.prepare('SELECT * FROM whoop_links WHERE state = ?').bind(state).first<LinkRow>()
      if (!row) return page('Link expired', 'This connection link was already used or is no longer valid. Ask your coach for a new one.', false)
      try {
        const token = await exchange({ grant_type: 'authorization_code', code, redirect_uri: config.redirectUri })
        await saveTokens(row.id, token)
        const profile = await fetch(`${API}/user/profile/basic`, { headers: { authorization: `Bearer ${token.access_token}` } })
        if (profile.ok) {
          const p = (await profile.json()) as { first_name?: string; last_name?: string }
          const name = [p.first_name, p.last_name].filter(Boolean).join(' ')
          if (name) await db.prepare('UPDATE whoop_links SET name = ? WHERE id = ?').bind(name, row.id).run()
        }
      } catch (error) {
        console.error(error)
        return page('Something went wrong', 'WHOOP did not complete the connection. Please try the link again.', false)
      }
      return page('WHOOP connected', 'Your sleep and recovery will now flow into Fit Track. You can close this page.', true)
    },

    /** Sleep and recovery by wake-up date, for the last `days` days. */
    async data(vault: string, id: string, days: number) {
      const row = await linkFor(vault, id)
      if (!row) return json({ error: 'not_found' }, 404)
      if (!row.access_token) return json({ error: 'pending' }, 409)
      const token = await accessToken(row)
      if (!token) return json({ error: 'reauthorize' }, 409)
      const start = new Date(Date.now() - Math.min(60, Math.max(1, days)) * 86_400_000).toISOString()
      const [sleeps, recoveries] = await Promise.all([collection(token, '/activity/sleep', start), collection(token, '/recovery', start)])
      // Steps and calories need the read:cycles permission, which links made before it
      // was added don't have; those still get sleep and recovery.
      const cycles = await collection(token, '/cycle', start).catch(() => null)
      return json({ name: row.name, days: toDays(sleeps, recoveries, cycles ?? []), cycles: cycles !== null })
    },

    /** Revokes access on WHOOP's side and forgets the tokens here. */
    async disconnect(vault: string, id: string) {
      const row = await linkFor(vault, id)
      if (!row) return json({ ok: true })
      const token = await accessToken(row).catch(() => null)
      if (token) await fetch(`${API}/user/access`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } }).catch(() => {})
      await db.prepare('DELETE FROM whoop_links WHERE id = ?').bind(id).run()
      return json({ ok: true })
    },
  }
}

export type WhoopService = ReturnType<typeof whoopService>

/** The local date of an instant, using WHOOP's "+05:30"-style offset. */
export function localDate(iso: string, offset: string | undefined) {
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(offset ?? '')
  const minutes = match ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString().slice(0, 10)
}

const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * One row per wake-up date: the main (longest, non-nap) sleep and the recovery scored
 * from it. Naps and unscored records are skipped.
 */
export function toDays(sleeps: Record<string, any>[], recoveries: Record<string, any>[], cycles: Record<string, any>[] = []): WhoopDay[] {
  const days = sleepDays(sleeps, recoveries)
  const byDate = new Map(days.map((d) => [d.date, d]))
  for (const cycle of cycles) {
    if (!cycle.start) continue
    // A WHOOP day starts when you fall asleep, often the evening before; half a day
    // later is always inside the waking day it belongs to.
    const date = localDate(new Date(Date.parse(cycle.start) + 12 * 3_600_000).toISOString(), cycle.timezone_offset)
    const day = byDate.get(date) ?? { date, sleep: null, rhr: null, hrv: null, recovery: null }
    if (typeof cycle.step_count === 'number') day.steps = cycle.step_count
    const kj = cycle.score_state === 'SCORED' ? cycle.score?.kilojoule : undefined
    if (typeof kj === 'number' && kj > 0) day.burn = Math.round(kj / 4.184)
    byDate.set(date, day)
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

function sleepDays(sleeps: Record<string, any>[], recoveries: Record<string, any>[]): WhoopDay[] {
  const recoveryBySleep = new Map(recoveries.filter((r) => r.score_state === 'SCORED').map((r) => [r.sleep_id, r.score]))
  const byDate = new Map<string, { asleep: number; day: WhoopDay }>()
  for (const sleep of sleeps) {
    if (sleep.nap || sleep.score_state !== 'SCORED' || !sleep.score?.stage_summary || !sleep.end) continue
    const s = sleep.score.stage_summary
    const asleep = (s.total_in_bed_time_milli ?? 0) - (s.total_awake_time_milli ?? 0) - (s.total_no_data_time_milli ?? 0)
    const date = localDate(sleep.end, sleep.timezone_offset)
    const existing = byDate.get(date)
    if (existing && existing.asleep >= asleep) continue
    const recovery = recoveryBySleep.get(sleep.id)
    byDate.set(date, {
      asleep,
      day: {
        date,
        sleep: asleep > 0 ? round1(asleep / 3_600_000) : null,
        rhr: typeof recovery?.resting_heart_rate === 'number' ? Math.round(recovery.resting_heart_rate) : null,
        hrv: typeof recovery?.hrv_rmssd_milli === 'number' ? Math.round(recovery.hrv_rmssd_milli) : null,
        recovery: typeof recovery?.recovery_score === 'number' ? Math.round(recovery.recovery_score) : null,
      },
    })
  }
  return [...byDate.values()].map((v) => v.day).sort((a, b) => a.date.localeCompare(b.date))
}
