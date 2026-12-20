import { fileForCoach, type FilesDeps } from './files'
import { HttpError, json, notFound, readJson, str } from './http'
import type { CoachingStore, FileRow, PhotoBytes, Sealer, UserRow } from './protocol'
import { checkinViews } from './reviews'

/**
 * Step 7: the client's rights over their data, and keeping it only as long as needed.
 *   client: /v1/me/export  GET   everything held about them, photos included
 *           /v1/me/delete-request  POST   ask the coach to erase their data
 *   coach:  /v1/files/:id/erase  POST {confirm: <client's name>}
 *   daily:  runMaintenance(): erase 12 months after a client ends; drop stale invites.
 * Erasing keeps the file row, its stage history, the consent record and payments
 * (tax records), with no health data left.
 */

const DAY = 24 * 60 * 60 * 1000
/** Health data is kept this long after coaching ends, then erased. */
export const RETAIN_MS = 365 * DAY
/** Unused invites are removed this long after they expire. */
const INVITE_KEEP_MS = 30 * DAY

export interface PrivacyDeps extends FilesDeps {
  photos: PhotoBytes
}

/** Erase a client's health data and close their access. Safe to run twice. */
export async function eraseFile(store: CoachingStore, photos: PhotoBytes, file: FileRow, actorId: string, at: number, reason: string) {
  const photoIds = await store.eraseFileData(file.id)
  await Promise.all(photoIds.map((id) => photos.delete(id)))
  await store.updateFile(file.id, { stage: 'ended', stageSince: file.stage === 'ended' ? file.stageSince : at, endedAt: file.endedAt ?? at, erasedAt: at })
  if (file.stage !== 'ended') await store.addStageEvent({ fileId: file.id, from: file.stage, to: 'ended', at, note: `Data erased (${reason})`, actorId })
  if (file.userId) await store.setUserStatus(file.userId, 'ended')
  await store.audit({ at, actorId, action: 'erased_file', subjectId: file.id, detail: `${reason}; ${photoIds.length} photos` })
  return photoIds.length
}

/** When an ended client's data is due to be erased. */
export const eraseDueAt = (file: FileRow) => (file.stage === 'ended' && file.endedAt !== null && file.erasedAt === null ? file.endedAt + RETAIN_MS : null)

/** The daily job: retention, and old enquiries and invites. */
export async function runMaintenance(store: CoachingStore, photos: PhotoBytes, now: number) {
  const erased: string[] = []
  for (const f of await store.listAllFiles()) {
    if (f.erasedAt !== null) continue
    const due = eraseDueAt(f)
    const staleEnquiry = f.stage === 'enquiry' && f.userId === null && now - f.stageSince >= RETAIN_MS
    if ((due !== null && due <= now) || staleEnquiry) {
      await eraseFile(store, photos, f, 'system', now, staleEnquiry ? 'enquiry inactive 12 months' : 'retention: 12 months after ending')
      erased.push(f.id)
    }
  }
  const invitesRemoved = await store.deleteOldInvites(now - INVITE_KEEP_MS)
  return { erased, invitesRemoved }
}

const b64 = (bytes: Uint8Array) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

async function exportFor(store: CoachingStore, sealer: Sealer, photos: PhotoBytes, me: UserRow, file: FileRow, at: number) {
  const open = async (sealed: string) => JSON.parse(await sealer.open(sealed)) as unknown
  const [intake, logs, checkins, tests, training, nutrition, photoRows, payments, consent] = await Promise.all([
    store.getIntake(file.id),
    store.listLogs(file.id, '0000-01-01', '9999-12-31'),
    checkinViews(store, sealer, file.id),
    store.listTests(file.id),
    store.listVersions(file.id, 'training'),
    store.listVersions(file.id, 'nutrition'),
    store.listPhotos(file.id),
    store.listPayments(file.id),
    store.latestConsent(file.id),
  ])
  return {
    exportedAt: new Date(at).toISOString(),
    about: 'Everything Fit Track holds about you as a coaching client.',
    account: { name: me.name, email: me.email, joinedAt: new Date(me.createdAt).toISOString() },
    coaching: { stage: file.stage, checkinDay: file.checkinDay, paidUntil: file.paidUntil },
    consent,
    intake: intake ? await open(intake.sealed) : null,
    dailyLogs: await Promise.all(logs.map(async (l) => ({ date: l.date, data: await open(l.sealed) }))),
    checkins,
    fitnessTests: tests.map((t) => ({ date: t.date, results: JSON.parse(t.data) as unknown })),
    plans: [...training, ...nutrition].map((v) => ({ kind: v.kind, version: v.version, note: v.note, publishedAt: new Date(v.publishedAt).toISOString(), plan: JSON.parse(v.data) as unknown })),
    payments: payments.map(({ fileId: _f, ...p }) => p),
    photos: await Promise.all(
      photoRows.map(async (p) => {
        const sealed = await photos.get(p.id)
        const bytes = sealed ? Uint8Array.from(atob(await sealer.open(sealed)), (c) => c.charCodeAt(0)) : null
        return { slot: p.slot, takenOn: p.takenOn, image: bytes ? `data:${p.contentType};base64,${b64(bytes)}` : null }
      }),
    ),
  }
}

export async function handlePrivacy(request: Request, path: string, me: UserRow, d: PrivacyDeps): Promise<Response | null> {
  const { store, sealer, now, headers } = d
  const method = request.method

  if (path === '/v1/me/export' || path === '/v1/me/delete-request') {
    if (me.role !== 'client') throw notFound()
    const file = await store.fileForUser(me.id)
    if (!file) throw notFound()
    if (path === '/v1/me/export' && method === 'GET') {
      const body = await exportFor(store, sealer, d.photos, me, file, now())
      await store.audit({ at: now(), actorId: me.id, action: 'exported_data', subjectId: file.id, detail: null })
      return new Response(JSON.stringify(body, null, 1), {
        status: 200,
        headers: { ...headers, 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="fit-track-my-data.json"', 'Cache-Control': 'no-store' },
      })
    }
    if (path === '/v1/me/delete-request' && method === 'POST') {
      const at = file.deleteRequestedAt ?? now()
      if (file.deleteRequestedAt === null) {
        await store.updateFile(file.id, { deleteRequestedAt: at })
        await store.audit({ at, actorId: me.id, action: 'asked_to_delete', subjectId: file.id, detail: null })
      }
      return json({ deleteRequestedAt: at }, 200, headers)
    }
    throw notFound()
  }

  const erase = path.match(/^\/v1\/files\/([\w-]{1,40})\/erase$/)
  if (erase && method === 'POST') {
    const file = await fileForCoach(store, me, erase[1])
    const confirm = str((await readJson(request)).confirm, 200)
    // Typing the client's name guards against erasing the wrong person.
    if (confirm.toLowerCase() !== file.name.trim().toLowerCase()) throw new HttpError(400, 'confirm_name')
    const photosErased = await eraseFile(store, d.photos, file, me.id, now(), file.deleteRequestedAt ? 'client asked' : 'coach')
    return json({ erasedAt: now(), photos: photosErased }, 200, headers)
  }

  return null
}
