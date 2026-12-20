import { Plus, Send, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { PhotoImg, SummaryLines } from '@/client/CheckIn'
import { bestResults } from '@/client/Progress'
import { Field } from '@/components/shared/fields'
import { EmptyState, Panel } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { addDaysIso, isoDay, parseDay } from '@/lib/checkin-summary'
import { coachingApi, coachingErrorMessage, type CheckinView, type DailyLogData, type FileDetail, type TestView } from '@/lib/coaching-api'

/** Coach: a client's daily logs and check-ins (read-only), the check-in schedule, and fitness tests. */

const fmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function Schedule({ file }: { file: FileDetail }) {
  const [day, setDay] = useState(String(file.checkinDay ?? 0))
  const [anchor, setAnchor] = useState(file.monthlyAnchor ?? '')
  async function save() {
    try {
      await coachingApi.setSchedule(file.id, Number(day), anchor || null)
      toast.success('Check-in schedule saved. The client sees it on their next refresh.')
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    }
  }
  return (
    <Panel className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Weekly check-in day</span>
        <select className="h-11 rounded-xl border border-border bg-transparent px-3 text-sm" value={day} onChange={(e) => setDay(e.target.value)}>
          {DAYS.map((d, i) => (
            <option key={d} value={i}>
              {d}
            </option>
          ))}
        </select>
      </label>
      <Field label="Monthly check-ins count from (blank = plan start)" type="date" value={anchor} onChange={setAnchor} />
      <Button variant="outline" onClick={save}>
        Save schedule
      </Button>
    </Panel>
  )
}

function DayRow({ date, log }: { date: string; log: DailyLogData }) {
  const sets = Object.values(log.training?.sets ?? {}).flat().filter((s) => s.r).length
  const meals = Object.values(log.food ?? {}).filter((f) => f.option || f.other?.trim()).length
  const bits = [
    log.weight && `${log.weight} kg`,
    log.sleep && `sleep ${log.sleep} h`,
    log.steps && `${Number(log.steps).toLocaleString('en-IN')} steps`,
    log.water && `water ${log.water} L`,
    log.training?.done === true ? 'trained as planned' : log.training?.done === false ? 'skipped training' : sets ? `${sets} set${sets === 1 ? '' : 's'} logged` : null,
    log.training?.minutes && log.training.intensity !== undefined && `${log.training.minutes} min @ ${log.training.intensity}/10`,
    meals ? `${meals} meal${meals === 1 ? '' : 's'} logged` : null,
  ].filter(Boolean)
  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <b className="text-sm">{fmt.format(parseDay(date))}</b>
        <span className="text-xs text-muted-foreground">
          {log.ratings ? `energy ${log.ratings.energy ?? '–'} · soreness ${log.ratings.soreness ?? '–'} · stress ${log.ratings.stress ?? '–'}` : ''}
        </span>
      </div>
      <p className="text-sm">{bits.join(' · ') || '—'}</p>
      {log.note && <p className="mt-0.5 text-xs text-muted-foreground italic">“{log.note}”</p>}
    </li>
  )
}

export function LogsTab({ file }: { file: FileDetail }) {
  const [today] = useState(() => isoDay(new Date()))
  const [logs, setLogs] = useState<{ date: string; data: DailyLogData }[] | null>(null)
  const [checkins, setCheckins] = useState<CheckinView[]>([])

  useEffect(() => {
    if (!file.consentGiven) return
    let cancelled = false
    Promise.all([coachingApi.fileLogs(file.id, addDaysIso(today, -13), today), coachingApi.fileCheckins(file.id)])
      .then(([l, c]) => {
        if (cancelled) return
        setLogs(l)
        setCheckins(c)
      })
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [file.id, file.consentGiven, today])

  if (!file.consentGiven) return <EmptyState title="Closed until consent" description="Logs and check-ins open once the client agrees to the consent notice." />

  return (
    <div className="grid gap-4">
      <Schedule file={file} />
      <section>
        <h3 className="mb-2 font-display text-lg font-extrabold">Check-ins</h3>
        {checkins.length === 0 ? (
          <EmptyState title="No check-ins yet" />
        ) : (
          <div className="grid gap-3">
            {checkins.map((c) => (
              <Panel key={c.id}>
                <p className="text-xs font-semibold text-primary uppercase">
                  {c.kind} · from {fmt.format(parseDay(c.periodStart))} · sent {fmt.format(new Date(c.submittedAt))}
                </p>
                <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                  {(
                    [
                      ['Win', c.data.win],
                      [c.kind === 'monthly' ? 'Change next month' : 'Got in the way', c.data.obstacle],
                      [c.kind === 'monthly' ? 'Goals' : 'Focus', c.data.focus],
                      [c.kind === 'monthly' ? 'Closeness to goal' : 'Rating', c.data.rating !== undefined ? `${c.data.rating}/10` : undefined],
                      ['Questions for you', c.data.questions],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs text-muted-foreground">{k}</dt>
                      <dd className="whitespace-pre-wrap">{v || '—'}</dd>
                    </div>
                  ))}
                </dl>
                {c.data.measurements && Object.values(c.data.measurements).some(Boolean) && (
                  <p className="mt-2 text-sm">
                    <b>Measurements:</b>{' '}
                    {Object.entries(c.data.measurements)
                      .filter(([, v]) => v)
                      .map(([k, v]) => `${k} ${v}`)
                      .join(' · ')}
                  </p>
                )}
                {c.data.summary && (
                  <div className="mt-2 rounded-xl bg-muted/60 p-3">
                    <SummaryLines s={c.data.summary} />
                  </div>
                )}
                {c.data.photos && Object.values(c.data.photos).some(Boolean) && (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {Object.entries(c.data.photos).map(([slot, id]) => (id ? <PhotoImg key={slot} id={id} alt={slot} className="aspect-[3/4] w-full" /> : null))}
                  </div>
                )}
                {c.review && (
                  <div className="mt-2 rounded-xl border border-primary/30 p-3 text-sm">
                    <p className="text-xs font-semibold text-primary">Your reply · {fmt.format(new Date(c.review.reviewedAt))}</p>
                    <p className="mt-1 whitespace-pre-wrap">{c.review.text}</p>
                  </div>
                )}
                <Link to={`/reviews/${file.id}?c=${c.id}`} className="mt-2 inline-block text-sm font-semibold text-primary hover:underline">
                  {!c.review || c.review.reviewedAt < c.submittedAt ? 'Review and reply' : 'Open review'}
                </Link>
              </Panel>
            ))}
          </div>
        )}
      </section>
      <section>
        <h3 className="mb-2 font-display text-lg font-extrabold">Last 14 days</h3>
        {logs === null ? (
          <Panel>Loading…</Panel>
        ) : logs.length === 0 ? (
          <EmptyState title="Nothing logged in the last 14 days" />
        ) : (
          <Panel className="py-1">
            <ul className="divide-y divide-border">
              {[...logs].reverse().map((l) => (
                <DayRow key={l.date} date={l.date} log={l.data} />
              ))}
            </ul>
          </Panel>
        )}
      </section>
    </div>
  )
}

/* ---------- Fitness tests ---------- */

const STARTER: { name: string; unit: string }[] = [
  { name: 'Push-ups max', unit: 'reps' },
  { name: 'Plank hold', unit: 'sec' },
  { name: 'Squat 5-rep max', unit: 'kg' },
  { name: '1 km walk/run time', unit: 'mm:ss' },
  { name: 'Sit-and-reach', unit: 'cm' },
]

export function TestsTab({ file }: { file: FileDetail }) {
  const [today] = useState(() => isoDay(new Date()))
  const [tests, setTests] = useState<TestView[] | null>(null)
  const [date, setDate] = useState(today)
  const [rows, setRows] = useState(STARTER.map((s) => ({ ...s, result: '' })))
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    coachingApi
      .fileTests(file.id)
      .then((t) => !cancelled && setTests(t))
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [file.id])

  const setRow = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  async function share() {
    setBusy(true)
    try {
      const saved = await coachingApi.addTest(
        file.id,
        date,
        rows.filter((r) => r.name.trim() && r.result.trim()).map(({ name, result, unit }) => ({ name, result, unit })),
      )
      setTests((t) => [...(t ?? []), saved])
      setRows(STARTER.map((s) => ({ ...s, result: '' })))
      toast.success('Saved and shared. The client sees it under Progress → Fitness tests.')
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: string) {
    if (!window.confirm('Delete this test result? The client will no longer see it.')) return
    try {
      await coachingApi.deleteTest(file.id, id)
      setTests((t) => (t ?? []).filter((x) => x.id !== id))
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    }
  }

  const bests = bestResults(tests ?? [])

  return (
    <div className="grid gap-4">
      <Panel className="grid gap-3">
        <h3 className="font-display text-base font-extrabold">New fitness test</h3>
        <Field className="max-w-xs" label="Test date" type="date" value={date} onChange={setDate} />
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_7rem_6rem_auto] items-end gap-2">
            <Field label={i === 0 ? 'Test' : ''} value={r.name} onChange={(v) => setRow(i, { name: v })} />
            <Field label={i === 0 ? 'Result' : ''} value={r.result} onChange={(v) => setRow(i, { result: v })} placeholder="e.g. 25" />
            <Field label={i === 0 ? 'Unit' : ''} value={r.unit} onChange={(v) => setRow(i, { unit: v })} />
            <Button variant="ghost" size="icon-sm" aria-label="Remove row" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setRows((r) => [...r, { name: '', unit: '', result: '' }])}>
            <Plus aria-hidden />
            Add test
          </Button>
          <Button onClick={share} disabled={busy || !rows.some((r) => r.name.trim() && r.result.trim())}>
            <Send aria-hidden />
            Save and share with client
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Only rows with a result are saved. The client sees it at once under Progress → Fitness tests, with personal bests marked.</p>
      </Panel>
      {tests === null ? (
        <Panel>Loading…</Panel>
      ) : tests.length === 0 ? (
        <EmptyState title="No fitness tests yet" />
      ) : (
        [...tests].reverse().map((t) => (
          <Panel key={t.id}>
            <div className="flex items-center justify-between">
              <b className="text-sm">{fmt.format(parseDay(t.date))}</b>
              <Button variant="ghost" size="icon-sm" aria-label="Delete test" onClick={() => void remove(t.id)}>
                <Trash2 aria-hidden />
              </Button>
            </div>
            <ul className="mt-1 grid gap-1 text-sm">
              {t.results.map((r, i) => (
                <li key={i} className="flex justify-between">
                  <span>{r.name}</span>
                  <span className="font-bold tabular-nums">
                    {r.result} {r.unit} {bests.has(`${t.id}:${i}`) && <span className="ml-1 text-xs text-[var(--fuel)]">★ best</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        ))
      )}
    </div>
  )
}
