import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { handle } from '../../worker/src/handler'
import { memoryPhotoStore, memoryVaultStore } from '../../worker/src/protocol'
import { blankDoc, blankWeek } from '@/lib/factory'
import { MAX_EDGE, fitWithin, keepSmaller, renameFor, shouldResize } from '@/lib/photo-resize'
import type { KeyValueStore, StorageAdapter } from '@/lib/storage/adapter'
import { PHOTO_UPLOADS_AT_ONCE, STATE_KEY, SyncEngine, inParallel } from '@/lib/sync/engine'
import { canonical } from '@/lib/sync/records'
import { ACTIVE_FOR_MS, PULL_ACTIVE_MS, PULL_IDLE_MS, pullDelay } from '@/lib/sync/runtime'
import type { HubDoc, Member } from '@/lib/types'

const WEEK = '2026-11-02'

describe('photo sizing', () => {
  it('caps the long edge and keeps the aspect ratio', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: MAX_EDGE, height: 1500 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1500, height: MAX_EDGE })
    expect(fitWithin(8000, 2000, 1600)).toEqual({ width: 1600, height: 400 })
  })

  it('never enlarges a small photo', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(MAX_EDGE, 10)).toEqual({ width: MAX_EDGE, height: 10 })
  })

  it('keeps at least one pixel and copes with nonsense sizes', () => {
    expect(fitWithin(100_000, 1)).toEqual({ width: MAX_EDGE, height: 1 })
    expect(fitWithin(0, 100)).toEqual({ width: 0, height: 0 })
    expect(fitWithin(Number.NaN, 100)).toEqual({ width: 0, height: 0 })
  })

  it('re-encodes big photos but leaves small ones and GIFs alone', () => {
    expect(shouldResize('image/jpeg', 4_000_000, 4032, 3024)).toBe(true)
    // Within size but heavy, as a PNG screenshot often is.
    expect(shouldResize('image/png', 3_000_000, 1200, 2600 / 2)).toBe(true)
    expect(shouldResize('image/jpeg', 200_000, 1200, 900)).toBe(false)
    expect(shouldResize('image/gif', 9_000_000, 4000, 3000)).toBe(false)
  })

  it('keeps the original whenever re-encoding did not make it smaller', () => {
    const original = new Blob([new Uint8Array(1000)], { type: 'image/jpeg' })
    const smaller = new Blob([new Uint8Array(200)], { type: 'image/webp' })
    const bigger = new Blob([new Uint8Array(2000)], { type: 'image/webp' })
    expect(keepSmaller(original, smaller)).toBe(smaller)
    expect(keepSmaller(original, bigger)).toBe(original)
    expect(keepSmaller(original, null)).toBe(original)
    expect(keepSmaller(original, new Blob([]))).toBe(original)
  })

  it('renames to the new format so downloads open correctly', () => {
    expect(renameFor('IMG_1234.HEIC', 'image/webp')).toBe('IMG_1234.webp')
    expect(renameFor('front view.jpeg', 'image/jpeg')).toBe('front view.jpg')
    expect(renameFor('noext', 'image/webp')).toBe('noext.webp')
    expect(renameFor('.png', 'image/webp')).toBe('photo.webp')
    expect(renameFor('odd.bmp', 'image/bmp')).toBe('odd.bmp')
  })
})

describe('sync timing', () => {
  it('checks quickly while things are changing, then slows down', () => {
    const now = 1_000_000
    expect(pullDelay(now, now - 1000)).toBe(PULL_ACTIVE_MS)
    expect(pullDelay(now, now - ACTIVE_FOR_MS - 1)).toBe(PULL_IDLE_MS)
    expect(pullDelay(now, 0)).toBe(PULL_IDLE_MS)
  })

  it('runs work in parallel without exceeding the limit, and finishes it all', async () => {
    let running = 0
    let peak = 0
    const done: number[] = []
    await inParallel([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running++
      peak = Math.max(peak, running)
      await new Promise((resolve) => setTimeout(resolve, 5))
      done.push(n)
      running--
    })
    expect(peak).toBe(3)
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7])
    await inParallel([], 3, async () => {})
  })
})

describe('change detection', () => {
  it('reuses the text of unchanged records and sees edited ones', () => {
    const doc = produce(blankDoc(), (draft) => {
      draft.members[draft.activeId].weeks[WEEK] = blankWeek()
    })
    const week = doc.members[doc.activeId].weeks[WEEK]
    expect(Object.isFrozen(week)).toBe(true)
    const first = canonical(week)
    expect(canonical(week)).toBe(first)
    const edited = produce(doc, (draft) => {
      draft.members[draft.activeId].weeks[WEEK].instagram.notes = 'Felt strong'
    })
    const editedWeek = edited.members[edited.activeId].weeks[WEEK]
    expect(canonical(editedWeek)).not.toBe(first)
    expect(canonical(editedWeek)).toContain('Felt strong')
  })

  it('does not cache objects that can still change', () => {
    const loose: Record<string, unknown> = { a: 1 }
    expect(canonical(loose)).toBe('{"a":1}')
    loose.a = 2
    expect(canonical(loose)).toBe('{"a":2}')
  })
})

function harness() {
  const vaults = memoryVaultStore()
  const photos = memoryPhotoStore()
  let inFlightPuts = 0
  let peakPuts = 0
  const pushBodies: string[] = []
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const isPut = request.method === 'PUT'
    if (request.method === 'POST' && request.url.endsWith('/v1/records')) pushBodies.push(await request.clone().text())
    if (isPut) peakPuts = Math.max(peakPuts, ++inFlightPuts)
    try {
      if (isPut) await new Promise((resolve) => setTimeout(resolve, 5))
      return await handle(request, { vaults, photos, allowedOrigins: [], maxVaults: 3, whoop: null })
    } finally {
      if (isPut) inFlightPuts--
    }
  }) as typeof fetch

  const photoBlobs = new Map<string, Blob>()
  const values = new Map<string, unknown>()
  let stateWrites = 0
  const local: StorageAdapter & KeyValueStore = {
    loadDoc: async () => undefined,
    saveDoc: async () => {},
    putPhoto: async (id, blob) => void photoBlobs.set(id, blob),
    getPhoto: async (id) => photoBlobs.get(id),
    deletePhoto: async (id) => void photoBlobs.delete(id),
    listPhotoIds: async () => [...photoBlobs.keys()],
    getValue: async <T,>(key: string) => structuredClone(values.get(key)) as T | undefined,
    setValue: async (key, value) => {
      if (key === STATE_KEY) stateWrites++
      if (value === undefined) values.delete(key)
      else values.set(key, structuredClone(value))
    },
  }
  const host = { doc: blankDoc() as HubDoc, getDoc: () => host.doc, applyDoc: (next: HubDoc) => void (host.doc = next) }
  const engine = new SyncEngine({ host, local, baseUrl: 'https://sync.test', fetch: fetchImpl })
  const edit = (recipe: (member: Member) => void) => {
    host.doc = produce(host.doc, (draft) => recipe(draft.members[draft.activeId]))
  }
  return {
    engine,
    edit,
    photoBlobs,
    photos,
    pushBodies,
    peakPuts: () => peakPuts,
    stateWrites: () => stateWrites,
  }
}

describe('sync rounds', () => {
  it('uploads several photos at once', async () => {
    const h = harness()
    h.edit((m) => {
      m.weeks[WEEK] = blankWeek()
      for (const slot of ['front', 'left', 'back'] as const) {
        const id = `photo-${slot}-1`
        h.photoBlobs.set(id, new Blob([slot], { type: 'image/webp' }))
        m.weeks[WEEK].photos[slot] = { id, name: `${slot}.webp`, type: 'image/webp', size: slot.length }
      }
    })
    await h.engine.create()
    await h.engine.sync()
    expect(h.photos.size()).toBe(3)
    expect(h.peakPuts()).toBe(Math.min(3, PHOTO_UPLOADS_AT_ONCE))
    expect(h.engine.snapshot).toMatchObject({ status: 'synced', photosLeft: 0 })
  })

  it('sends only the record that changed, and skips rewriting state when nothing did', async () => {
    const h = harness()
    h.edit((m) => {
      for (const week of ['2026-10-05', '2026-10-12', '2026-10-19', WEEK]) m.weeks[week] = blankWeek()
    })
    await h.engine.create()
    await h.engine.sync()
    expect(h.pushBodies.length).toBe(1)
    // The next pull steps the cursor past this device's own upload.
    await h.engine.sync()

    // An idle check finds nothing new: no push, and the saved state is left alone.
    const writes = h.stateWrites()
    await h.engine.sync()
    expect(h.pushBodies.length).toBe(1)
    expect(h.stateWrites()).toBe(writes)

    h.edit((m) => {
      m.weeks[WEEK].instagram.notes = 'Legs'
    })
    await h.engine.sync()
    expect(h.pushBodies.length).toBe(2)
    const changes = (JSON.parse(h.pushBodies[1]) as { changes: { key: string }[] }).changes
    expect(changes.map((c) => c.key)).toEqual([expect.stringMatching(/^week:.+:2026-11-02$/)])
    expect(h.stateWrites()).toBe(writes + 1)
  })
})
