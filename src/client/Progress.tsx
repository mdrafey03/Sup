import { Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { EmptyState, Panel } from '@/components/shared/page'
import { useLang, useT } from '@/i18n'
import { addDaysIso, isoDay, parseDay } from '@/lib/checkin-summary'
import { coachingApi, type DailyLogData, type PhotoSlot, type PhotoView, type TestView } from '@/lib/coaching-api'
import { PhotoImg } from './CheckIn'

/**
 * The client's progress: fitness tests their coach shared (personal bests marked),
 * weekly average weight, and first-vs-latest photos.
 */

/** Lower is better for timed efforts ("1 km walk time", min, mm:ss); higher otherwise. */
const lowerIsBetter = (name: string, unit: string) => /time/i.test(name) || /^(min|mins|minutes|mm:ss|sec to finish)$/i.test(unit.trim())
const value = (r: string) => {
  const m = r.match(/^(\d+):(\d{1,2})$/)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  const n = Number(r.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** For each test name, the id of the result that is the personal best. */
export function bestResults(tests: TestView[]) {
  const best = new Map<string, { key: string; v: number }>()
  for (const t of tests)
    t.results.forEach((r, i) => {
      const v = value(r.result)
      if (v === null) return
      const cur = best.get(r.name)
      const better = !cur || (lowerIsBetter(r.name, r.unit) ? v < cur.v : v > cur.v)
      if (better) best.set(r.name, { key: `${t.id}:${i}`, v })
    })
  return new Set([...best.values()].map((b) => b.key))
}

export function ProgressPage() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const [tests, setTests] = useState<TestView[] | null>(null)
  const [logs, setLogs] = useState<{ date: string; data: DailyLogData }[]>([])
  const [photos, setPhotos] = useState<PhotoView[]>([])
  const [today] = useState(() => isoDay(new Date()))

  useEffect(() => {
    let cancelled = false
    Promise.all([coachingApi.myTests(), coachingApi.myLogs(addDaysIso(today, -62), today), coachingApi.myPhotos()])
      .then(([tt, l, p]) => {
        if (cancelled) return
        setTests(tt)
        setLogs(l)
        setPhotos(p)
      })
      .catch(() => !cancelled && setTests([]))
    return () => {
      cancelled = true
    }
  }, [today])

  const fmt = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const bests = bestResults(tests ?? [])

  // Weekly averages of morning weight, newest first, for the last 8 weeks.
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const to = addDaysIso(today, -7 * i)
    const from = addDaysIso(to, -6)
    const w = logs
      .filter((l) => l.date >= from && l.date <= to)
      .map((l) => Number(l.data.weight))
      .filter((n) => Number.isFinite(n) && n > 0)
    return { from, avg: w.length ? Math.round((w.reduce((a, b) => a + b, 0) / w.length) * 10) / 10 : null }
  }).filter((w) => w.avg !== null)

  const slots: PhotoSlot[] = ['front', 'side', 'back']
  const pairs = slots
    .map((slot) => {
      const list = photos.filter((p) => p.slot === slot).sort((a, b) => a.takenOn.localeCompare(b.takenOn))
      return { slot, first: list[0], latest: list.length > 1 ? list.at(-1) : undefined }
    })
    .filter((p) => p.first)

  return (
    <>
      <header className="mb-4">
        <h1 className="font-display text-4xl leading-none font-black tracking-tight">
          <span className="text-gradient">{t('progress.title')}</span>
        </h1>
      </header>
      <div className="grid gap-4">
        <section>
          <h2 className="mb-2 font-display text-lg font-extrabold">{t('progress.tests')}</h2>
          {tests === null ? (
            <Panel>…</Panel>
          ) : tests.length === 0 ? (
            <EmptyState title={t('progress.noTests')} />
          ) : (
            <div className="grid gap-3">
              {[...tests].reverse().map((test) => (
                <Panel key={test.id}>
                  <p className="text-xs font-semibold text-muted-foreground">{fmt.format(parseDay(test.date))}</p>
                  <ul className="mt-1 grid gap-1 text-sm">
                    {test.results.map((r, i) => (
                      <li key={i} className="flex items-baseline justify-between gap-2">
                        <span>{r.name}</span>
                        <span className="flex items-center gap-1.5 font-display font-extrabold tabular-nums">
                          {r.result} {r.unit}
                          {bests.has(`${test.id}:${i}`) && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--fuel)]/15 px-1.5 py-0.5 text-[10px] font-bold text-[var(--fuel)]">
                              <Trophy className="size-3" aria-hidden />
                              {t('progress.best')}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              ))}
            </div>
          )}
        </section>

        {weeks.length > 0 && (
          <Panel>
            <h2 className="mb-2 font-display text-base font-extrabold">{t('progress.weight')}</h2>
            <ul className="grid gap-1 text-sm">
              {weeks.map((w) => (
                <li key={w.from} className="flex justify-between">
                  <span className="text-muted-foreground">{fmt.format(parseDay(w.from))}</span>
                  <b className="tabular-nums">{w.avg} kg</b>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {pairs.length > 0 && (
          <Panel>
            <h2 className="mb-2 font-display text-base font-extrabold">{t('progress.photos')}</h2>
            <div className="grid gap-3">
              {pairs.map((p) => (
                <div key={p.slot} className="grid grid-cols-2 gap-2">
                  <PhotoImg id={p.first!.id} alt={`${p.slot} ${p.first!.takenOn}`} className="aspect-[3/4] w-full" />
                  {p.latest ? <PhotoImg id={p.latest.id} alt={`${p.slot} ${p.latest.takenOn}`} className="aspect-[3/4] w-full" /> : <div />}
                </div>
              ))}
            </div>
          </Panel>
        )}
      </div>
    </>
  )
}
