import { Check, ChevronLeft, ChevronRight, Copy, Droplets, LoaderCircle, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { MoveStage, plateText } from '@/components/alive/MoveStage'
import { Field, TextAreaField } from '@/components/shared/fields'
import { Panel } from '@/components/shared/page'
import { Segmented } from '@/components/shared/Segmented'
import { Button } from '@/components/ui/button'
import { useLang, useT } from '@/i18n'
import type { StringKey } from '@/i18n/strings'
import { addDaysIso, dayIntake, dayScore, isoDay, sessionFor } from '@/lib/checkin-summary'
import { CoachingApiError, coachingApi, coachingErrorMessage, type DailyLogData, type NutritionPlan, type TrainingPlan } from '@/lib/coaching-api'
import { daySteps, fillFromLast, mealsWithOptions, type StepId } from '@/lib/client-steps'
import { foodKinds } from '@/lib/foods'
import { num } from '@/lib/metrics'
import { cn } from '@/lib/utils'
import { Scene } from '@/scenes/Scene'
import { DaySticker } from './DaySticker'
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
  const [ready, setReady] = useState(false)
  const top = useRef<HTMLDivElement>(null)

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
        .catch(() => !cancelled && setHistory(readQueue()))
        .finally(() => !cancelled && setReady(true)),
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

  const steps = daySteps(log, date, training, nutrition)
  const amount = steps.reduce((a, x) => a + x.done, 0) / steps.length
  const full = amount >= 0.999
  const [picked, setPicked] = useState<{ date: string; id: StepId | null } | null>(null)
  // Opens on the first step that isn't finished; a finished day opens on its sticker.
  const [opened, setOpened] = useState<{ date: string; id: StepId | null } | null>(null)
  const loaded = history[date] !== undefined || edits[date] !== undefined || ready
  if (loaded && opened?.date !== date) setOpened({ date, id: steps.find((x) => x.done < 1)?.id ?? null })
  const step = picked?.date === date ? picked.id : opened?.date === date ? opened.id : 'morning'

  const [exercise, setExercise] = useState(0)
  const meals = mealsWithOptions(nutrition)
  const [plateMeal, setPlateMeal] = useState<string | null>(null)
  const onPlate = meals.find((m) => m.id === plateMeal) ?? meals.find((m) => log.food?.[m.id]) ?? meals[0]
  const eaten = onPlate && log.food?.[onPlate.id]
  const plateText = eaten?.other || (onPlate?.options.find((o) => o.id === eaten?.option)?.text ?? '')
  const plate = (id: string, change: () => void) => {
    navigator.vibrate?.(12)
    setPlateMeal(id)
    change()
  }

  /** The sets logged the last time this exercise was done. */
  const lastSets = (exerciseId: string) => {
    const earlier = Object.keys(history)
      .filter((d) => d < date)
      .sort()
      .reverse()
    for (const d of earlier) {
      const sets = history[d]?.training?.sets?.[exerciseId]?.filter((s) => s.r)
      if (sets?.length) return sets
    }
    return null
  }

  async function save(quiet = false) {
    setBusy(true)
    setHistory((h) => ({ ...h, [date]: log }))
    try {
      await coachingApi.saveLog(date, log)
      if (!quiet) toast.success(t('common.saved'))
    } catch (error) {
      if (error instanceof CoachingApiError && error.code === 'offline') {
        writeQueue({ ...readQueue(), [date]: log })
        toast.success(t('log.savedOffline'))
      } else toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  /** Saves what's typed and opens another step. */
  async function go(id: StepId | null, last = false) {
    const dirty = edits[date] !== undefined && edits[date] !== history[date]
    if (dirty || last) await save(!last)
    setPicked({ date, id })
    top.current?.scrollIntoView({ block: 'nearest' })
  }
  const at = steps.findIndex((x) => x.id === step)
  const label: Record<StepId, string> = { morning: t('log.morning'), training: t('log.training'), food: t('log.food'), water: t('day.waterStep') }

  const water = Number(log.water ?? 0) || 0
  const addWater = (l: number) => set((x) => ({ ...x, water: String(Math.max(0, Math.round((water + l) * 100) / 100)) }))

  const finished = steps.filter((x) => x.done >= 1).length
  const glass = useMemo(() => ({ amount }), [amount])
  const ex = session?.exercises[Math.min(exercise, session.exercises.length - 1)]

  return (
    <div className="grid scroll-mt-24 gap-4" ref={top}>
      <Segmented<string>
        label={t('log.day')}
        value={date}
        onChange={(d) => {
          setDate(d)
          setPicked(null)
          setExercise(0)
        }}
        options={[
          { value: today, label: t('nav.today') },
          { value: addDaysIso(today, -1), label: t('log.yesterday') },
        ]}
      />

      <Panel className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-4 rounded-3xl">
        <Scene name="hourglass" props={glass} label={t('day.done', { n: String(finished), total: String(steps.length) })} className="h-40" />
        <div className="min-w-0">
          <h2 className="font-display text-2xl leading-tight font-medium tracking-[-0.02em]">
            {full ? t('day.full') : t('day.done', { n: String(finished), total: String(steps.length) })}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{full ? t('day.fullBody') : t('day.pour')}</p>
          {score !== null && Object.keys(log).length > 0 && <p className="mt-2 text-sm font-semibold text-primary">{t('log.score', { score: String(score) })}</p>}
        </div>
      </Panel>

      <div role="group" aria-label={t('day.steps')} className="grid auto-cols-fr grid-flow-col gap-1.5">
        {steps.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={x.id === step}
            onClick={() => void go(x.id)}
            className={cn(
              'flex min-h-12 min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl px-1 text-center text-xs leading-tight font-medium transition-colors',
              x.id === step ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            <span className="flex items-center gap-1">
              {x.done >= 1 && <Check className="size-3 shrink-0" aria-hidden />}
              {label[x.id]}
            </span>
            <span aria-hidden className={cn('h-1 w-8 overflow-hidden rounded-full', x.id === step ? 'bg-background/25' : 'bg-foreground/10')}>
              <span className={cn('block h-full rounded-full', x.id === step ? 'bg-background' : 'bg-primary')} style={{ width: `${x.done * 100}%` }} />
            </span>
          </button>
        ))}
      </div>

      {step === null && <DaySticker date={date} session={log.training?.done === false ? null : session?.name || null} />}

      {step === 'morning' && (
        <Panel className="grid gap-4">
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
      )}

      {step === 'morning' && !session && <p className="px-1 text-sm text-muted-foreground">{training ? t('log.restToday') : t('log.noPlan')}</p>}

      {step === 'training' && session && (
        <Panel className="grid gap-4">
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
          {ex && log.training?.done !== false && (
            <ExerciseStep
              key={ex.id}
              exercise={ex}
              index={session.exercises.indexOf(ex)}
              total={session.exercises.length}
              sets={log.training?.sets?.[ex.id] ?? NO_SETS}
              last={lastSets(ex.id)}
              onMove={setExercise}
              onChange={(next) => set((l) => ({ ...l, training: { ...l.training, sets: { ...l.training?.sets, [ex.id]: next } } }))}
            />
          )}
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('log.minutes')} numeric unit="min" value={log.training?.minutes ?? ''} onChange={(v) => set((l) => ({ ...l, training: { ...l.training, minutes: v } }))} />
              <Rating label={t('log.howHard')} value={log.training?.intensity} onChange={(n) => set((l) => ({ ...l, training: { ...l.training, intensity: n } }))} />
            </div>
        </Panel>
      )}

      {step === 'food' && nutrition && (
        <Panel className="grid gap-3">
          <Plate text={plateText} />
          {!plateText && <p className="text-center text-sm text-muted-foreground">{t('day.emptyPlate')}</p>}
          {intake && (
            <p className="text-sm font-semibold tabular-nums">
              {t('log.totals', { kcal: String(intake.kcal), kcalTarget: nutrition.targets.kcal || '–', protein: String(intake.protein), proteinTarget: nutrition.targets.protein || '–' })}
            </p>
          )}
          {meals.map((m) => {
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
                          onClick={() => plate(m.id, () => setEntry(entry.option === o.id ? null : { option: o.id, other: undefined, kcal: undefined, protein: undefined }))}
                          className={cn('rounded-xl border px-3 py-2 text-left text-xs', entry.option === o.id ? 'border-transparent bg-brand-gradient text-primary-foreground' : 'border-border hover:bg-accent')}
                        >
                          <b>{String.fromCharCode(65 + i)}.</b> {o.text}
                        </button>
                      ))}
                    <button
                      type="button"
                      aria-pressed={other}
                      onClick={() => plate(m.id, () => setEntry(other ? null : { option: undefined, other: '' }))}
                      className={cn('rounded-xl border px-3 py-2 text-xs', other ? 'border-transparent bg-brand-gradient text-primary-foreground' : 'border-dashed border-border')}
                    >
                      {t('log.somethingElse')}
                    </button>
                  </div>
                  {other && (
                    <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-[1fr_5rem_5rem]">
                      <input className="col-span-2 h-11 w-full min-w-0 rounded-lg border border-border bg-transparent px-2 text-sm md:col-span-1" placeholder={t('log.whatElse')} value={entry.other ?? ''} onChange={(e) => setEntry({ other: e.target.value })} />
                      <input inputMode="numeric" className="h-11 w-full min-w-0 rounded-lg border border-border bg-transparent px-2 text-sm" placeholder="kcal" value={entry.kcal ?? ''} onChange={(e) => setEntry({ kcal: e.target.value })} />
                      <input inputMode="numeric" className="h-11 w-full min-w-0 rounded-lg border border-border bg-transparent px-2 text-sm" placeholder="g prot" value={entry.protein ?? ''} onChange={(e) => setEntry({ protein: e.target.value })} />
                    </div>
                  )}
                </div>
              )
            })}
        </Panel>
      )}

      {step === 'water' && (
        <Panel className="grid gap-4">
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
      )}

      {step !== null && (
        <Button size="lg" onClick={() => void go(steps[at + 1]?.id ?? null, at === steps.length - 1)} disabled={busy}>
          {busy && <LoaderCircle className="animate-spin" aria-hidden />}
          {at === steps.length - 1 ? t('day.finish') : t('day.saveNext')}
        </Button>
      )}
    </div>
  )
}

/** The chosen meal on a thali. */
function Plate({ text }: { text: string }) {
  const t = useT()
  const props = useMemo(() => ({ items: foodKinds(text) }), [text])
  return <Scene name="thali" props={props} label={text || t('day.emptyPlate')} className="h-60" />
}

const NO_SETS: { w: string; r: string }[] = []

/** One exercise at a time: the bar or the muscles, last time's numbers, and this time's sets. */
function ExerciseStep({
  exercise,
  index,
  total,
  sets,
  last,
  onMove,
  onChange,
}: {
  exercise: { id: string; name: string; sets: string; reps: string; rest: string }
  index: number
  total: number
  sets: { w: string; r: string }[]
  last: { w: string; r: string }[] | null
  onMove: (index: number) => void
  onChange: (sets: { w: string; r: string }[]) => void
}) {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const count = Math.min(10, Math.max(1, parseInt(exercise.sets, 10) || 3))
  const setSet = (i: number, patch: Partial<{ w: string; r: string }>) => {
    const next = [...sets]
    while (next.length <= i) next.push({ w: '', r: '' })
    next[i] = { ...next[i], ...patch }
    onChange(next)
  }
  const done = sets.filter((s) => s.r).length
  // The weight on the bar: this set's, else the last one typed, else last time's.
  const kg = num(sets[Math.min(done, count - 1)]?.w) ?? num(sets.findLast((s) => num(s.w) !== null)?.w) ?? num(last?.[0]?.w)
  const plates = plateText(exercise.name, kg, lang)
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="icon" aria-label={t('day.previous')} disabled={index === 0} onClick={() => onMove(index - 1)}>
          <ChevronLeft aria-hidden />
        </Button>
        <div className="min-w-0 text-center">
          <p className="text-xs text-muted-foreground">{t('day.exercise', { n: String(index + 1), total: String(total) })}</p>
          <h3 className="font-display text-xl leading-tight font-semibold">{exercise.name}</h3>
          <p className="text-sm text-muted-foreground">
            {exercise.sets} × {exercise.reps}
            {exercise.rest ? `, ${exercise.rest}` : ''}
          </p>
        </div>
        <Button variant="outline" size="icon" aria-label={t('day.next')} disabled={index === total - 1} onClick={() => onMove(index + 1)}>
          <ChevronRight aria-hidden />
        </Button>
      </div>

      <MoveStage name={exercise.name} kg={kg} done={done} />
      {plates && <p className="text-center text-sm">{plates}</p>}

      {last && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground tabular-nums">{t('log.last', { sets: last.map((s) => `${s.w || '–'}×${s.r}`).join(', ') })}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.vibrate?.(12)
              onChange(fillFromLast(sets, last, count))
            }}
          >
            <Copy aria-hidden />
            {t('day.same')}
          </Button>
        </div>
      )}

      <div className="grid gap-2">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2 text-sm">
            <span className="text-muted-foreground">{t('log.set', { n: String(i + 1) })}</span>
            {(['w', 'r'] as const).map((k) => (
              <input
                key={k}
                inputMode={k === 'w' ? 'decimal' : 'numeric'}
                aria-label={`${exercise.name} ${t('log.set', { n: String(i + 1) })} ${t(k === 'w' ? 'log.kg' : 'log.reps')}`}
                placeholder={t(k === 'w' ? 'log.kg' : 'log.reps')}
                className="h-11 w-full min-w-0 rounded-lg border border-border bg-transparent px-3 text-base tabular-nums"
                value={sets[i]?.[k] ?? ''}
                onChange={(e) => setSet(i, { [k]: e.target.value })}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
