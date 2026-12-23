import { Check, Dumbbell, Eye, EyeOff, Footprints, History, Link2, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { canStage, SetStage } from '@/components/alive/SetStage'
import { DailyBarChart } from '@/components/charts/charts'
import { DayTabs, useDaySelection } from '@/components/shared/DayTabs'
import { CellInput, Field } from '@/components/shared/fields'
import { EmptyState, PageHeader, Panel, SectionHeading, StatTile } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { RestTimer, useRest } from '@/components/workout/RestTimer'
import { DAY_LONG, DAY_SHORT, dateOfDay, formatDayMonth } from '@/lib/dates'
import { blankCardio } from '@/lib/factory'
import {
  dayBurn,
  dayCardioMinutes,
  dayExercises,
  daySteps,
  formatNumber,
  hasActivity,
  num,
  trainingDays,
  weekBurn,
  weekSteps,
} from '@/lib/metrics'
import {
  addExercise,
  addRound,
  addSet,
  addSuperset,
  addToSuperset,
  removeExercise,
  removeRound,
  removeSet,
  isFilled,
  previousPerformance,
  removeSuperset,
  sessionBlocks,
  setLabel,
  toggleSetDone,
  setKind,
} from '@/lib/session'
import type { CardioEntry, DayIndex, Exercise, ExerciseKind, SetEntry, WeekKey } from '@/lib/types'
import { DAY_INDEXES, SUPERSET_MAX } from '@/lib/types'
import { cn } from '@/lib/utils'
import { fitnessDraft, mutate, mutateWithUndo, useMember, useSelectedWeek, useWeekData } from '@/store/hub'

type Session = { week: WeekKey; day: DayIndex }

/** Runs a change against this day's strength list. */
const editSession = ({ week, day }: Session, recipe: (list: Exercise[]) => void) =>
  mutate((m) => recipe(fitnessDraft(m, week, day).strength))

const editSessionWithUndo = ({ week, day }: Session, message: string, recipe: (list: Exercise[]) => void) =>
  mutateWithUndo(message, (m) => recipe(fitnessDraft(m, week, day).strength))

const exerciseName = (exercise: Exercise, fallback: string) => exercise.name.trim() || fallback

/** Strength or cardio, per exercise. */
function KindSwitch({ kind, name, onChange }: { kind: ExerciseKind; name: string; onChange: (kind: ExerciseKind) => void }) {
  const options = [
    { value: 'strength', label: 'Strength', Icon: Dumbbell },
    { value: 'cardio', label: 'Cardio', Icon: Footprints },
  ] as const
  return (
    <div role="group" aria-label={`Type of ${name}`} className="flex shrink-0 rounded-lg bg-muted p-0.5">
      {options.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={kind === value}
          title={label}
          onClick={() => onChange(value)}
          className={cn(
            'flex min-h-9 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-semibold transition-colors md:min-h-8',
            kind === value
              ? 'bg-brand-gradient text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Icon className="size-3.5" aria-hidden />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  )
}

/** The two boxes of one set: kg and reps, or km and minutes for cardio. */
function SetInputs({
  set,
  kind,
  label,
  onChange,
  previous,
}: {
  set: SetEntry
  kind: ExerciseKind
  label: string
  onChange: (key: keyof SetEntry, value: string) => void
  /** Last session's numbers, shown faintly in empty boxes. */
  previous?: SetEntry
}) {
  const fields =
    kind === 'cardio'
      ? ([
          ['d', 'km', 'distance in km'],
          ['t', 'min', 'time in minutes'],
        ] as const)
      : ([
          ['w', 'kg', 'weight in kg'],
          ['r', 'reps', 'reps'],
        ] as const)
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {fields.map(([key, unit, spoken]) => (
        // The unit stays visible inside the box once a number is typed.
        <div key={key} className="relative min-w-0">
          <CellInput
            numeric
            label={`${label} ${spoken}`}
            value={set[key] ?? ''}
            placeholder={(previous?.[key] as string | undefined) || undefined}
            onChange={(v) => onChange(key, v)}
            className="pr-7 pl-1.5 text-center placeholder:text-muted-foreground/45"
          />
          <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[10px] font-semibold text-muted-foreground">
            {unit}
          </span>
        </div>
      ))}
    </div>
  )
}

function ExerciseHeader({
  exercise,
  tag,
  fallback,
  session,
  removeLabel,
}: {
  exercise: Exercise
  tag: string
  fallback: string
  session: Session
  removeLabel?: string
}) {
  const name = exerciseName(exercise, fallback)
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-brand-gradient px-1.5 font-display text-xs font-black text-primary-foreground tabular-nums">
        {tag}
      </span>
      <CellInput
        label={`${fallback} name`}
        placeholder={exercise.kind === 'cardio' ? 'Running / Rowing / Cycling' : 'Exercise name'}
        value={exercise.name}
        onChange={(v) =>
          editSession(session, (list) => {
            const target = list.find((x) => x.id === exercise.id)
            if (target) target.name = v
          })
        }
        className="min-w-0 flex-1 font-semibold"
      />
      <KindSwitch
        kind={exercise.kind ?? 'strength'}
        name={name}
        onChange={(kind) => editSession(session, (list) => setKind(list, exercise.id, kind))}
      />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={removeLabel ?? `Remove ${name}`}
        onClick={() => editSessionWithUndo(session, `${name} removed`, (list) => removeExercise(list, exercise.id))}
      >
        <X aria-hidden />
      </Button>
    </div>
  )
}

const shortDate = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

/** "Last time" line under an exercise: the previous session's sets at a glance. */
function LastTime({ previous }: { previous: ReturnType<typeof previousPerformance> }) {
  if (!previous) return null
  return (
    <p className="mt-1.5 flex items-center gap-1.5 truncate pl-9 text-[11px] text-muted-foreground">
      <History className="size-3 shrink-0" aria-hidden />
      <span className="font-semibold">{shortDate.format(previous.date)}:</span>
      <span className="truncate tabular-nums">{previous.sets.map((set) => setLabel(set, previous.kind)).join(' · ')}</span>
    </p>
  )
}

function useSessionContext(session: Session) {
  const member = useMember()
  const startRest = useRest((s) => s.start)
  const previousOf = (exercise: Exercise) => previousPerformance(member, session.week, session.day, exercise.name)
  return { previousOf, startRest }
}

/** A normal exercise: as many sets as needed, each ticked off as it's done. */
function ExerciseCard({
  exercise,
  number,
  session,
  staged,
  onStage,
}: {
  exercise: Exercise
  number: number
  session: Session
  /** The 3D view is open on this card (one card at a time). */
  staged: boolean
  onStage: (open: boolean) => void
}) {
  const fallback = `Exercise ${number}`
  const name = exerciseName(exercise, fallback)
  const kind = exercise.kind ?? 'strength'
  const { previousOf, startRest } = useSessionContext(session)
  const previous = previousOf(exercise)
  const setValue = (index: number, key: keyof SetEntry, value: string) =>
    editSession(session, (list) => {
      const target = list.find((x) => x.id === exercise.id)
      if (target?.sets[index]) target.sets[index][key] = value as never
    })
  const tick = (index: number) => {
    let nowDone = false
    editSession(session, (list) => {
      nowDone = toggleSetDone(list, exercise.id, index, previous?.sets[index])
    })
    if (nowDone && kind === 'strength') startRest()
    if (nowDone) navigator.vibrate?.(15)
  }
  const doneCount = exercise.sets.filter((x) => x.done).length
  const stageable = kind === 'strength' && canStage(exercise.name)
  // The weight for the set you're on: typed, else last time's, else the last one done.
  const current = exercise.sets.findIndex((x) => !x.done)
  const kg =
    num(exercise.sets[current]?.w) ??
    num(previous?.sets[current]?.w) ??
    num(exercise.sets.findLast((x) => num(x.w) !== null)?.w) ??
    null

  return (
    <Panel>
      <ExerciseHeader exercise={exercise} tag={String(number)} fallback={fallback} session={session} />
      <LastTime previous={previous} />
      {stageable && staged && (
        <div className="mt-3">
          <SetStage name={exercise.name} kg={kg} done={doneCount} />
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {exercise.sets.map((set, s) => (
          <fieldset
            key={s}
            className={cn(
              'relative min-w-0 rounded-xl border p-2 transition-colors',
              set.done ? 'border-success/50 bg-success/10' : 'border-border bg-field/40',
            )}
          >
            <legend className="flex items-center gap-1 px-1 text-xs font-medium text-muted-foreground">Set {s + 1}</legend>
            {exercise.sets.length > 1 && (
              <button
                type="button"
                aria-label={`Remove set ${s + 1} of ${name}`}
                onClick={() => editSession(session, (list) => removeSet(list, exercise.id, s))}
                className="absolute -top-2.5 right-1.5 flex size-6 cursor-pointer items-center justify-center rounded-full bg-card-solid text-muted-foreground ring-1 ring-border hover:text-destructive"
              >
                <X className="size-3" aria-hidden />
              </button>
            )}
            <SetInputs
              set={set}
              kind={kind}
              label={`${name} set ${s + 1}`}
              previous={previous?.sets[s]}
              onChange={(key, v) => setValue(s, key, v)}
            />
            <button
              type="button"
              aria-pressed={Boolean(set.done)}
              aria-label={`${set.done ? 'Undo' : 'Done:'} set ${s + 1} of ${name}`}
              onClick={() => tick(s)}
              disabled={!set.done && !isFilled(set) && !previous?.sets[s]}
              className={cn(
                'mt-1.5 flex h-8 w-full cursor-pointer items-center justify-center gap-1 rounded-lg text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                set.done ? 'bg-success text-white' : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              <Check className="size-3.5" aria-hidden />
              {set.done ? 'Done' : !isFilled(set) && previous?.sets[s] ? 'Repeat' : 'Done'}
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          onClick={() => editSession(session, (list) => addSet(list, exercise.id))}
          className="flex min-h-[7rem] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-primary/40 text-xs font-semibold text-primary transition-colors hover:bg-accent"
        >
          <Plus className="size-4" aria-hidden />
          Add set
        </button>
      </div>
      {(doneCount > 0 || stageable) && (
        <div className="mt-2 flex min-h-9 items-center justify-between gap-2">
          <p className="text-xs font-semibold text-success">{doneCount > 0 && `${doneCount} of ${exercise.sets.length} sets done`}</p>
          {stageable && (
            <Button variant="ghost" size="sm" aria-expanded={staged} onClick={() => onStage(!staged)}>
              {staged ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              {staged ? 'Hide' : 'Show it'}
            </Button>
          )}
        </div>
      )}
    </Panel>
  )
}

/** Two to four exercises done back to back. Each round holds one set of every exercise. */
function SupersetCard({
  exercises,
  group,
  number,
  session,
}: {
  exercises: Exercise[]
  group: string
  number: number
  session: Session
}) {
  const rounds = Math.max(...exercises.map((x) => x.sets.length))
  const letter = (i: number) => String.fromCharCode(97 + i)
  const fallback = (i: number) => `Exercise ${number}${letter(i)}`
  const { previousOf, startRest } = useSessionContext(session)
  const previous = exercises.map(previousOf)
  const setValue = (id: string, index: number, key: keyof SetEntry, value: string) =>
    editSession(session, (list) => {
      const target = list.find((x) => x.id === id)
      if (!target) return
      while (target.sets.length <= index) target.sets.push({ w: '', r: '' })
      target.sets[index][key] = value as never
    })
  const label = exercises.map((x, i) => exerciseName(x, fallback(i))).join(' + ')
  const roundDone = (r: number) => exercises.every((x) => x.sets[r]?.done)
  const roundReady = (r: number) => exercises.every((x, i) => (x.sets[r] && isFilled(x.sets[r])) || previous[i]?.sets[r])
  const doneRounds = Array.from({ length: rounds }, (_, r) => roundDone(r)).filter(Boolean).length

  /** Rest starts after the whole round, not between the linked exercises. */
  const tickRound = (r: number) => {
    const undo = roundDone(r)
    editSession(session, (list) => {
      exercises.forEach((exercise, i) => {
        const set = list.find((x) => x.id === exercise.id)?.sets[r]
        if (set && Boolean(set.done) === undo) toggleSetDone(list, exercise.id, r, previous[i]?.sets[r])
      })
    })
    if (!undo) {
      navigator.vibrate?.(15)
      startRest()
    }
  }

  return (
    <Panel className="relative overflow-hidden border-primary/30 pl-5 md:pl-6">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-brand-gradient" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-bold tracking-wide text-primary uppercase">
          <Link2 className="size-3.5" aria-hidden />
          Superset · {doneRounds}/{rounds} rounds
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => editSessionWithUndo(session, 'Superset removed', (list) => removeSuperset(list, group))}
        >
          <X aria-hidden />
          Remove superset
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        {exercises.map((exercise, i) => (
          <div key={exercise.id}>
            <ExerciseHeader
              exercise={exercise}
              tag={`${number}${letter(i)}`}
              fallback={fallback(i)}
              session={session}
              removeLabel={`Remove ${exerciseName(exercise, fallback(i))} from the superset`}
            />
            <LastTime previous={previous[i]} />
          </div>
        ))}
      </div>
      {exercises.length < SUPERSET_MAX && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 text-primary"
          onClick={() => editSession(session, (list) => addToSuperset(list, group))}
        >
          <Plus aria-hidden />
          Link another exercise
        </Button>
      )}

      <ol className="mt-3 flex flex-col gap-2">
        {Array.from({ length: rounds }, (_, r) => {
          const done = roundDone(r)
          return (
            <li
              key={r}
              className={cn('rounded-xl border p-2 transition-colors', done ? 'border-success/50 bg-success/10' : 'border-border bg-field/40')}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="px-1 text-xs font-bold text-muted-foreground">
                  Round {r + 1}/{rounds}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={done}
                    onClick={() => tickRound(r)}
                    disabled={!done && !roundReady(r)}
                    className={cn(
                      'flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                      done ? 'bg-success text-white' : 'bg-muted text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Check className="size-3.5" aria-hidden />
                    {done ? 'Round done' : 'Done'}
                  </button>
                  {rounds > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove round ${r + 1} of ${label}`}
                      onClick={() => editSession(session, (list) => removeRound(list, group, r))}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:text-destructive"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
              </div>
              <div className={cn('grid gap-2', exercises.length > 2 ? 'sm:grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-2')}>
                {exercises.map((exercise, i) => {
                  const name = exerciseName(exercise, fallback(i))
                  return (
                    <div key={exercise.id} className="min-w-0">
                      <div className="mb-1 truncate px-1 text-[11px] font-semibold">
                        <span className="text-primary">{`${number}${letter(i)}`}</span> {name}
                      </div>
                      <SetInputs
                        set={exercise.sets[r] ?? { w: '', r: '' }}
                        kind={exercise.kind ?? 'strength'}
                        label={`${name} round ${r + 1}`}
                        previous={previous[i]?.sets[r]}
                        onChange={(key, v) => setValue(exercise.id, r, key, v)}
                      />
                    </div>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ol>
      <Button variant="outline" size="sm" className="mt-3" onClick={() => editSession(session, (list) => addRound(list, group))}>
        <Plus aria-hidden />
        Add round
      </Button>
    </Panel>
  )
}

const CARDIO_FIELDS = [
  { key: 'duration', label: 'Duration (min)' },
  { key: 'distance', label: 'Distance (km)' },
  { key: 'calories', label: 'Calories' },
  { key: 'hr', label: 'Avg HR' },
] as const

const CARDIO_GRID =
  'grid grid-cols-4 gap-2 md:grid-cols-[minmax(0,1fr)_repeat(4,6rem)_2.25rem] md:items-center'

function CardioRow({ row, index, week, day }: { row: CardioEntry; index: number; week: WeekKey; day: DayIndex }) {
  const name = row.activity.trim() || `Cardio ${index + 1}`
  const set = (key: keyof CardioEntry, value: string) =>
    mutate((m) => {
      const target = fitnessDraft(m, week, day).cardio.find((x) => x.id === row.id)
      if (target) target[key] = value
    })

  return (
    <div className={CARDIO_GRID}>
      <div className="col-span-3 md:col-span-1">
        <CellInput
          label={`Cardio ${index + 1} activity`}
          placeholder="Running / Cycling / Rowing"
          value={row.activity}
          onChange={(v) => set('activity', v)}
        />
      </div>
      {CARDIO_FIELDS.map(({ key, label }) => (
        <label key={key} className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-[11px] text-muted-foreground md:hidden">{label}</span>
          <CellInput
            numeric
            label={`${label} for ${name}`}
            value={row[key]}
            onChange={(v) => set(key, v)}
            className="px-1.5 text-center"
          />
        </label>
      ))}
      <div className="col-start-4 row-start-1 flex justify-end md:col-start-auto md:row-start-auto">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove ${name}`}
          onClick={() =>
            mutateWithUndo(`${name} removed`, (m) => {
              const list = fitnessDraft(m, week, day).cardio
              list.splice(list.findIndex((x) => x.id === row.id), 1)
            })
          }
        >
          <X aria-hidden />
        </Button>
      </div>
    </div>
  )
}

export function FitnessPage() {
  const week = useSelectedWeek()
  const data = useWeekData()
  const [day, setDay] = useDaySelection(week)
  const fitness = data.fitness[day]
  const session: Session = { week, day }
  const blocks = sessionBlocks(fitness?.strength ?? [])
  // One 3D view at a time. Until one is picked: the first exercise with sets left to do.
  const [picked, setPicked] = useState<{ day: DayIndex; id: string | null } | null>(null)
  const [autoStage] = useState(() => fitness?.strength.find((x) => !x.group && x.kind !== 'cardio' && canStage(x.name) && x.sets.some((s) => !s.done))?.id ?? null)
  const stagedId = picked?.day === day ? picked.id : autoStage

  const setField = (key: 'type' | 'burn' | 'steps' | 'notes' | 'sleep' | 'rhr' | 'minutes' | 'weight', value: string) =>
    mutate((m) => {
      fitnessDraft(m, week, day)[key] = value
    })

  const chartData = DAY_INDEXES.map((d) => {
    const f = data.fitness[d]
    return {
      label: DAY_SHORT[d - 1],
      exercises: dayExercises(f),
      cardio: dayCardioMinutes(f),
      burn: dayBurn(f),
      steps: daySteps(f),
    }
  })

  return (
    <>
      <RestTimer />
      <PageHeader
        eyebrow="Train"
        title="Strength + endurance"
        description="Log every exercise with as many sets as you do. Link exercises into a superset, or add a run right inside the session."
      />

      <DayTabs
        week={week}
        value={day}
        onChange={setDay}
        label="Day of the week"
        isLogged={(d) => hasActivity(data.fitness[d])}
      />

      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatTile label="Training days" value={`${trainingDays(data)}/7`} />
        <StatTile label="Week burn" value={formatNumber(weekBurn(data), 0)} note="kcal" />
        <StatTile label="Week steps" value={formatNumber(weekSteps(data), 0)} />
      </div>

      <SectionHeading title={DAY_LONG[day - 1]} description={formatDayMonth(dateOfDay(week, day))} />
      <Panel className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field
          label="Session / focus"
          placeholder="Push / Pull / Legs"
          value={fitness?.type ?? ''}
          onChange={(v) => setField('type', v)}
        />
        <Field
          label="Session length"
          numeric
          unit="min"
          placeholder="60"
          hint="With the intensity rating, this gives the session load."
          value={fitness?.minutes ?? ''}
          onChange={(v) => setField('minutes', v)}
        />
        <Field
          label="Morning weight"
          numeric
          unit="kg"
          placeholder="81.9"
          hint="Fasted, after the toilet. The 7-day average is the trend."
          value={fitness?.weight ?? ''}
          onChange={(v) => setField('weight', v)}
        />
        <Field label="Calories burned" numeric unit="kcal" value={fitness?.burn ?? ''} onChange={(v) => setField('burn', v)} />
        <Field label="Steps" numeric value={fitness?.steps ?? ''} onChange={(v) => setField('steps', v)} />
        <Field
          label="Sleep last night"
          numeric
          unit="hours"
          placeholder="7.5"
          value={fitness?.sleep ?? ''}
          onChange={(v) => setField('sleep', v)}
        />
        <Field
          label="Resting heart rate"
          numeric
          unit="bpm"
          placeholder="58"
          value={fitness?.rhr ?? ''}
          onChange={(v) => setField('rhr', v)}
        />
        <Field
          label="Notes"
          placeholder="PR / recovery / observation"
          value={fitness?.notes ?? ''}
          onChange={(v) => setField('notes', v)}
        />
        {(fitness?.recovery || fitness?.hrv) && (
          <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-3">
            From WHOOP:{' '}
            <span className="font-semibold text-foreground">
              {[fitness.recovery && `${fitness.recovery}% recovery`, fitness.hrv && `HRV ${fitness.hrv} ms`].filter(Boolean).join(' · ')}
            </span>
          </p>
        )}
      </Panel>

      <section className="mt-8">
        <SectionHeading
          title="Strength session"
          description="Switch any exercise to Cardio to log km and minutes, for example a run between sets."
        />
        {blocks.length ? (
          <div className="flex flex-col gap-3">
            {blocks.map((block) =>
              block.type === 'single' ? (
                <ExerciseCard
                  key={block.exercise.id}
                  exercise={block.exercise}
                  number={block.number}
                  session={session}
                  staged={stagedId === block.exercise.id}
                  onStage={(open) => setPicked({ day, id: open ? block.exercise.id : null })}
                />
              ) : (
                <SupersetCard
                  key={block.group}
                  exercises={block.exercises}
                  group={block.group}
                  number={block.number}
                  session={session}
                />
              ),
            )}
          </div>
        ) : (
          <EmptyState title="No exercises logged" description="Add an exercise, or link two or three into a superset." />
        )}
        {/* Below the list, so the next exercise can be added right after filling one in. */}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => editSession(session, addExercise)}>
            <Plus aria-hidden />
            Add exercise
          </Button>
          <Button variant="outline" onClick={() => editSession(session, addSuperset)}>
            <Link2 aria-hidden />
            Add superset
          </Button>
        </div>
      </section>

      <section className="mt-8">
        <SectionHeading title="Endurance / cardio" />
        {fitness?.cardio.length ? (
          <Panel className="flex flex-col gap-3 md:gap-2">
            <div className={`${CARDIO_GRID} hidden text-[11px] text-muted-foreground md:grid`} aria-hidden>
              <span>Activity</span>
              {CARDIO_FIELDS.map(({ key, label }) => (
                <span key={key} className="text-center">
                  {label}
                </span>
              ))}
              <span />
            </div>
            {fitness.cardio.map((row, i) => (
              <CardioRow key={row.id} row={row} index={i} week={week} day={day} />
            ))}
          </Panel>
        ) : (
          <EmptyState title="No cardio logged" description="Add a run, ride or row." />
        )}
        <Button
          variant="outline"
          className="mt-3"
          onClick={() => mutate((m) => void fitnessDraft(m, week, day).cardio.push(blankCardio()))}
        >
          <Plus aria-hidden />
          Add cardio
        </Button>
      </section>

      <section className="mt-8">
        <SectionHeading title="This week" />
        <div className="grid gap-3 lg:grid-cols-2">
          <DailyBarChart title="Calories burned" subtitle="Daily, kcal" unit="kcal" data={chartData} series={[{ key: 'burn', name: 'Calories burned' }]} />
          <DailyBarChart title="Steps" subtitle="Daily total" data={chartData} series={[{ key: 'steps', name: 'Steps' }]} />
          <DailyBarChart title="Cardio minutes" subtitle="Daily total, including cardio inside the strength session" unit="min" data={chartData} series={[{ key: 'cardio', name: 'Cardio' }]} />
          <DailyBarChart title="Strength exercises" subtitle="Named exercises per day" data={chartData} series={[{ key: 'exercises', name: 'Exercises' }]} />
        </div>
      </section>
    </>
  )
}
