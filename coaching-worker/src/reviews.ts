import { consentOk, fileForCoach, type FilesDeps } from './files'
import { HttpError, isDate, json, notFound, readJson, str } from './http'
import type { CheckinData, CheckinRow, CheckinView, CoachingStore, DailyLogData, FileRow, NutritionPlan, ReviewRow, ReviewView, Sealer, TrainingPlan, UserRow } from './protocol'
import { boardRow, sortBoard, type BoardRow } from './shared/board'
import { eraseDueAt } from './privacy'

/**
 * Step 6 routes: the coach's client board, the check-in review queue, and replies.
 *   coach:  /v1/board  GET ?today=YYYY-MM-DD   one card per client, who needs you first
 *           /v1/reviews  GET   check-ins waiting for a reply, oldest first
 *           /v1/files/:id/checkins/:cid/review  POST {text}
 *   client: sees replies on their own check-ins (GET /v1/me/checkins).
 * Health data is read only for clients whose consent is on record; replies are sealed.
 */

const MAX_REPLY = 4000
const DAY = 24 * 60 * 60 * 1000
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Waiting for the coach: never answered, or re-sent after the last reply. */
export const awaitingReview = (c: CheckinRow, r: ReviewRow | undefined) => !r || r.reviewedAt < c.submittedAt

/** A file's check-ins, opened, each with the coach's latest reply (if any). */
export async function checkinViews(store: CoachingStore, sealer: Sealer, fileId: string): Promise<CheckinView[]> {
  const [rows, reviews] = await Promise.all([store.listCheckins(fileId), store.listReviews(fileId)])
  const byId = new Map(reviews.map((r) => [r.checkinId, r]))
  return Promise.all(
    rows.map(async (c) => {
      const r = byId.get(c.id)
      const review: ReviewView | null = r ? { text: (JSON.parse(await sealer.open(r.sealed)) as { text: string }).text, reviewedAt: r.reviewedAt } : null
      return { id: c.id, kind: c.kind, periodStart: c.periodStart, submittedAt: c.submittedAt, data: JSON.parse(await sealer.open(c.sealed)) as CheckinData, review }
    }),
  )
}

async function latestPlan<T>(store: CoachingStore, fileId: string, kind: 'training' | 'nutrition') {
  const v = (await store.listVersions(fileId, kind)).at(-1)
  return v ? (JSON.parse(v.data) as T) : null
}

/** Everything one board card needs, read only with consent on record. */
async function boardInput(d: FilesDeps, file: FileRow, today: string) {
  const { store, sealer } = d
  const consent = await consentOk(store, file, d.consentVersion)
  const base = {
    fileId: file.id,
    name: file.name,
    phone: file.phone,
    stage: file.stage,
    hasAccount: file.userId !== null,
    consentGiven: consent,
    doctorFlag: file.doctorFlag,
    paidUntil: file.paidUntil,
    checkinDay: file.checkinDay,
    monthlyAnchor: file.monthlyAnchor,
    deleteRequestedAt: file.deleteRequestedAt,
  }
  if (!consent) return { ...base, goal: null, logs: [], checkins: [], training: null, nutrition: null, views: [] as CheckinView[] }
  const from = iso(Date.parse(today) - 34 * DAY)
  const [logRows, views, training, nutrition, intake] = await Promise.all([
    store.listLogs(file.id, from, today),
    checkinViews(store, sealer, file.id),
    latestPlan<TrainingPlan>(store, file.id, 'training'),
    latestPlan<NutritionPlan>(store, file.id, 'nutrition'),
    store.getIntake(file.id),
  ])
  const logs = await Promise.all(logRows.map(async (l) => ({ date: l.date, data: JSON.parse(await sealer.open(l.sealed)) as DailyLogData })))
  const intakeData = intake ? (JSON.parse(await sealer.open(intake.sealed)) as Record<string, Record<string, unknown> | undefined>) : null
  const goal = typeof intakeData?.goal?.main === 'string' ? intakeData.goal.main : null
  const checkins = views.map((v) => ({
    kind: v.kind,
    periodStart: v.periodStart,
    reviewed: v.review !== null && v.review.reviewedAt >= v.submittedAt,
    questions: v.data.questions ?? '',
  }))
  return { ...base, goal, logs, checkins, training, nutrition, views }
}

/** Files that belong on the board: joined and not ended. */
const onBoard = (f: FileRow) => f.userId !== null && f.stage !== 'ended'
const WEEK = 7 * DAY

export interface ReviewQueueItem {
  checkinId: string
  fileId: string
  name: string
  kind: 'weekly' | 'monthly'
  periodStart: string
  submittedAt: number
  hasQuestions: boolean
}

export async function handleReviews(request: Request, path: string, me: UserRow, d: FilesDeps): Promise<Response | null> {
  const { store, sealer, now, headers } = d
  const method = request.method

  if (path === '/v1/board' && method === 'GET') {
    if (me.role !== 'coach') throw notFound()
    // The coach's own date (India is ahead of UTC); allowed within a day of the server's.
    const asked = new URL(request.url).searchParams.get('today')
    const today = asked && isDate(asked) && Math.abs(Date.parse(asked) - Date.parse(iso(now()))) <= DAY ? asked : iso(now())
    const all = await store.listFiles(me.id)
    const files = all.filter(onBoard)
    // Ended clients whose data is erased automatically within a week.
    const upcomingErase = all
      .map((f) => ({ fileId: f.id, name: f.name, on: eraseDueAt(f) }))
      .filter((x): x is { fileId: string; name: string; on: number } => x.on !== null && x.on - now() <= WEEK)
    const rows: BoardRow[] = await Promise.all(files.map(async (f) => boardRow(await boardInput(d, f, today), today)))
    await store.audit({ at: now(), actorId: me.id, action: 'viewed_board', subjectId: null, detail: `${rows.length} clients` })
    return json({ today, rows: sortBoard(rows), upcomingErase }, 200, headers)
  }

  if (path === '/v1/reviews' && method === 'GET') {
    if (me.role !== 'coach') throw notFound()
    const files = (await store.listFiles(me.id)).filter(onBoard)
    const queue: ReviewQueueItem[] = []
    for (const f of files) {
      if (!(await consentOk(store, f, d.consentVersion))) continue
      for (const v of await checkinViews(store, sealer, f.id)) {
        if (v.review && v.review.reviewedAt >= v.submittedAt) continue
        queue.push({ checkinId: v.id, fileId: f.id, name: f.name, kind: v.kind, periodStart: v.periodStart, submittedAt: v.submittedAt, hasQuestions: Boolean(v.data.questions?.trim()) })
      }
    }
    queue.sort((a, b) => a.submittedAt - b.submittedAt)
    return json(queue, 200, headers)
  }

  const reply = path.match(/^\/v1\/files\/([\w-]{1,40})\/checkins\/([\w-]{1,40})\/review$/)
  if (reply && method === 'POST') {
    const file = await fileForCoach(store, me, reply[1])
    if (!(await consentOk(store, file, d.consentVersion))) throw new HttpError(403, 'consent_required')
    const checkin = (await store.listCheckins(file.id)).find((c) => c.id === reply[2])
    if (!checkin) throw notFound()
    const text = str((await readJson(request, MAX_REPLY * 2)).text, MAX_REPLY)
    if (!text) throw new HttpError(400, 'bad_request')
    const at = now()
    await store.putReview({ checkinId: checkin.id, fileId: file.id, sealed: await sealer.seal(JSON.stringify({ text })), reviewedAt: at, coachId: me.id })
    await store.audit({ at, actorId: me.id, action: 'reviewed_checkin', subjectId: file.id, detail: checkin.id })
    return json({ text, reviewedAt: at } satisfies ReviewView, 201, headers)
  }

  return null
}
