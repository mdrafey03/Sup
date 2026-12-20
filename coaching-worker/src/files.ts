import { eraseDueAt } from './privacy'
import { HttpError, base64url, isDate, json, notFound, readJson, str } from './http'
import {
  STAGES,
  type CoachingStore,
  type FileDetail,
  type FileRow,
  type FileSummary,
  type NoteView,
  type PaymentRow,
  type PaymentView,
  type Sealer,
  type Stage,
  type UserRow,
} from './protocol'

/**
 * Step 3 routes: client files, the pipeline, consent, the intake form, private notes and
 * payments. Every route reaches a file through one of two gates:
 *   - coach routes:  fileForCoach (the file must belong to this coach)
 *   - client routes: the file linked to the signed-in client's own account
 * Health data (intake) is accepted and shown only while the client's consent is on record.
 */

export const CONSENT_VERSION = '2026-12-v1'
const MAX_INTAKE = 16_384
const METHODS = ['upi', 'bank', 'cash', 'other'] as const

export interface FilesDeps {
  store: CoachingStore
  sealer: Sealer
  now: () => number
  random: (n: number) => Uint8Array
  consentVersion: string
  headers: Record<string, string>
}

/** The gate for coach routes: the file must belong to this coach, else "not found". */
export async function fileForCoach(store: CoachingStore, me: UserRow, id: string): Promise<FileRow> {
  if (me.role !== 'coach') throw notFound()
  const file = await store.getFile(id)
  if (!file || file.coachId !== me.id) throw notFound()
  return file
}

export async function consentOk(store: CoachingStore, file: FileRow, version: string) {
  const c = await store.latestConsent(file.id)
  return Boolean(c && c.withdrawnAt === null && c.version === version && c.coaching && c.health && c.adult)
}

export async function summary(store: CoachingStore, file: FileRow, version: string): Promise<FileSummary> {
  return {
    id: file.id,
    name: file.name,
    email: file.email,
    phone: file.phone,
    source: file.source,
    stage: file.stage,
    stageSince: file.stageSince,
    doctorFlag: file.doctorFlag,
    paidUntil: file.paidUntil,
    hasAccount: file.userId !== null,
    consentGiven: await consentOk(store, file, version),
    intakeDone: (await store.getIntake(file.id)) !== null,
    createdAt: file.createdAt,
    checkinDay: file.checkinDay,
    monthlyAnchor: file.monthlyAnchor,
    deleteRequestedAt: file.deleteRequestedAt,
    erasedAt: file.erasedAt,
    eraseDueAt: eraseDueAt(file),
  }
}

/** Any "yes" on the 7-question health safety check means doctor clearance first. */
export function healthFlag(data: Record<string, unknown>) {
  const screen = data.screen
  if (!screen || typeof screen !== 'object') return false
  return Object.values(screen as Record<string, unknown>).some((v) => v === true)
}

function intakeData(body: Record<string, unknown>) {
  const data = body.data
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'bad_request')
  return data as Record<string, unknown>
}

async function stageMove(store: CoachingStore, file: FileRow, to: Stage, note: string, actorId: string, at: number) {
  if (file.stage === to) return
  await store.updateFile(file.id, { stage: to, stageSince: at, endedAt: to === 'ended' ? at : null })
  await store.addStageEvent({ fileId: file.id, from: file.stage, to, at, note, actorId })
}

export async function createFile(store: CoachingStore, coach: UserRow, input: { name: string; email: string; phone: string; source: string; note: string }, stage: Stage, at: number, id: string) {
  const file: FileRow = {
    id,
    coachId: coach.id,
    userId: null,
    name: input.name,
    email: input.email,
    phone: input.phone,
    source: input.source,
    stage,
    stageSince: at,
    doctorFlag: false,
    paidUntil: null,
    createdAt: at,
    endedAt: null,
    deleteRequestedAt: null,
    erasedAt: null,
    checkinDay: 0,
    monthlyAnchor: null,
  }
  await store.createFile(file)
  await store.addStageEvent({ fileId: id, from: null, to: stage, at, note: input.note, actorId: coach.id })
  return file
}

/** Handles /v1/me/* (client) and /v1/files/* (coach). Returns null for other paths. */
export async function handleFiles(request: Request, path: string, me: UserRow, d: FilesDeps): Promise<Response | null> {
  const { store, sealer, now, headers } = d
  const method = request.method

  /* ---------- The client's own file ---------- */
  if (path.startsWith('/v1/me/')) {
    if (me.role !== 'client') throw notFound()
    const file = await store.fileForUser(me.id)
    if (!file) throw notFound()
    if (file.stage === 'ended') throw new HttpError(403, 'no_access')

    if (path === '/v1/me/consent' && method === 'POST') {
      const b = await readJson(request)
      if (b.version !== d.consentVersion) throw new HttpError(409, 'consent_outdated')
      if (b.coaching !== true || b.health !== true || b.adult !== true) throw new HttpError(400, 'consent_required')
      const lang = b.lang === 'hi' ? 'hi' : 'en'
      await store.addConsent({ fileId: file.id, userId: me.id, version: d.consentVersion, lang, coaching: true, health: true, photos: b.photos === true, adult: true, at: now(), withdrawnAt: null })
      await store.audit({ at: now(), actorId: me.id, action: 'consent_given', subjectId: me.id, detail: `${d.consentVersion} ${lang} photos=${b.photos === true}` })
      return json({ ok: true }, 200, headers)
    }

    if (path === '/v1/me/consent/withdraw' && method === 'POST') {
      await store.withdrawConsent(file.id, now())
      await stageMove(store, file, 'paused', 'Client withdrew consent', me.id, now())
      await store.audit({ at: now(), actorId: me.id, action: 'consent_withdrawn', subjectId: me.id, detail: null })
      return json({ ok: true }, 200, headers)
    }

    if (path === '/v1/me/intake') {
      if (!(await consentOk(store, file, d.consentVersion))) throw new HttpError(403, 'consent_required')
      if (method === 'GET') {
        const row = await store.getIntake(file.id)
        return json({ data: row ? JSON.parse(await sealer.open(row.sealed)) : null, updatedAt: row?.updatedAt ?? null }, 200, headers)
      }
      if (method === 'PUT') {
        const data = intakeData(await readJson(request, MAX_INTAKE))
        await store.putIntake(file.id, await sealer.seal(JSON.stringify(data)), now(), me.id)
        await store.updateFile(file.id, { doctorFlag: healthFlag(data) })
        return json({ ok: true }, 200, headers)
      }
    }
    throw notFound()
  }

  /* ---------- Coach: client files ---------- */
  if (!path.startsWith('/v1/files')) return null
  if (me.role !== 'coach') throw notFound()

  if (path === '/v1/files' && method === 'GET') {
    const files = await store.listFiles(me.id)
    return json(await Promise.all(files.map((f) => summary(store, f, d.consentVersion))), 200, headers)
  }

  if (path === '/v1/files' && method === 'POST') {
    const b = await readJson(request)
    const name = str(b.name, 80)
    const email = str(b.email, 200).toLowerCase()
    if (!name) throw new HttpError(400, 'bad_request')
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'bad_request')
    const file = await createFile(store, me, { name, email, phone: str(b.phone, 30), source: str(b.source, 40), note: str(b.note, 500) }, 'enquiry', now(), base64url(d.random(9)))
    return json(await summary(store, file, d.consentVersion), 201, headers)
  }

  const m = path.match(/^\/v1\/files\/([\w-]{1,40})(?:\/(stage|intake|notes|payments))?$/)
  if (!m) throw notFound()
  const file = await fileForCoach(store, me, m[1])
  const part = m[2]

  if (!part && method === 'GET') {
    const consent = await store.latestConsent(file.id)
    const detail: FileDetail = {
      ...(await summary(store, file, d.consentVersion)),
      history: (await store.listStageEvents(file.id)).map((e) => ({ from: e.from, to: e.to, at: e.at, note: e.note })),
      consent: consent ? { version: consent.version, at: consent.at, photos: consent.photos, withdrawnAt: consent.withdrawnAt } : null,
    }
    return json(detail, 200, headers)
  }

  if (part === 'stage' && method === 'POST') {
    const b = await readJson(request)
    const to = b.stage as Stage
    if (!STAGES.includes(to)) throw new HttpError(400, 'bad_request')
    await stageMove(store, file, to, str(b.note, 500), me.id, now())
    return json(await summary(store, (await store.getFile(file.id))!, d.consentVersion), 200, headers)
  }

  if (part === 'intake') {
    // Even the coach sees no health answers until the client's consent is on record.
    if (!(await consentOk(store, file, d.consentVersion))) throw new HttpError(403, 'consent_required')
    if (method === 'GET') {
      const row = await store.getIntake(file.id)
      await store.audit({ at: now(), actorId: me.id, action: 'viewed_intake', subjectId: file.id, detail: null })
      return json({ data: row ? JSON.parse(await sealer.open(row.sealed)) : null, updatedAt: row?.updatedAt ?? null }, 200, headers)
    }
    if (method === 'PUT') {
      const data = intakeData(await readJson(request, MAX_INTAKE))
      await store.putIntake(file.id, await sealer.seal(JSON.stringify(data)), now(), me.id)
      await store.updateFile(file.id, { doctorFlag: healthFlag(data) })
      await store.audit({ at: now(), actorId: me.id, action: 'edited_intake', subjectId: file.id, detail: null })
      return json({ ok: true }, 200, headers)
    }
  }

  if (part === 'notes') {
    if (method === 'GET') {
      const notes = await store.listNotes(file.id)
      await store.audit({ at: now(), actorId: me.id, action: 'viewed_notes', subjectId: file.id, detail: null })
      const views: NoteView[] = await Promise.all(notes.map(async (n) => ({ id: n.id, text: await sealer.open(n.sealed), at: n.at })))
      return json(views.sort((a, b) => b.at - a.at), 200, headers)
    }
    if (method === 'POST') {
      const text = str((await readJson(request)).text, 4000)
      if (!text) throw new HttpError(400, 'bad_request')
      const note = { id: base64url(d.random(9)), fileId: file.id, sealed: await sealer.seal(text), at: now(), authorId: me.id }
      await store.addNote(note)
      return json({ id: note.id, text, at: note.at } satisfies NoteView, 201, headers)
    }
  }

  if (part === 'payments') {
    if (method === 'GET') {
      const list = (await store.listPayments(file.id)).map(({ fileId: _f, ...p }) => p as PaymentView)
      return json(list.sort((a, b) => b.periodEnd.localeCompare(a.periodEnd)), 200, headers)
    }
    if (method === 'POST') {
      const b = await readJson(request)
      const amount = typeof b.amount === 'number' ? Math.round(b.amount) : NaN
      const method_ = b.method as PaymentRow['method']
      const paidOn = str(b.paidOn, 10)
      const periodStart = str(b.periodStart, 10)
      const periodEnd = str(b.periodEnd, 10)
      if (!(amount > 0 && amount <= 10_000_000) || !METHODS.includes(method_) || ![paidOn, periodStart, periodEnd].every(isDate) || periodEnd < periodStart) {
        throw new HttpError(400, 'bad_request')
      }
      const payment: PaymentRow = {
        id: base64url(d.random(9)),
        fileId: file.id,
        amount,
        paidOn,
        method: method_,
        reference: str(b.reference, 80),
        periodStart,
        periodEnd,
        note: str(b.note, 300),
        createdAt: now(),
      }
      await store.addPayment(payment)
      if (!file.paidUntil || periodEnd > file.paidUntil) await store.updateFile(file.id, { paidUntil: periodEnd })
      await store.audit({ at: now(), actorId: me.id, action: 'payment_recorded', subjectId: file.id, detail: payment.id })
      const { fileId: _f, ...view } = payment
      return json(view satisfies PaymentView, 201, headers)
    }
  }

  throw notFound()
}
