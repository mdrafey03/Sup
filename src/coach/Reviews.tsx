import { ArrowLeft, LoaderCircle, MessageCircle, Send } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { TextAreaField } from '@/components/shared/fields'
import { EmptyState, Panel } from '@/components/shared/page'
import { Button, buttonVariants } from '@/components/ui/button'
import { SummaryLines, PhotoImg } from '@/client/CheckIn'
import { addDaysIso, parseDay, summarize, type Summary } from '@/lib/checkin-summary'
import {
  coachingApi,
  coachingErrorMessage,
  type CheckinView,
  type DailyLogData,
  type FileDetail,
  type NutritionPlan,
  type PhotoSlot,
  type ReviewQueueItem,
  type TestView,
  type TrainingPlan,
} from '@/lib/coaching-api'
import { cn } from '@/lib/utils'
import { waLink } from './Board'

/** Step 6: check-ins waiting for the coach, and the page to review one and reply. */

const fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const fmtDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const awaiting = (c: CheckinView) => !c.review || c.review.reviewedAt < c.submittedAt
const periodEnd = (c: CheckinView) => addDaysIso(c.periodStart, c.kind === 'monthly' ? 27 : 6)

/* ---------- The queue ---------- */

export function ReviewQueue() {
  const [queue, setQueue] = useState<ReviewQueueItem[] | null>(null)

  useEffect(() => {
    let cancelled = false
    coachingApi
      .reviews()
      .then((q) => !cancelled && setQueue(q))
      .catch((e: unknown) => {
        if (cancelled) return
        setQueue([])
        toast.error(coachingErrorMessage(e))
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (queue === null) return <Panel>Loading check-ins…</Panel>
  if (queue.length === 0) return <EmptyState title="All caught up" description="New weekly and monthly check-ins land here, oldest first." />

  return (
    <ul className="grid gap-2">
      {queue.map((q) => (
        <li key={q.checkinId}>
          <Link to={`/reviews/${q.fileId}?c=${q.checkinId}`} className="glass flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl p-4 transition-colors hover:bg-accent">
            <span className="font-display text-lg font-extrabold">{q.name}</span>
            <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold', q.kind === 'monthly' ? 'bg-brand-gradient text-primary-foreground' : 'bg-muted')}>
              {q.kind === 'monthly' ? 'Monthly' : 'Weekly'}
            </span>
            {q.hasQuestions && <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-bold text-primary">❓ Has questions</span>}
            <span className="w-full text-sm text-muted-foreground">
              From {fmt.format(parseDay(q.periodStart))} · sent {fmtDay.format(new Date(q.submittedAt))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/* ---------- Photos: before/after slider ---------- */

function CompareSlider({ before, after, slot }: { before: string; after: string; slot: string }) {
  const [pos, setPos] = useState(50)
  return (
    <figure>
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl">
        <PhotoImg id={after} alt={`${slot}, this check-in`} className="absolute inset-0 h-full w-full rounded-none" />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
          <PhotoImg id={before} alt={`${slot}, last time`} className="h-full w-full rounded-none" />
        </div>
        <div aria-hidden className="absolute inset-y-0 w-0.5 bg-white/90 shadow" style={{ left: `${pos}%` }} />
        <span className="absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white">Before</span>
        <span className="absolute top-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white">Now</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label={`Compare ${slot} photos`}
        className="mt-2 w-full accent-primary"
      />
      <figcaption className="text-center text-xs font-semibold text-muted-foreground capitalize">{slot}</figcaption>
    </figure>
  )
}

/* ---------- Small 4-week trend ---------- */

function Spark({ label, values, unit }: { label: string; values: (number | null)[]; unit: string }) {
  const nums = values.filter((v): v is number => v !== null)
  if (nums.length < 2) return null
  const min = Math.min(...nums)
  const max = Math.max(...nums)
  const pts = values
    .map((v, i) => (v === null ? null : `${(i / (values.length - 1)) * 100},${max === min ? 20 : 36 - ((v - min) / (max - min)) * 32}`))
    .filter(Boolean)
    .join(' ')
  const last = nums.at(-1)
  return (
    <div className="rounded-xl bg-muted/60 p-3">
      <p className="text-xs text-muted-foreground">{label}, last 4 weeks</p>
      <p className="font-display text-lg font-extrabold tabular-nums">
        {last}
        {unit}
      </p>
      <svg viewBox="0 0 100 40" className="mt-1 h-10 w-full text-primary" preserveAspectRatio="none" aria-hidden>
        <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <p className="sr-only">{values.map((v) => (v === null ? 'none' : `${v}${unit}`)).join(', ')}</p>
    </div>
  )
}

const num = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? null : Number(v))

/* ---------- One review ---------- */

const STARTERS = ['Great week: ', "Let's change: ", 'Focus for next week: ']

export function ReviewScreen() {
  const { fileId = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [file, setFile] = useState<FileDetail | null>(null)
  const [checkins, setCheckins] = useState<CheckinView[] | null>(null)
  const [logs, setLogs] = useState<{ date: string; data: DailyLogData }[]>([])
  const [tests, setTests] = useState<TestView[]>([])
  const [plans, setPlans] = useState<{ training: TrainingPlan | null; nutrition: NutritionPlan | null }>({ training: null, nutrition: null })
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([coachingApi.file(fileId), coachingApi.fileCheckins(fileId), coachingApi.fileTests(fileId), coachingApi.versions(fileId, 'training'), coachingApi.versions(fileId, 'nutrition')])
      .then(([f, c, t, tv, nv]) => {
        if (cancelled) return
        setFile(f)
        setCheckins(c)
        setTests(t)
        setPlans({ training: (tv.at(-1)?.data as TrainingPlan | undefined) ?? null, nutrition: (nv.at(-1)?.data as NutritionPlan | undefined) ?? null })
      })
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [fileId])

  const current = useMemo(() => {
    if (!checkins) return null
    const wanted = params.get('c')
    const byAge = [...checkins].sort((a, b) => a.submittedAt - b.submittedAt)
    return checkins.find((c) => c.id === wanted) ?? byAge.find(awaiting) ?? byAge.at(-1) ?? null
  }, [checkins, params])

  // Logs for the 8 weeks up to the end of this check-in (trend + month vs last month).
  useEffect(() => {
    if (!current) return
    let cancelled = false
    const end = periodEnd(current)
    coachingApi
      .fileLogs(fileId, addDaysIso(end, -55), end)
      .then((l) => !cancelled && setLogs(l))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [fileId, current])

  if (!file || !checkins) return <Panel>Loading…</Panel>
  if (!current) return <EmptyState title="No check-ins from this client yet" />

  const end = periodEnd(current)
  const earlier = checkins.filter((c) => c.periodStart < current.periodStart).sort((a, b) => b.periodStart.localeCompare(a.periodStart))
  const first = file.name.split(' ')[0]
  const text = drafts[current.id] ?? current.review?.text ?? ''
  const setText = (v: string) => setDrafts((d) => ({ ...d, [current.id]: v }))
  const waiting = awaiting(current)

  // Measurements against the last check-in that had each one.
  const measures = Object.entries(current.data.measurements ?? {})
    .filter(([, v]) => v)
    .map(([k, v]) => {
      const prev = earlier.find((c) => c.data.measurements?.[k as keyof NonNullable<CheckinView['data']['measurements']>])?.data.measurements?.[k as 'waist']
      const diff = prev ? Math.round((Number(v) - Number(prev)) * 10) / 10 : null
      return { k, v: String(v), prev: prev ?? null, diff }
    })

  // Photos: this check-in's, each against the latest earlier one of the same slot.
  const photos = (Object.entries(current.data.photos ?? {}) as [PhotoSlot, string | undefined][])
    .filter((e): e is [PhotoSlot, string] => Boolean(e[1]))
    .map(([slot, id]) => ({ slot, id, before: earlier.find((c) => c.data.photos?.[slot])?.data.photos?.[slot] ?? null }))

  // 4 weekly points ending with this check-in's last day.
  const weeks = [3, 2, 1, 0].map((w) => summarize(logs, addDaysIso(end, -7 * w - 6), addDaysIso(end, -7 * w), plans.training, plans.nutrition))
  const load = logs
    .filter((l) => l.date >= current.periodStart && l.date <= end)
    .reduce((s, l) => s + (Number(l.data.training?.minutes) || 0) * (l.data.training?.intensity ?? 0), 0)
  const summary: Summary | null = current.data.summary ?? (logs.length ? summarize(logs, current.periodStart, end, plans.training, plans.nutrition) : null)
  const monthTests = current.kind === 'monthly' ? tests.filter((t) => t.date >= current.periodStart && t.date <= end) : []

  const answers: [string, string | undefined][] = [
    ['Win', current.data.win],
    [current.kind === 'monthly' ? 'Change next month' : 'Got in the way', current.data.obstacle],
    [current.kind === 'monthly' ? 'Goals' : 'Focus for next week', current.data.focus],
    [current.kind === 'monthly' ? 'Closeness to goal' : 'Rating', current.data.rating !== undefined ? `${current.data.rating}/10` : undefined],
  ]

  async function send() {
    if (!current || !text.trim()) return
    setBusy(true)
    try {
      await coachingApi.reviewCheckin(fileId, current.id, text.trim())
      toast.success(`Reply sent. ${first} sees it in the app.`)
      const next = (await coachingApi.reviews())[0]
      navigate(next ? `/reviews/${next.fileId}?c=${next.checkinId}` : '/reviews')
      if (next?.fileId === fileId) setCheckins(await coachingApi.fileCheckins(fileId))
    } catch (e) {
      toast.error(coachingErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Link to="/reviews" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Reviews
      </Link>
      <header className="mb-4">
        <p className="eyebrow">{current.kind === 'monthly' ? 'Monthly check-in' : 'Weekly check-in'}</p>
        <h1 className="mt-1 font-display text-4xl leading-none font-black tracking-tight">
          <Link to={`/files/${fileId}`} className="text-gradient hover:underline">
            {file.name}
          </Link>
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {fmt.format(parseDay(current.periodStart))} – {fmt.format(parseDay(end))} · sent {fmtDay.format(new Date(current.submittedAt))}
          {!waiting && current.review && ` · you replied ${fmtDay.format(new Date(current.review.reviewedAt))}`}
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px] lg:items-start">
        <div className="grid gap-4">
          {current.data.questions?.trim() && (
            <Panel className="border-2 border-primary/60">
              <p className="text-xs font-bold text-primary">❓ Questions for you</p>
              <p className="mt-1 whitespace-pre-wrap">{current.data.questions}</p>
            </Panel>
          )}

          <Panel>
            <h2 className="font-display text-lg font-extrabold">In their words</h2>
            <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
              {answers.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="whitespace-pre-wrap">{v || '—'}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel>
            <h2 className="font-display text-lg font-extrabold">The numbers</h2>
            {summary ? (
              <div className="mt-2">
                <SummaryLines s={summary} />
                {load > 0 && <p className="mt-1 text-sm">Training load {Math.round(load)} (minutes × effort)</p>}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No logs for this period.</p>
            )}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Spark label="Weight" unit=" kg" values={weeks.map((w) => num(w.avgWeight))} />
              <Spark label="Daily score" unit="%" values={weeks.map((w) => num(w.avgScore))} />
              <Spark label="Steps" unit="" values={weeks.map((w) => num(w.avgSteps))} />
            </div>
          </Panel>

          {measures.length > 0 && (
            <Panel>
              <h2 className="font-display text-lg font-extrabold">Measurements</h2>
              <ul className="mt-2 grid gap-1 text-sm tabular-nums">
                {measures.map((m) => (
                  <li key={m.k}>
                    <span className="capitalize">{m.k === 'bodyFat' ? 'Body fat' : m.k}</span>{' '}
                    {m.prev ? (
                      <>
                        {m.prev} → <b>{m.v}</b>{' '}
                        <span className="text-muted-foreground">
                          ({m.diff !== null && m.diff > 0 ? '+' : ''}
                          {m.diff})
                        </span>
                      </>
                    ) : (
                      <>
                        <b>{m.v}</b> <span className="text-muted-foreground">(first time)</span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {photos.length > 0 && (
            <Panel>
              <h2 className="font-display text-lg font-extrabold">Photos</h2>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {photos.map((p) =>
                  p.before ? (
                    <CompareSlider key={p.slot} slot={p.slot} before={p.before} after={p.id} />
                  ) : (
                    <figure key={p.slot}>
                      <PhotoImg id={p.id} alt={p.slot} className="aspect-[3/4] w-full" />
                      <figcaption className="mt-1 text-center text-xs font-semibold text-muted-foreground capitalize">{p.slot} · first photo</figcaption>
                    </figure>
                  ),
                )}
              </div>
            </Panel>
          )}

          {monthTests.length > 0 && (
            <Panel>
              <h2 className="font-display text-lg font-extrabold">Fitness tests this month</h2>
              {monthTests.map((t) => (
                <div key={t.id} className="mt-2">
                  <p className="text-xs text-muted-foreground">{fmt.format(parseDay(t.date))}</p>
                  <ul className="text-sm">
                    {t.results.map((r) => (
                      <li key={r.name}>
                        {r.name}: <b>{r.result}</b> {r.unit}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </Panel>
          )}
        </div>

        <Panel className="lg:sticky lg:top-6">
          <h2 className="font-display text-lg font-extrabold">Your reply</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[...(current.data.questions?.trim() ? ['Your question: '] : []), ...STARTERS].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setText(`${text}${text && !text.endsWith('\n') ? '\n' : ''}${s}`)}
                className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold hover:bg-accent"
              >
                + {s.replace(/: $/, '')}
              </button>
            ))}
          </div>
          <TextAreaField label={`Reply to ${first}`} value={text} onChange={setText} placeholder="What went well, what changes, the focus for next week…" className="mt-2" />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={send} disabled={busy || !text.trim()}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Send aria-hidden />}
              {waiting ? 'Send reply' : 'Update reply'}
            </Button>
            {text.trim() && (
              <a
                href={waLink(file.phone, `Hi ${first}, my reply to your check-in:\n\n${text.trim()}`)}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: 'outline' })}
              >
                <MessageCircle aria-hidden />
                Share on WhatsApp
              </a>
            )}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Need to change the plan?</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <Link to={`/files/${fileId}?tab=training`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Adjust training
            </Link>
            <Link to={`/files/${fileId}?tab=nutrition`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Adjust nutrition
            </Link>
          </div>
        </Panel>
      </div>
    </>
  )
}
