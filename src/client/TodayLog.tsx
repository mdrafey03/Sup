import { Check, Droplets, LoaderCircle, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Field, TextAreaField } from '@/components/shared/fields'
import { Panel } from '@/components/shared/page'
import { Segmented } from '@/components/shared/Segmented'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n'
import type { StringKey } from '@/i18n/strings'
import { addDaysIso, dayIntake, dayScore, isoDay, sessionFor } from '@/lib/checkin-summary'
import { CoachingApiError, coachingApi, coachingErrorMessage, type DailyLogData, type NutritionPlan, type TrainingPlan } from '@/lib/coaching-api'
import { cn } from '@/lib/utils'
import { usePlans } from './MyPlan'

/**
 * The client's daily log, against the plan their coach published. Everything saves to
 * the phone first; if there's no internet it waits in a queue and is sent when the
 * connection comes back, so logging works in the gym.
 */

const QUEUE = 'fittrack-log-queue'
type Queue = Record<string, DailyLogData>

const readQueue = (): Queue => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE) ?? '{}') as Queue
  } catch {
    return {}
  }
}
const writeQueue = (q: Queue) => {
  try {
    localStorage.setItem(QUEUE, JSON.stringify(q))
  } catch {
    /* storage full: nothing more we can do offline */
  }
}

/** Sends anything saved offline. Called on open and whenever the phone comes back online. */
export async function flushLogQueue() {
  const queue = readQueue()
  for (const [date, data] of Object.entries(queue)) {
    try {
      await coachingApi.saveLog(date, data)
      const left = readQueue()
      delete left[date]
      writeQueue(left)
    } catch (error) {
      if (error instanceof CoachingApiError && error.code === 'offline') return
      // Too old to send (locked) or rejected: drop it rather than retry forever.
      const left = readQueue()
      delete left[date]
      writeQueue(left)
    }
  }
}

function Rating({ label, value, onChange }: { label: string; value: number | undefined; onChange: (n: number) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex justify-between text-xs font-medium text-muted-foreground">
        {label}
        <b className="text-foreground tabular-nums">{value ?? '–'}</b>
      </span>
      <input type="range" min={0} max={10} step={1} value={value ?? 5} onChange={(e) => onChange(Number(e.target.value))} className={cn('accent-[var(--primary)]', value === undefined && 'opacity-50')} />
    </label>
  )
}

export function TodayLog() {
  const t = useT()
  const { plans } = usePlans()
  const [today] = useState(() => isoDay(new Date()))
  const [date, setDate] = useState(today)
  const [history, setHistory] = useState<Record<string, DailyLogData>>({})
  const [edits, setEdits] = useState<Record<string, DailyLogData>>({})
  const [busy, setBusy] = useState(false)

  const training = (plans?.training?.data as TrainingPlan | undefined) ?? null
  const nutrition = (plans?.nutrition?.data as NutritionPlan | undefined) ?? null

  // Last 3 weeks of logs: for "last time" numbers and editing yesterday.
  useEffect(() => {
    let cancelled = false
    void flushLogQueue().finally(() =>
      coachingApi
        .myLogs(addDaysIso(today, -21), today)
        .then((rows) => {
          if (cancelled) return
          const map = Object.fromEntries(rows.map((r) => [r.date, r.data]))
          setHistory({ ...map, ...readQueue() })
        })
        .catch(() => !cancelled && setHistory(readQueue())),
    )
    const online = () => void flushLogQueue()
    window.addEventListener('online', online)
    return () => {
      cancelled = true
      window.removeEventListener('online', online)
    }
  }, [today])

  // What's on screen: unsaved edits for this day, else what was saved.
  const log = edits[date] ?? history[date] ?? {}
  const set = useCallback(
    (fn: (l: DailyLogData) => DailyLogData) => setEdits((e) => ({ ...e, [date]: fn(e[date] ?? history[date] ?? {}) })),
    [date, history],
  )
  const session = sessionFor(training, date)
  const intake = dayIntake(log, nutrition)
  const score = dayScore(log, date, training, nutrition)

  /** The most recent earlier log with sets for this exercise, as "40×8, 40×8". */
  const lastTime = (exerciseId: string) => {
    const earlier = Object.keys(history)
      .filter((d) => d < date)
      .sort()
      .reverse()
    for (const d of earlier) {
      const sets = history[d]?.training?.sets?.[exerciseId]?.filter((s) => s.r)
      if (sets?.length) return sets.map((s) => `${s.w || '–'}×${s.r}`).join(', ')
    }
    return null
  }

  async function save() {
    setBusy(true)
    setHistory((h) => ({ ...h, [date]: log }))
    try {
      await coachingApi.saveLog(date, log)
      toast.success(t('common.saved'))
    } catch (error) {
      if (error instanceof CoachingApiError && error.code === 'offline') {
        writeQueue({ ...readQueue(), [date]: log })
        toast.success(t('log.savedOffline'))
      } else toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const water = Number(log.water ?? 0) || 0
  const addWater = (l: number) => set((x) => ({ ...x, water: String(Math.max(0, Math.round((water + l) * 100) / 100)) }))

  return (
    <div className="grid gap-4">
      <Segmented<string>
        label={t('log.day')}
        value={date}
        onChange={setDate}
        options={[
          { value: today, label: t('nav.today') },
          { value: addDaysIso(today, -1), label: t('log.yesterday') },
        ]}
      />

      {score !== null && Object.keys(log).length > 0 && <p className="text-sm font-semibold text-primary">{t('log.score', { score: String(score) })}</p>}

      <Panel className="grid gap-3">
        <h2 className="font-display text-lg font-extrabold">{t('log.morning')}</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('log.weightShort')} numeric unit="kg" value={log.weight ?? ''} onChange={(v) => set((l) => ({ ...l, weight: v }))} />
          <Field label={t('log.sleepShort')} numeric unit="h" value={log.sleep ?? ''} onChange={(v) => set((l) => ({ ...l, sleep: v }))} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {(['energy', 'sleepQuality', 'soreness', 'stress'] as const).map((k) => (
            <Rating key={k} label={t(`log.${k}` as StringKey)} value={log.ratings?.[k]} onChange={(n) => set((l) => ({ ...l, ratings: { ...l.ratings, [k]: n } }))} />
          ))}
        </div>
      </Panel>

      <Panel className="grid gap-3">
        {!training ? (
          <p className="text-sm text-muted-foreground">{t('log.noPlan')}</p>
        ) : !session ? (
          <p className="text-sm">{t('log.restToday')}</p>
        ) : (
          <>
            <h2 className="font-display text-lg font-extrabold">{t('log.session', { name: session.name || '—' })}</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant={log.training?.done === true ? 'default' : 'outline'} size="sm" onClick={() => set((l) => ({ ...l, training: { ...l.training, done: l.training?.done === true ? undefined : true } }))}>
                <Check aria-hidden />
                {t('log.doneAsPlanned')}
              </Button>
              <Button variant={log.training?.done === false ? 'default' : 'ghost'} size="sm" onClick={() => set((l) => ({ ...l, training: { ...l.training, done: l.training?.done === false ? undefined : false } }))}>
                {t('log.skipped')}
              </Button>
            </div>
            {session.exercises.map((ex) => {
              const count = Math.min(10, Math.max(1, parseInt(ex.sets, 10) || 3))
              const sets = log.training?.sets?.[ex.id] ?? []
              const last = lastTime(ex.id)
              const setSet = (i: number, patch: Partial<{ w: string; r: string }>) =>
                set((l) => {
                  const cur = [...(l.training?.sets?.[ex.id] ?? [])]
                  while (cur.length <= i) cur.push({ w: '', r: '' })
                  cur[i] = { ...cur[i], ...patch }
                  return { ...l, training: { ...l.training, sets: { ...l.training?.sets, [ex.id]: cur } } }
                })
              return (
                <div key={ex.id} className="rounded-xl bg-muted/60 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold">{ex.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {ex.sets} × {ex.reps}
                      {ex.rest ? ` · ${ex.rest}` : ''}
                    </span>
                  </div>
                  {last && <p className="text-[11px] text-muted-foreground">{t('log.last', { sets: last })}</p>}
                  <div className="mt-2 grid gap-1.5">
                    {Array.from({ length: count }, (_, i) => (
                      <div key={i} className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2 text-xs">
                        <span className="text-muted-foreground">{t('log.set', { n: String(i + 1) })}</span>
                        <input
                          inputMode="decimal"
                          aria-label={`${ex.name} ${t('log.set', { n: String(i + 1) })} ${t('log.kg')}`}
                          placeholder={t('log.kg')}
                          className="h-9 w-full min-w-0 rounded-lg border border-border bg-transparent px-2 text-sm"
                          value={sets[i]?.w ?? ''}
                          onChange={(e) => setSet(i, { w: e.target.value })}
                        />
                        <input
                          inputMode="numeric"
                          aria-label={`${ex.name} ${t('log.set', { n: String(i + 1) })} ${t('log.reps')}`}
                          placeholder={t('log.reps')}
                          className="h-9 w-full min-w-0 rounded-lg border border-border bg-transparent px-2 text-sm"
                          value={sets[i]?.r ?? ''}
                          onChange={(e) => setSet(i, { r: e.target.value })}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('log.minutes')} numeric unit="min" value={log.training?.minutes ?? ''} onChange={(v) => set((l) => ({ ...l, training: { ...l.training, minutes: v } }))} />
              <Rating label={t('log.howHard')} value={log.training?.intensity} onChange={(n) => set((l) => ({ ...l, training: { ...l.training, intensity: n } }))} />
            </div>
          </>
        )}
      </Panel>

      {nutrition && (
        <Panel className="grid gap-3">
          <h2 className="font-display text-lg font-extrabold">{t('log.foodTitle')}</h2>
          {intake && (
            <p className="text-sm font-semibold tabular-nums">
              {t('log.totals', { kcal: String(intake.kcal), kcalTarget: nutrition.targets.kcal || '–', protein: String(intake.protein), proteinTarget: nutrition.targets.protein || '–' })}
            </p>
          )}
          {nutrition.meals
            .filter((m) => m.options.some((o) => o.text.trim()))
            .map((m) => {
              const entry = log.food?.[m.id] ?? {}
              const setEntry = (patch: Partial<typeof entry> | null) =>
                set((l) => {
                  const food = { ...l.food }
                  if (patch === null) delete food[m.id]
                  else food[m.id] = { ...food[m.id], ...patch }
                  return { ...l, food }
                })
              const other = entry.other !== undefined
              return (
                <div key={m.id} className="rounded-xl bg-muted/60 p-3">
                  <span className="text-sm font-semibold">{m.name}</span>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.options
                      .filter((o) => o.text.trim())
                      .map((o, i) => (
                        <button
                          key={o.id}
                          type="button"
                          aria-pressed={entry.option === o.id}
                          onClick={() => setEntry(entry.option === o.id ? null : { option: o.id, other: undefined, kcal: undefined, protein: undefined })}
                          className={cn('rounded-xl border px-3 py-2 text-left text-xs', entry.option === o.id ? 'border-transparent bg-brand-gradient text-primary-foreground' : 'border-border hover:bg-accent')}
                        >
                          <b>{String.fromCharCode(65 + i)}.</b> {o.text}
                        </button>
                      ))}
                    <button
                      type="button"
                      aria-pressed={other}
                      onClick={() => setEntry(other ? null : { option: undefined, other: '' })}
                      className={cn('rounded-xl border px-3 py-2 text-xs', other ? 'border-transparent bg-brand-gradient text-primary-foreground' : 'border-dashed border-border')}
                    >
                      {t('log.somethingElse')}
                    </button>
                  </div>
                  {other && (
                    <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-[1fr_5rem_5rem]">
                      <input className="col-span-2 h-9 w-full min-w-0 rounded-lg border border-border bg-transparent px-2 text-sm md:col-span-1" placeholder={t('log.whatElse')} value={entry.other ?? ''} onChange={(e) => setEntry({ other: e.target.value })} />
                      <input inputMode="numeric" className="h-9 w-full min-w-0 rounded-lg border border-border bg-transparent px-2 text-sm" placeholder="kcal" value={entry.kcal ?? ''} onChange={(e) => setEntry({ kcal: e.target.value })} />
                      <input inputMode="numeric" className="h-9 w-full min-w-0 rounded-lg border border-border bg-transparent px-2 text-sm" placeholder="g prot" value={entry.protein ?? ''} onChange={(e) => setEntry({ protein: e.target.value })} />
                    </div>
                  )}
                </div>
              )
            })}
        </Panel>
      )}

      <Panel className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Droplets className="size-5 text-[var(--cardio)]" aria-hidden />
          <span className="font-display text-lg font-extrabold tabular-nums">
            {t('log.waterTitle')} {water} L{nutrition?.targets.water ? ` / ${nutrition.targets.water} L` : ''}
          </span>
          <span className="ml-auto flex gap-1">
            <Button variant="outline" size="icon-sm" aria-label="−250 ml" onClick={() => addWater(-0.25)}>
              <Minus aria-hidden />
            </Button>
            <Button variant="outline" size="sm" onClick={() => addWater(0.25)}>
              <Plus aria-hidden />
              250 ml
            </Button>
            <Button variant="outline" size="sm" onClick={() => addWater(0.5)}>
              <Plus aria-hidden />
              500 ml
            </Button>
          </span>
        </div>
        <Field label={t('log.stepsTitle')} numeric value={log.steps ?? ''} onChange={(v) => set((l) => ({ ...l, steps: v }))} />
        <TextAreaField label={t('log.noteTitle')} value={log.note ?? ''} onChange={(v) => set((l) => ({ ...l, note: v }))} />
      </Panel>

      <Button size="lg" onClick={save} disabled={busy}>
        {busy && <LoaderCircle className="animate-spin" aria-hidden />}
        {t('log.save')}
      </Button>
    </div>
  )
}
