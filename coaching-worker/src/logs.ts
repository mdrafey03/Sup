import { consentOk, fileForCoach, type FilesDeps } from './files'
import { HttpError, base64url, isDate, json, notFound, readJson, str } from './http'
import {
  PHOTO_SLOTS,
  type CheckinView,
  type CoachingStore,
  type FileRow,
  type PhotoBytes,
  type PhotoSlot,
  type PhotoView,
  type TestView,
  type UserRow,
} from './protocol'

/**
 * Step 5 routes: daily logs, weekly/monthly check-ins, progress photos, fitness tests.
 *   client: /v1/me/logs  GET ?from&to · /v1/me/logs/:date  PUT (today or the 2 days before)
 *           /v1/me/checkins  GET, POST {kind, periodStart, data}
 *           /v1/me/photos  GET, POST (image body; needs photo consent) · /v1/me/tests  GET
 *   coach:  /v1/files/:id/logs|checkins|photos|tests  GET · tests POST · tests/:tid DELETE
 *           /v1/files/:id/schedule  POST {checkinDay, monthlyAnchor}
 *   both:   /v1/photos/:id  GET (the client themselves, or their coach)
 * Logs, check-ins and photos are sealed; nothing is shown without consent on record.
 */

export interface LogsDeps extends FilesDeps {
  photos: PhotoBytes
}

const MAX_LOG = 16_384
const MAX_CHECKIN = 16_384
const MAX_PHOTO = 2_500_000
const DAY = 24 * 60 * 60 * 1000
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const b64 = {
  encode: (bytes: Uint8Array) => {
    let s = ''
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return btoa(s)
  },
  decode: (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
}

function range(url: URL, now: number, maxDays = 120) {
  const to = url.searchParams.get('to') ?? iso(now)
  const from = url.searchParams.get('from') ?? iso(now - 13 * DAY)
  if (!isDate(from) || !isDate(to) || from > to) throw new HttpError(400, 'bad_request')
  if (Date.parse(to) - Date.parse(from) > maxDays * DAY) throw new HttpError(400, 'bad_request')
  return { from, to }
}

async function photoConsent(store: CoachingStore, file: FileRow, version: string) {
  if (!(await consentOk(store, file, version))) return false
  return Boolean((await store.latestConsent(file.id))?.photos)
}

async function openAll<T>(d: LogsDeps, rows: { sealed: string }[], map: (row: never, data: unknown) => T) {
  return Promise.all(rows.map(async (r) => map(r as never, JSON.parse(await d.sealer.open(r.sealed)))))
}

const testsView = (rows: { id: string; date: string; data: string }[]): TestView[] => rows.map((t) => ({ id: t.id, date: t.date, results: JSON.parse(t.data) }))

export async function handleLogs(request: Request, path: string, me: UserRow, d: LogsDeps): Promise<Response | null> {
  const { store, sealer, now, headers } = d
  const method = request.method
  const url = new URL(request.url)

  /* ---------- A photo: the client themselves, or their coach ---------- */
  const photoMatch = path.match(/^\/v1\/photos\/([\w-]{1,40})$/)
  if (photoMatch && method === 'GET') {
    const photo = await store.getPhoto(photoMatch[1])
    if (!photo) throw notFound()
    const file = await store.getFile(photo.fileId)
    if (!file) throw notFound()
    const mine = me.role === 'client' && file.userId === me.id
    const coach = me.role === 'coach' && file.coachId === me.id
    if (!mine && !coach) throw notFound()
    if (!(await photoConsent(store, file, d.consentVersion))) throw new HttpError(403, 'consent_required')
    const sealed = await d.photos.get(photo.id)
    if (!sealed) throw notFound()
    if (coach) await store.audit({ at: now(), actorId: me.id, action: 'viewed_photo', subjectId: file.id, detail: photo.id })
    return new Response(b64.decode(await sealer.open(sealed)), {
      status: 200,
      headers: { ...headers, 'Content-Type': photo.contentType, 'Cache-Control': 'private, max-age=3600' },
    })
  }

  /* ---------- The client's own logs, check-ins, photos, tests ---------- */
  const mine = path.match(/^\/v1\/me\/(logs|checkins|photos|tests)(?:\/([\w-]{1,40}))?$/)
  if (mine) {
    if (me.role !== 'client') throw notFound()
    const file = await store.fileForUser(me.id)
    if (!file) throw notFound()
    if (file.stage === 'ended') throw new HttpError(403, 'no_access')
    if (!(await consentOk(store, file, d.consentVersion))) throw new HttpError(403, 'consent_required')
    const [, part, sub] = mine

    if (part === 'logs' && !sub && method === 'GET') {
      const { from, to } = range(url, now())
      const rows = await store.listLogs(file.id, from, to)
      return json(await openAll(d, rows, (r: { date: string; updatedAt: number }, data) => ({ date: r.date, updatedAt: r.updatedAt, data })), 200, headers)
    }
    if (part === 'logs' && sub && method === 'PUT') {
      // Today (in any timezone) and the two days before: yesterday's log can still be fixed.
      if (!isDate(sub) || sub < iso(now() - 2 * DAY) || sub > iso(now() + DAY)) throw new HttpError(403, 'log_locked')
      const body = await readJson(request, MAX_LOG)
      if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) throw new HttpError(400, 'bad_request')
      await store.putLog(file.id, sub, await sealer.seal(JSON.stringify(body.data)), now())
      return json({ ok: true }, 200, headers)
    }

    if (part === 'checkins' && !sub && method === 'GET') {
      const rows = await store.listCheckins(file.id)
      const views: CheckinView[] = await openAll(d, rows, (r: { id: string; kind: CheckinView['kind']; periodStart: string; submittedAt: number }, data) => ({
        id: r.id,
        kind: r.kind,
        periodStart: r.periodStart,
        submittedAt: r.submittedAt,
        data: data as CheckinView['data'],
      }))
      return json(views, 200, headers)
    }
    if (part === 'checkins' && !sub && method === 'POST') {
      const b = await readJson(request, MAX_CHECKIN)
      const kind = b.kind
      const periodStart = str(b.periodStart, 10)
      if ((kind !== 'weekly' && kind !== 'monthly') || !isDate(periodStart) || !b.data || typeof b.data !== 'object' || Array.isArray(b.data)) throw new HttpError(400, 'bad_request')
      await store.upsertCheckin({ id: base64url(d.random(9)), fileId: file.id, kind, periodStart, sealed: await sealer.seal(JSON.stringify(b.data)), submittedAt: now() })
      await store.audit({ at: now(), actorId: me.id, action: `checkin_${kind}`, subjectId: file.id, detail: periodStart })
      return json({ ok: true }, 201, headers)
    }

    if (part === 'photos' && !sub && method === 'GET') {
      if (!(await photoConsent(store, file, d.consentVersion))) return json([], 200, headers)
      const list = await store.listPhotos(file.id)
      return json(list.map(({ fileId: _f, ...p }) => p as PhotoView), 200, headers)
    }
    if (part === 'photos' && !sub && method === 'POST') {
      if (!(await photoConsent(store, file, d.consentVersion))) throw new HttpError(403, 'photo_consent_required')
      const slot = request.headers.get('X-Slot') as PhotoSlot
      const takenOn = request.headers.get('X-Taken-On') ?? iso(now())
      const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim()
      if (!PHOTO_SLOTS.includes(slot) || !isDate(takenOn) || !IMAGE_TYPES.includes(type)) throw new HttpError(400, 'bad_request')
      const bytes = new Uint8Array(await request.arrayBuffer())
      if (bytes.length === 0) throw new HttpError(400, 'bad_request')
      if (bytes.length > MAX_PHOTO) throw new HttpError(413, 'too_large')
      const id = base64url(d.random(12))
      await d.photos.put(id, await sealer.seal(b64.encode(bytes)))
      await store.addPhoto({ id, fileId: file.id, slot, takenOn, contentType: type, size: bytes.length, createdAt: now() })
      return json({ id, slot, takenOn, contentType: type, size: bytes.length, createdAt: now() } satisfies PhotoView, 201, headers)
    }

    if (part === 'tests' && !sub && method === 'GET') return json(testsView(await store.listTests(file.id)), 200, headers)
    throw notFound()
  }

  /* ---------- Coach: a client's logs, check-ins, photos, tests, schedule ---------- */
  const coach = path.match(/^\/v1\/files\/([\w-]{1,40})\/(logs|checkins|photos|tests|schedule)(?:\/([\w-]{1,40}))?$/)
  if (!coach) return null
  const file = await fileForCoach(store, me, coach[1])
  const [, , part, sub] = coach

  if (part === 'schedule' && method === 'POST') {
    const b = await readJson(request)
    const day = typeof b.checkinDay === 'number' ? Math.trunc(b.checkinDay) : NaN
    const anchor = b.monthlyAnchor === null || b.monthlyAnchor === '' ? null : str(b.monthlyAnchor, 10)
    if (!(day >= 0 && day <= 6) || (anchor !== null && !isDate(anchor))) throw new HttpError(400, 'bad_request')
    await store.updateFile(file.id, { checkinDay: day, monthlyAnchor: anchor })
    return json({ checkinDay: day, monthlyAnchor: anchor }, 200, headers)
  }

  if (part === 'tests' && method === 'POST' && !sub) {
    const b = await readJson(request)
    const date = str(b.date, 10)
    const results = Array.isArray(b.results) ? b.results : []
    const clean = results
      .slice(0, 30)
      .map((r) => (r && typeof r === 'object' ? (r as Record<string, unknown>) : {}))
      .map((r) => ({ name: str(r.name, 60), result: str(r.result, 30), unit: str(r.unit, 15) }))
      .filter((r) => r.name && r.result)
    if (!isDate(date) || clean.length === 0) throw new HttpError(400, 'bad_request')
    const row = { id: base64url(d.random(9)), fileId: file.id, date, data: JSON.stringify(clean), createdAt: now(), authorId: me.id }
    await store.addTest(row)
    return json(testsView([row])[0], 201, headers)
  }
  if (part === 'tests' && method === 'DELETE' && sub) {
    const t = (await store.listTests(file.id)).find((x) => x.id === sub)
    if (!t) throw notFound()
    await store.deleteTest(t.id)
    return new Response(null, { status: 204, headers })
  }
  if (part === 'tests' && method === 'GET' && !sub) return json(testsView(await store.listTests(file.id)), 200, headers)

  if (method !== 'GET' || sub) throw notFound()
  // Health data: only while the client's consent is on record, even for the coach.
  if (!(await consentOk(store, file, d.consentVersion))) throw new HttpError(403, 'consent_required')

  if (part === 'logs') {
    const { from, to } = range(url, now())
    const rows = await store.listLogs(file.id, from, to)
    await store.audit({ at: now(), actorId: me.id, action: 'viewed_logs', subjectId: file.id, detail: `${from}..${to}` })
    return json(await openAll(d, rows, (r: { date: string; updatedAt: number }, data) => ({ date: r.date, updatedAt: r.updatedAt, data })), 200, headers)
  }
  if (part === 'checkins') {
    const rows = await store.listCheckins(file.id)
    await store.audit({ at: now(), actorId: me.id, action: 'viewed_checkins', subjectId: file.id, detail: null })
    return json(
      await openAll(d, rows, (r: { id: string; kind: CheckinView['kind']; periodStart: string; submittedAt: number }, data) => ({
        id: r.id,
        kind: r.kind,
        periodStart: r.periodStart,
        submittedAt: r.submittedAt,
        data,
      })),
      200,
      headers,
    )
  }
  if (part === 'photos') {
    if (!(await photoConsent(store, file, d.consentVersion))) return json([], 200, headers)
    return json((await store.listPhotos(file.id)).map(({ fileId: _f, ...p }) => p as PhotoView), 200, headers)
  }
  throw notFound()
}
