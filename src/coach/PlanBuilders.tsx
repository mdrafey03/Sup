import { ArrowDown, ArrowUp, History, LoaderCircle, Plus, Save, Send, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Field, TextAreaField } from '@/components/shared/fields'
import { Panel } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { suggestTargets, type SuggestedTargets } from '@/lib/client-targets'
import {
  WEEKDAYS,
  coachingApi,
  coachingErrorMessage,
  type FileDetail,
  type IntakeData,
  type NutritionPlan,
  type PlanKind,
  type PlanTemplate,
  type PublishedPlan,
  type TrainingPlan,
} from '@/lib/coaching-api'
import { EXERCISES } from '@/lib/exercises'
import { cn } from '@/lib/utils'

/**
 * The coach's plan builders. Edits stay in a draft the client never sees; Publish turns
 * the draft into a new numbered version with a "what changed" note for the client.
 */

const id = () => crypto.randomUUID().slice(0, 8)
const DAY_NAME: Record<(typeof WEEKDAYS)[number], string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }
const when = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function emptyTraining(): TrainingPlan {
  const days = Object.fromEntries(WEEKDAYS.map((d) => [d, { name: '', rest: d === 'sun', warmup: '', exercises: [], cardio: '' }])) as unknown as TrainingPlan['days']
  return { startDate: '', weeks: '8', progression: '', note: '', days }
}

export function emptyNutrition(s: SuggestedTargets | null): NutritionPlan {
  const meal = (name: string) => ({ id: id(), name, options: [{ id: id(), text: '', kcal: '', protein: '' }] })
  return {
    targets: {
      kcal: s ? String(s.kcal) : '',
      protein: s ? String(s.protein) : '',
      carbs: s ? String(s.carbs) : '',
      fat: s ? String(s.fat) : '',
      fiber: s ? String(s.fiber) : '',
      water: s ? String(s.water) : '',
      steps: s ? String(s.steps) : '',
    },
    basis: s?.basis ?? '',
    meals: ['Breakfast', 'Lunch', 'Snack', 'Pre-workout', 'Post-workout', 'Dinner'].map(meal),
    supplements: [],
    guidelines: '',
    note: '',
  }
}

/* ---------- Shared toolbar ---------- */

function Toolbar<T>({ fileId, kind, data, setData, dirty, setDirty }: { fileId: string; kind: PlanKind; data: T; setData: (d: T) => void; dirty: boolean; setDirty: (d: boolean) => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [note, setNote] = useState('')
  const [templates, setTemplates] = useState<PlanTemplate[]>([])
  const [versions, setVersions] = useState<PublishedPlan[] | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all([coachingApi.templates(kind), coachingApi.versions(fileId, kind)])
      .then(([t, v]) => {
        if (cancelled) return
        setTemplates(t)
        setVersions(v)
      })
      .catch((e: unknown) => !cancelled && toast.error(coachingErrorMessage(e)))
    return () => {
      cancelled = true
    }
  }, [fileId, kind, refresh])

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label)
    try {
      await fn()
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  const save = () =>
    run('save', async () => {
      await coachingApi.saveDraft(fileId, kind, data)
      setDirty(false)
      toast.success('Draft saved. The client doesn’t see it until you publish.')
    })

  const publish = () =>
    run('publish', async () => {
      await coachingApi.saveDraft(fileId, kind, data)
      const { version } = await coachingApi.publish(fileId, kind, note)
      setDirty(false)
      setPublishing(false)
      setNote('')
      setRefresh((n) => n + 1)
      toast.success(`Published as version ${version}. The client sees it now.`)
    })

  const saveTemplate = () =>
    run('template', async () => {
      const name = window.prompt('Name this template, e.g. "Fat loss, veg, 4 days gym"')?.trim()
      if (!name) return
      await coachingApi.addTemplate(kind, name, data)
      setRefresh((n) => n + 1)
      toast.success('Saved as a template.')
    })

  const live = versions?.[0]
  return (
    <Panel className="sticky top-20 z-10 flex flex-col gap-3 lg:top-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={save} disabled={busy !== null} variant={dirty ? 'default' : 'outline'}>
          {busy === 'save' ? <LoaderCircle className="animate-spin" aria-hidden /> : <Save aria-hidden />}
          Save draft
        </Button>
        <Button onClick={() => setPublishing((p) => !p)} disabled={busy !== null}>
          <Send aria-hidden />
          Publish to client
        </Button>
        <Button variant="ghost" onClick={saveTemplate} disabled={busy !== null}>
          Save as template
        </Button>
        {templates.length > 0 && (
          <select
            aria-label="Start from a template"
            className="h-10 rounded-xl border border-border bg-transparent px-3 text-sm"
            value=""
            onChange={(e) => {
              const t = templates.find((x) => x.id === e.target.value)
              if (t && window.confirm(`Replace the plan on screen with "${t.name}"? (Nothing is published until you press Publish.)`)) {
                setData(structuredClone(t.data) as T)
                setDirty(true)
              }
            }}
          >
            <option value="">Start from template…</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {dirty ? 'Unsaved changes' : live ? `Client sees version ${live.version} (${when.format(new Date(live.publishedAt))})` : 'Not published yet'}
        </span>
      </div>
      {publishing && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <Field className="flex-1" label="What changed? (the client sees this)" value={note} onChange={setNote} placeholder="More carbs on training days" />
          <Button onClick={publish} disabled={busy !== null || !note.trim()}>
            {busy === 'publish' && <LoaderCircle className="animate-spin" aria-hidden />}
            Publish now
          </Button>
        </div>
      )}
      {versions && versions.length > 0 && (
        <div>
          <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground" onClick={() => setShowHistory((s) => !s)}>
            <History className="size-3.5" aria-hidden />
            {versions.length} published version{versions.length === 1 ? '' : 's'}
          </button>
          {showHistory && (
            <ol className="mt-2 grid gap-1 text-xs">
              {versions.map((v) => (
                <li key={v.version}>
                  <b>v{v.version}</b> · {when.format(new Date(v.publishedAt))} · {v.note || '—'}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </Panel>
  )
}

/** Loads the draft (or the latest published version) once. */
function useDraft<T>(fileId: string, kind: PlanKind, fallback: () => T, ready = true) {
  const [data, setData] = useState<T | null>(null)
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    coachingApi
      .draft(fileId, kind)
      .then((d) => !cancelled && setData((d.data as T | null) ?? fallback()))
      .catch((e: unknown) => {
        if (cancelled) return
        toast.error(coachingErrorMessage(e))
        setData(fallback())
      })
    return () => {
      cancelled = true
    }
    // fallback is read once, when the draft loads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId, kind, ready])
  return [data, setData] as const
}

function MoveButtons({ onUp, onDown, onRemove }: { onUp?: () => void; onDown?: () => void; onRemove: () => void }) {
  return (
    <span className="flex gap-0.5">
      <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={!onUp} onClick={onUp}>
        <ArrowUp aria-hidden />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Move down" disabled={!onDown} onClick={onDown}>
        <ArrowDown aria-hidden />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Remove" onClick={onRemove}>
        <Trash2 aria-hidden />
      </Button>
    </span>
  )
}

const move = <T,>(list: T[], i: number, by: number) => {
  const next = [...list]
  const [x] = next.splice(i, 1)
  next.splice(i + by, 0, x)
  return next
}

/* ---------- Training ---------- */

export function TrainingBuilder({ file }: { file: FileDetail }) {
  const [plan, setPlan] = useDraft<TrainingPlan>(file.id, 'training', emptyTraining)
  const [dirty, setDirty] = useState(false)
  if (!plan) return <Panel>Loading…</Panel>

  // Each edit applies to the latest plan, so quick edits never overwrite each other.
  const update = (fn: (p: TrainingPlan) => TrainingPlan) => {
    setPlan((p) => (p ? fn(p) : p))
    setDirty(true)
  }
  type DayPlan = TrainingPlan['days']['mon']
  const setDay = (d: (typeof WEEKDAYS)[number], patch: Partial<DayPlan> | ((day: DayPlan) => Partial<DayPlan>)) =>
    update((p) => ({ ...p, days: { ...p.days, [d]: { ...p.days[d], ...(typeof patch === 'function' ? patch(p.days[d]) : patch) } } }))

  return (
    <div className="grid gap-4">
      <Toolbar fileId={file.id} kind="training" data={plan} setData={(d) => setPlan(d)} dirty={dirty} setDirty={setDirty} />
      <datalist id="exercise-names">
        {EXERCISES.map((e) => (
          <option key={e} value={e} />
        ))}
      </datalist>
      <Panel className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Start date" type="date" value={plan.startDate} onChange={(v) => update((p) => ({ ...p, startDate: v }))} />
        <Field label="Length" numeric unit="weeks" value={plan.weeks} onChange={(v) => update((p) => ({ ...p, weeks: v }))} />
        <Field className="sm:col-span-2" label="Progression" value={plan.progression} onChange={(v) => update((p) => ({ ...p, progression: v }))} placeholder="Add 2.5 kg when you hit the top of the rep range" />
        <TextAreaField className="sm:col-span-2 lg:col-span-4" label="Note to the client" value={plan.note} onChange={(v) => update((p) => ({ ...p, note: v }))} placeholder="Form first. Tell me if anything hurts." />
      </Panel>

      {WEEKDAYS.map((d) => {
        const day = plan.days[d]
        return (
          <Panel key={d} className={cn(day.rest && 'opacity-80')}>
            <div className="flex flex-wrap items-end gap-3">
              <span className="w-24 font-display text-base font-extrabold">{DAY_NAME[d]}</span>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4" checked={day.rest} onChange={(e) => setDay(d, { rest: e.target.checked })} />
                Rest day
              </label>
              <Field className="min-w-48 flex-1" label="Session name" value={day.name} onChange={(v) => setDay(d, { name: v })} placeholder={day.rest ? 'Rest / walk' : 'Push'} />
            </div>
            {!day.rest && (
              <div className="mt-3 grid gap-3">
                <Field label="Warm-up" value={day.warmup} onChange={(v) => setDay(d, { warmup: v })} placeholder="5 min bike, band pull-aparts" />
                {day.exercises.map((ex, i) => {
                  const setEx = (patch: Partial<typeof ex>) => setDay(d, (cur) => ({ exercises: cur.exercises.map((x) => (x.id === ex.id ? { ...x, ...patch } : x)) }))
                  return (
                    <div key={ex.id} className="grid gap-2 rounded-xl bg-muted/50 p-3 sm:grid-cols-6">
                      <div className="flex items-end gap-2 sm:col-span-6">
                        <span className="pb-3 text-xs font-bold text-muted-foreground">{i + 1}</span>
                        <label className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <span className="text-xs font-medium text-muted-foreground">Exercise</span>
                          <input
                            list="exercise-names"
                            className="h-11 rounded-xl border border-border bg-transparent px-3 text-sm"
                            value={ex.name}
                            onChange={(e) => setEx({ name: e.target.value })}
                            placeholder="Start typing…"
                          />
                        </label>
                        <MoveButtons
                          onUp={i > 0 ? () => setDay(d, (cur) => ({ exercises: move(cur.exercises, i, -1) })) : undefined}
                          onDown={i < day.exercises.length - 1 ? () => setDay(d, (cur) => ({ exercises: move(cur.exercises, i, 1) })) : undefined}
                          onRemove={() => setDay(d, (cur) => ({ exercises: cur.exercises.filter((x) => x.id !== ex.id) }))}
                        />
                      </div>
                      <Field label="Sets" value={ex.sets} onChange={(v) => setEx({ sets: v })} placeholder="3" />
                      <Field label="Reps" value={ex.reps} onChange={(v) => setEx({ reps: v })} placeholder="8–10" />
                      <Field label="Rest" value={ex.rest} onChange={(v) => setEx({ rest: v })} placeholder="90 s" />
                      <Field label="Effort" value={ex.effort} onChange={(v) => setEx({ effort: v })} placeholder="2 reps in reserve" />
                      <Field className="sm:col-span-2" label="Video link" value={ex.video} onChange={(v) => setEx({ video: v })} placeholder="Instagram / YouTube link" />
                      <Field className="sm:col-span-6" label="Note" value={ex.note} onChange={(v) => setEx({ note: v })} placeholder="Pause 1 s at the bottom" />
                    </div>
                  )
                })}
                <Button
                  variant="outline"
                  className="w-fit"
                  onClick={() => setDay(d, (cur) => ({ exercises: [...cur.exercises, { id: id(), name: '', sets: '3', reps: '8–12', rest: '90 s', effort: '', note: '', video: '' }] }))}
                >
                  <Plus aria-hidden />
                  Add exercise
                </Button>
                <Field label="Cardio / finisher" value={day.cardio} onChange={(v) => setDay(d, { cardio: v })} placeholder="15 min incline walk" />
              </div>
            )}
          </Panel>
        )
      })}
    </div>
  )
}

/* ---------- Nutrition ---------- */

function Pin({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">{children}</span>
}

export function NutritionBuilder({ file }: { file: FileDetail }) {
  const [intake, setIntake] = useState<IntakeData | null | undefined>(file.consentGiven ? undefined : null)
  useEffect(() => {
    if (!file.consentGiven) return
    let cancelled = false
    coachingApi
      .fileIntake(file.id)
      .then((r) => !cancelled && setIntake(r.data))
      .catch(() => !cancelled && setIntake(null))
    return () => {
      cancelled = true
    }
  }, [file.id, file.consentGiven])

  const suggested = suggestTargets(intake ?? null)
  const [plan, setPlan] = useDraft<NutritionPlan>(file.id, 'nutrition', () => emptyNutrition(suggested), intake !== undefined)
  const [dirty, setDirty] = useState(false)
  if (!plan) return <Panel>Loading…</Panel>

  const update = (fn: (p: NutritionPlan) => NutritionPlan) => {
    setPlan((p) => (p ? fn(p) : p))
    setDirty(true)
  }
  const food = intake?.food ?? {}
  const dietLabel: Record<string, string> = { veg: 'Vegetarian', egg: 'Eggetarian', nonveg: 'Non-veg', vegan: 'Vegan', jain: 'Jain' }
  const TARGETS: [keyof NutritionPlan['targets'], string, string][] = [
    ['kcal', 'Calories', 'kcal'],
    ['protein', 'Protein', 'g'],
    ['carbs', 'Carbs', 'g'],
    ['fat', 'Fat', 'g'],
    ['fiber', 'Fiber', 'g'],
    ['water', 'Water', 'L'],
    ['steps', 'Steps', ''],
  ]

  return (
    <div className="grid gap-4">
      <Toolbar fileId={file.id} kind="nutrition" data={plan} setData={(d) => setPlan(d)} dirty={dirty} setDirty={setDirty} />

      <div className="flex flex-wrap gap-2">
        {food.diet ? <Pin>{dietLabel[String(food.diet)] ?? String(food.diet)}</Pin> : <Pin>Diet type not given</Pin>}
        {food.allergies ? <Pin>Allergies: {String(food.allergies)}</Pin> : null}
        {food.dislikes ? <Pin>Dislikes: {String(food.dislikes)}</Pin> : null}
        {food.budget ? <Pin>Budget ₹{String(food.budget)}/month</Pin> : null}
        {intake === null && <span className="text-xs text-muted-foreground">Intake not available yet (needs the client’s consent and answers).</span>}
      </div>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-extrabold">Daily targets</h3>
          {suggested && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                update((p) => ({
                  ...p,
                  basis: suggested.basis,
                  targets: Object.fromEntries(TARGETS.map(([k]) => [k, String(suggested[k])])) as unknown as NutritionPlan['targets'],
                }))
              }
            >
              Use suggested ({suggested.kcal} kcal)
            </Button>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {TARGETS.map(([k, label, unit]) => (
            <Field
              key={k}
              label={label}
              numeric
              unit={unit}
              value={plan.targets[k]}
              hint={suggested ? `Suggested ${suggested[k]}` : undefined}
              onChange={(v) => update((p) => ({ ...p, targets: { ...p.targets, [k]: v } }))}
            />
          ))}
        </div>
        <Field className="mt-3" label="How these were worked out (the client sees this)" value={plan.basis} onChange={(v) => update((p) => ({ ...p, basis: v }))} />
      </Panel>

      {plan.meals.map((meal, i) => {
        const setMeal = (patch: Partial<typeof meal> | ((m: typeof meal) => Partial<typeof meal>)) =>
          update((p) => ({ ...p, meals: p.meals.map((m) => (m.id === meal.id ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) } : m)) }))
        return (
          <Panel key={meal.id}>
            <div className="flex items-end gap-2">
              <Field className="flex-1" label="Meal" value={meal.name} onChange={(v) => setMeal({ name: v })} />
              <MoveButtons
                onUp={i > 0 ? () => update((p) => ({ ...p, meals: move(p.meals, i, -1) })) : undefined}
                onDown={i < plan.meals.length - 1 ? () => update((p) => ({ ...p, meals: move(p.meals, i, 1) })) : undefined}
                onRemove={() => update((p) => ({ ...p, meals: p.meals.filter((_, j) => j !== i) }))}
              />
            </div>
            <div className="mt-3 grid gap-2">
              {meal.options.map((o, k) => {
                const setOpt = (patch: Partial<typeof o>) => setMeal((m) => ({ options: m.options.map((x) => (x.id === o.id ? { ...x, ...patch } : x)) }))
                return (
                  <div key={o.id} className="grid gap-2 rounded-xl bg-muted/50 p-3 sm:grid-cols-[1fr_6rem_6rem_auto] sm:items-end">
                    <Field label={`Option ${String.fromCharCode(65 + k)}`} value={o.text} onChange={(v) => setOpt({ text: v })} placeholder="2 rotis + paneer bhurji (100 g) + salad" />
                    <Field label="kcal" numeric value={o.kcal} onChange={(v) => setOpt({ kcal: v })} />
                    <Field label="Protein" numeric unit="g" value={o.protein} onChange={(v) => setOpt({ protein: v })} />
                    <Button variant="ghost" size="icon-sm" aria-label="Remove option" onClick={() => setMeal((m) => ({ options: m.options.filter((x) => x.id !== o.id) }))}>
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                )
              })}
              {meal.options.length < 3 && (
                <Button variant="outline" size="sm" className="w-fit" onClick={() => setMeal((m) => ({ options: [...m.options, { id: id(), text: '', kcal: '', protein: '' }] }))}>
                  <Plus aria-hidden />
                  Add option
                </Button>
              )}
            </div>
          </Panel>
        )
      })}
      <Button variant="outline" className="w-fit" onClick={() => update((p) => ({ ...p, meals: [...p.meals, { id: id(), name: 'Meal', options: [{ id: id(), text: '', kcal: '', protein: '' }] }] }))}>
        <Plus aria-hidden />
        Add meal
      </Button>

      <Panel>
        <h3 className="font-display text-base font-extrabold">Supplements</h3>
        <div className="mt-2 grid gap-2">
          {plan.supplements.map((s, i) => {
            const setS = (patch: Partial<typeof s>) => update((p) => ({ ...p, supplements: p.supplements.map((x, j) => (j === i ? { ...x, ...patch } : x)) }))
            return (
              <div key={s.id} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                <Field label="Name" value={s.name} onChange={(v) => setS({ name: v })} placeholder="Whey protein" />
                <Field label="Amount" value={s.amount} onChange={(v) => setS({ amount: v })} placeholder="1 scoop" />
                <Field label="When" value={s.when} onChange={(v) => setS({ when: v })} placeholder="After training" />
                <Button variant="ghost" size="icon-sm" aria-label="Remove supplement" onClick={() => update((p) => ({ ...p, supplements: p.supplements.filter((_, j) => j !== i) }))}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
            )
          })}
          <Button variant="outline" size="sm" className="w-fit" onClick={() => update((p) => ({ ...p, supplements: [...p.supplements, { id: id(), name: '', amount: '', when: '' }] }))}>
            <Plus aria-hidden />
            Add supplement
          </Button>
        </div>
      </Panel>

      <Panel className="grid gap-3">
        <TextAreaField label="Guidelines (eating out, festivals, travel)" value={plan.guidelines} onChange={(v) => update((p) => ({ ...p, guidelines: v }))} />
        <TextAreaField label="Note to the client" value={plan.note} onChange={(v) => update((p) => ({ ...p, note: v }))} />
      </Panel>
    </div>
  )
}
