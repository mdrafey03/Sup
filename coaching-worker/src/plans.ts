import { consentOk, fileForCoach, type FilesDeps } from './files'
import { HttpError, base64url, json, notFound, readJson, str } from './http'
import { PLAN_KINDS, type MyPlans, type PlanKind, type PublishedPlan, type UserRow } from './protocol'

/**
 * Step 4 routes: training and nutrition plans.
 *   coach:  /v1/files/:id/plans/:kind/draft     GET / PUT  (the working copy)
 *           /v1/files/:id/plans/:kind/publish   POST {note} (draft -> next version)
 *           /v1/files/:id/plans/:kind/versions  GET
 *           /v1/templates?kind=   GET, POST {kind, name, data};  /v1/templates/:id  DELETE
 *   client: /v1/me/plans  GET  (own published plans only, consent required)
 * Clients never see drafts or templates; published versions are never changed.
 */

const MAX_PLAN = 65_536

const isKind = (k: string): k is PlanKind => (PLAN_KINDS as readonly string[]).includes(k)

function planData(body: Record<string, unknown>) {
  const data = body.data
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'bad_request')
  return JSON.stringify(data)
}

const published = (v: { version: number; note: string; publishedAt: number; data: string } | undefined): PublishedPlan | null =>
  v ? { version: v.version, note: v.note, publishedAt: v.publishedAt, data: JSON.parse(v.data) } : null

export async function handlePlans(request: Request, path: string, me: UserRow, d: FilesDeps): Promise<Response | null> {
  const { store, now, headers } = d
  const method = request.method

  /* ---------- Client: their own published plans ---------- */
  if (path === '/v1/me/plans' && method === 'GET') {
    if (me.role !== 'client') throw notFound()
    const file = await store.fileForUser(me.id)
    if (!file) throw notFound()
    if (file.stage === 'ended') throw new HttpError(403, 'no_access')
    if (!(await consentOk(store, file, d.consentVersion))) throw new HttpError(403, 'consent_required')
    const [training, nutrition] = await Promise.all([store.listVersions(file.id, 'training'), store.listVersions(file.id, 'nutrition')])
    const body: MyPlans = {
      training: published(training.at(-1)),
      nutrition: published(nutrition.at(-1)),
      history: [...training, ...nutrition]
        .map((v) => ({ kind: v.kind, version: v.version, note: v.note, publishedAt: v.publishedAt }))
        .sort((a, b) => b.publishedAt - a.publishedAt),
    }
    return json(body, 200, headers)
  }

  /* ---------- Coach: templates ---------- */
  if (path === '/v1/templates' || path.startsWith('/v1/templates/')) {
    if (me.role !== 'coach') throw notFound()
    if (path === '/v1/templates' && method === 'GET') {
      const kind = new URL(request.url).searchParams.get('kind') ?? ''
      if (!isKind(kind)) throw new HttpError(400, 'bad_request')
      const list = await store.listTemplates(me.id, kind)
      return json(list.map((t) => ({ id: t.id, kind: t.kind, name: t.name, createdAt: t.createdAt, data: JSON.parse(t.data) })), 200, headers)
    }
    if (path === '/v1/templates' && method === 'POST') {
      const b = await readJson(request, MAX_PLAN)
      const kind = str(b.kind, 20)
      const name = str(b.name, 80)
      if (!isKind(kind) || !name) throw new HttpError(400, 'bad_request')
      const row = { id: base64url(d.random(9)), coachId: me.id, kind, name, data: planData(b), createdAt: now() }
      await store.addTemplate(row)
      return json({ id: row.id, kind, name, createdAt: row.createdAt }, 201, headers)
    }
    const m = path.match(/^\/v1\/templates\/([\w-]{1,40})$/)
    if (m && method === 'DELETE') {
      const t = await store.getTemplate(m[1])
      if (!t || t.coachId !== me.id) throw notFound()
      await store.deleteTemplate(t.id)
      return new Response(null, { status: 204, headers })
    }
    throw notFound()
  }

  /* ---------- Coach: a client's plans ---------- */
  const m = path.match(/^\/v1\/files\/([\w-]{1,40})\/plans\/(\w+)\/(draft|publish|versions)$/)
  if (!m) return null
  const file = await fileForCoach(store, me, m[1])
  const kind = m[2]
  if (!isKind(kind)) throw notFound()
  const action = m[3]

  if (action === 'draft' && method === 'GET') {
    const draft = await store.getDraft(file.id, kind)
    if (draft) return json({ data: JSON.parse(draft.data), updatedAt: draft.updatedAt, fromVersion: null }, 200, headers)
    // No draft yet: start from the latest published version, if any.
    const latest = (await store.listVersions(file.id, kind)).at(-1)
    return json({ data: latest ? JSON.parse(latest.data) : null, updatedAt: null, fromVersion: latest?.version ?? null }, 200, headers)
  }

  if (action === 'draft' && method === 'PUT') {
    await store.putDraft(file.id, kind, planData(await readJson(request, MAX_PLAN)), now())
    return json({ ok: true }, 200, headers)
  }

  if (action === 'publish' && method === 'POST') {
    const note = str((await readJson(request)).note, 300)
    const draft = await store.getDraft(file.id, kind)
    if (!draft) throw new HttpError(409, 'no_draft')
    const versions = await store.listVersions(file.id, kind)
    const version = (versions.at(-1)?.version ?? 0) + 1
    await store.addVersion({ fileId: file.id, kind, version, data: draft.data, note, publishedAt: now(), authorId: me.id })
    await store.audit({ at: now(), actorId: me.id, action: 'published_plan', subjectId: file.id, detail: `${kind} v${version}` })
    return json({ version, note, publishedAt: now() }, 201, headers)
  }

  if (action === 'versions' && method === 'GET') {
    const versions = await store.listVersions(file.id, kind)
    return json(versions.map((v) => published(v)).reverse(), 200, headers)
  }

  throw notFound()
}
