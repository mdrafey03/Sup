import { DayGlass } from '@/components/alive/DayGlass'
import { BedDouble, Droplets, Dumbbell, Flame, Footprints, HeartPulse, Scale } from 'lucide-react'
import { useState } from 'react'
import { ReportCard } from '@/components/daily/DailyCard'
import { MorningPlan, editPlan, planFor } from '@/components/daily/MorningPlan'
import { SendBar } from '@/components/daily/SendBar'
import { DayTabs, useDaySelection } from '@/components/shared/DayTabs'
import { Field, TextAreaField } from '@/components/shared/fields'
import { PageHeader, Panel, SectionHeading } from '@/components/shared/page'
import { ProgressRing } from '@/components/shared/ProgressRing'
import { Segmented } from '@/components/shared/Segmented'
import { Button } from '@/components/ui/button'
import { bodyScore, daySnapshot, ratingBand, reportText, type Band } from '@/lib/checkin'
import { goalsLines, reviewDay, type DayReview, type GoalStatus } from '@/lib/daily'
import { formatNumber, num } from '@/lib/metrics'
import type { CheckInRating, DailyCheckIn } from '@/lib/types'
import { CHECKIN_RATINGS } from '@/lib/types'
import { cn } from '@/lib/utils'
import { fitnessDraft, mutate, useMember, useSelectedWeek, useWeekData } from '@/store/hub'

const BAND_STYLE: Record<Band, string> = {
  none: 'bg-foreground text-background',
  low: 'bg-fuel text-white',
  moderate: 'bg-cardio text-white',
  high: 'bg-[#f2b45a] text-[#2b1d00]',
  'very high': 'bg-train text-white',
}

/** Eleven tap targets for one 0–10 rating (0 = none), coloured by the trainer's bands. */
function RatingRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string
  hint: string
  value: number | undefined
  onChange: (n: number | undefined) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <div className="text-sm font-bold">{label}</div>
          <div className="text-xs text-muted-foreground">{hint}</div>
        </div>
        {value !== undefined && (
          <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold capitalize', BAND_STYLE[ratingBand(value)])}>
            {value} · {ratingBand(value)}
          </span>
        )}
      </div>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-11 gap-1">
        {Array.from({ length: 11 }, (_, i) => i).map((n) => {
          const selected = value === n
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${n}, ${ratingBand(n)}`}
              onClick={() => onChange(selected ? undefined : n)}
              className={cn(
                'h-10 cursor-pointer rounded-lg text-xs font-bold tabular-nums transition-colors sm:text-sm',
                selected ? BAND_STYLE[ratingBand(n)] : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              {n}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Auto({ icon: Icon, label, value, color }: { icon: typeof Flame; label: string; value: string; color: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted/70 p-3">
      <Icon className="size-5 shrink-0" style={{ color }} aria-hidden />
      <div className="min-w-0">
        <div className="text-[11px] font-semibold text-muted-foreground">{label}</div>
        <div className="truncate font-display text-lg leading-tight font-black tabular-nums">{value}</div>
      </div>
    </div>
  )
}

export function CheckInPage() {
  const member = useMember()
  const week = useSelectedWeek()
  const data = useWeekData()
  const [day, setDay] = useDaySelection(week)
  const snap = daySnapshot(member, week, day)
  const checkIn: DailyCheckIn = data.fitness[day]?.checkIn ?? { ratings: {} }
  const water = num(checkIn.water)
  const body = bodyScore(snap, checkIn.ratings, water)
  const [mode, setMode] = useState<'morning' | 'evening'>(() => (new Date().getHours() < 15 ? 'morning' : 'evening'))
  const { plan } = planFor(member, week, day)
  // At night every target counts: anything not reached is a miss, not "to do".
  const review = reviewDay(member, week, day, plan, true)

  const edit = (recipe: (c: DailyCheckIn) => void) =>
    mutate((m) => {
      const f = fitnessDraft(m, week, day)
      f.checkIn ??= { ratings: {} }
      recipe(f.checkIn)
    })
  const setRating = (key: CheckInRating, n: number | undefined) =>
    edit((c) => {
      if (n === undefined) delete c.ratings[key]
      else c.ratings[key] = n
    })
  const addWater = (litres: number) =>
    edit((c) => {
      c.water = String(Math.round(((num(c.water) ?? 0) + litres) * 100) / 100)
    })
  const markSent = () => edit((c) => void (c.sentAt = new Date().toISOString()))
  const toggleHabit = (index: number) => editPlan(member, week, day, (p) => void (p.habits[index].done = !p.habits[index].done))

  const text = reportText(
    member,
    snap,
    checkIn.ratings,
    water,
    checkIn.notes ?? '',
    goalsLines(review),
    review.total ? `${review.done}/${review.total}` : undefined,
  )

  const scoreColor =
    body.score === null ? 'var(--muted-foreground)' : body.score >= 75 ? 'var(--success)' : body.score >= 55 ? 'var(--cardio)' : body.score >= 40 ? 'var(--warning)' : 'var(--destructive)'

  // The glass follows the day as it is now, so nothing counts as missed before tonight.
  const live = reviewDay(member, week, day, plan, false)

  const header = (
    <>
      <PageHeader
        eyebrow="Daily"
        title={mode === 'morning' ? 'Morning plan' : 'Evening report'}
        description={
          mode === 'morning'
            ? 'Set today’s goals and send them to your trainer. Tonight they’re checked against what you actually did.'
            : 'One report for your trainer: today’s goals against the day, plus how your body feels. Most of it fills in by itself.'
        }
        actions={
          <Segmented
            label="Part of the day"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'morning', label: 'Morning plan' },
              { value: 'evening', label: 'Evening report' },
            ]}
          />
        }
      />
      <DayTabs
        week={week}
        value={day}
        onChange={setDay}
        label="Day of the week"
        isLogged={(d) => Boolean(mode === 'morning' ? data.fitness[d]?.plan?.sentAt : data.fitness[d]?.checkIn?.sentAt)}
      />
      {live.total > 0 && (
        <DayGlass done={live.done} total={live.total} title={live.done === live.total ? 'Your moment. Earned.' : `${live.done} of ${live.total} goals done`}>
          <p className="mt-2 text-sm text-muted-foreground">
            {live.done === live.total ? 'Every goal for the day is in the glass.' : 'Each goal you reach pours its share of the sand.'}
          </p>
        </DayGlass>
      )}
    </>
  )

  if (mode === 'morning') {
    return (
      <>
        {header}
        <section className="mb-6">
          <SectionHeading title="Morning check" description="Weigh in fasted, after the toilet: the 7-day average is the trend coaches read." />
          <Panel className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field
              className="sm:w-48"
              label="Morning weight"
              numeric
              unit="kg"
              value={data.fitness[day]?.weight ?? ''}
              onChange={(v) => mutate((m) => void (fitnessDraft(m, week, day).weight = v))}
            />
            <p className="text-sm text-muted-foreground sm:mb-3">
              {snap.weightAvg !== null ? (
                <>
                  7-day average <b className="text-foreground">{formatNumber(snap.weightAvg)} kg</b>
                </>
              ) : (
                'Weigh in a few mornings to see your 7-day average.'
              )}
            </p>
          </Panel>
        </section>
        <MorningPlan member={member} week={week} day={day} dateLabel={snap.label} />
      </>
    )
  }

  return (
    <>
      {header}

      <Panel className="mb-6 flex flex-col items-center gap-5 rounded-3xl p-5 sm:flex-row md:p-6">
        <ProgressRing value={body.score ?? 0} size={132} stroke={11} color={scoreColor} label="Body score">
          <div className="text-center">
            <div className="font-display text-3xl leading-none font-black tabular-nums">{body.score ?? '—'}</div>
            <div className="text-[10px] font-semibold text-muted-foreground">body score</div>
          </div>
        </ProgressRing>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="eyebrow" style={{ color: scoreColor }}>
            {snap.label}
          </p>
          <h2 className="mt-1 font-display text-3xl leading-tight font-black tracking-tight">{body.label}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Training load: <span className="font-semibold text-foreground capitalize">{body.load}</span>
            {body.parts.length > 0 && ` · from ${body.parts.map((p) => p.label.toLowerCase()).join(', ')}`}
          </p>
          {body.advice.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1.5 text-left text-sm">
              {body.advice.map((a) => (
                <li key={a} className="flex gap-2">
                  <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  {a}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      {review.total > 0 && (
        <section className="mb-6">
          <SectionHeading
            title={`Today's goals · ${review.done}/${review.total} hit`}
            description={plan.sentAt ? 'Set this morning. Targets are measured from your logs; tick the habits you did.' : 'From your standing plan. Targets are measured from your logs; tick the habits you did.'}
          />
          <GoalsReview review={review} onToggle={toggleHabit} />
        </section>
      )}

      <section className="mb-6">
        <SectionHeading title="Filled in for you" description="From your Train log and WHOOP. Edit them on Train if something's off." />
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Auto
            icon={Dumbbell}
            label="Training"
            color="var(--train)"
            value={snap.trained ? `${snap.exercises} ex · ${snap.sets} sets` : 'Rest day'}
          />
          <Auto icon={Flame} label="Calories burned" color="var(--train)" value={snap.burn !== null ? `${formatNumber(snap.burn, 0)} kcal` : '—'} />
          <Auto icon={Footprints} label="Steps" color="var(--train)" value={snap.steps !== null ? formatNumber(snap.steps, 0) : '—'} />
          <Auto icon={BedDouble} label="Sleep" color="var(--cardio)" value={snap.sleep !== null ? `${snap.sleep} h` : '—'} />
          <Auto
            icon={HeartPulse}
            label="WHOOP recovery"
            color="var(--success)"
            value={snap.recovery !== null ? `${snap.recovery}%` : '—'}
          />
          <Auto
            icon={HeartPulse}
            label="Resting HR · HRV"
            color="var(--train)"
            value={snap.rhr !== null ? `${snap.rhr}${snap.hrv !== null ? ` · ${snap.hrv} ms` : ''}` : '—'}
          />
          <Auto icon={Flame} label="Protein eaten" color="var(--fuel)" value={snap.protein ? `${Math.round(snap.protein)} g` : '—'} />
          <Auto icon={Dumbbell} label="Cardio" color="var(--cardio)" value={snap.cardioMinutes ? `${formatNumber(snap.cardioMinutes)} min` : '—'} />
          <Auto
            icon={Scale}
            label="Morning weight"
            color="var(--body)"
            value={snap.morningWeight !== null ? `${formatNumber(snap.morningWeight)} kg` : snap.weightAvg !== null ? `avg ${formatNumber(snap.weightAvg)} kg` : '—'}
          />
          <Auto
            icon={Flame}
            label="Protein spread"
            color="var(--fuel)"
            value={snap.proteinMeals ? `${snap.proteinHits}/${snap.proteinMeals} meals ${snap.proteinThreshold} g+` : '—'}
          />
        </div>
      </section>

      <section className="mb-6">
        <SectionHeading
          title="Session"
          description="Minutes trained × your workout intensity (0–10) = session load, the number elite coaches track week to week."
        />
        <Panel className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field
            className="sm:w-48"
            label="Session length"
            numeric
            unit="min"
            placeholder={snap.cardioMinutes ? String(snap.cardioMinutes) : '60'}
            value={data.fitness[day]?.minutes ?? ''}
            onChange={(v) => mutate((m) => void (fitnessDraft(m, week, day).minutes = v))}
          />
          <p className="text-sm text-muted-foreground sm:mb-3">
            {checkIn.ratings.intensity !== undefined && snap.minutes ? (
              <>
                Load <b className="text-foreground">{formatNumber(Math.round(checkIn.ratings.intensity * snap.minutes), 0)}</b> ({checkIn.ratings.intensity} ×{' '}
                {formatNumber(snap.minutes, 0)} min)
              </>
            ) : (
              'Rate workout intensity below and add the minutes to get the load.'
            )}
          </p>
        </Panel>
      </section>

      <section className="mb-6">
        <SectionHeading title="Hydration" description={`Target ${body.hydrationTarget} L: 35 ml per kg of body weight${snap.trained ? ', plus 0.5 L for training' : ''}.`} />
        <Panel className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field
            className="sm:w-48"
            label="Water today"
            numeric
            unit="litres"
            value={checkIn.water ?? ''}
            onChange={(v) => edit((c) => void (c.water = v))}
          />
          <div className="flex flex-wrap gap-2">
            {[0.25, 0.5, 1].map((l) => (
              <Button key={l} variant="outline" onClick={() => addWater(l)}>
                <Droplets aria-hidden />+{l < 1 ? `${l * 1000} ml` : '1 L'}
              </Button>
            ))}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted sm:mb-4 sm:w-auto sm:flex-1">
            <div className="h-full rounded-full bg-cardio" style={{ width: `${Math.min(100, ((water ?? 0) / body.hydrationTarget) * 100)}%` }} />
          </div>
        </Panel>
      </section>

      <section className="mb-6">
        <SectionHeading title="How you feel" description="0 none · 1–3 low · 4–6 moderate · 7–8 high · 9–10 very high. Tap again to clear." />
        <Panel className="grid gap-5 md:grid-cols-2">
          {CHECKIN_RATINGS.map((r) => (
            <RatingRow key={r.key} label={r.label} hint={r.hint} value={checkIn.ratings[r.key]} onChange={(n) => setRating(r.key, n)} />
          ))}
          <TextAreaField
            className="md:col-span-2"
            label="Additional feedback"
            placeholder="Any soreness, fatigue, stress or discomfort: where and how it feels"
            value={checkIn.notes ?? ''}
            onChange={(v) => edit((c) => void (c.notes = v))}
          />
        </Panel>
      </section>

      <section className="mb-4">
        <SectionHeading
          title="Send tonight's report"
          description="One report: your goals against the day, plus how your body feels. This is the card your trainer receives."
        />
        <SendBar
          what="tonight's report"
          fileName={`KAIRIX report ${snap.label}`}
          text={text}
          sentAt={checkIn.sentAt}
          onSent={markSent}
          card={(ref) => (
            <ReportCard
              ref={ref}
              member={member}
              date={snap.label}
              review={review}
              snap={snap}
              body={body}
              ratings={checkIn.ratings}
              water={water}
              notes={checkIn.notes ?? ''}
            />
          )}
        />
      </section>
    </>
  )
}

/** Tonight's goals: every target measured from the day, habits ticked here. */
function GoalsReview({ review, onToggle }: { review: DayReview; onToggle: (index: number) => void }) {
  const chip: Record<GoalStatus, string> = {
    hit: 'bg-success text-white',
    close: 'bg-warning text-white',
    missed: 'bg-destructive text-white',
    open: 'bg-muted text-muted-foreground',
  }
  const label: Record<GoalStatus, string> = { hit: 'Hit', close: 'Close', missed: 'Missed', open: 'To do' }
  return (
    <Panel className="flex flex-col gap-4">
      <div className="divide-y divide-border">
        {review.rows.map((row) => (
          <div key={row.key} className="flex items-center gap-3 py-2 text-sm">
            <span className="min-w-0 flex-1 font-semibold">{row.label}</span>
            <span className="font-bold tabular-nums">{row.actual}</span>
            <span className="w-28 text-right text-xs text-muted-foreground tabular-nums">goal {row.target}</span>
            <span className={cn('w-16 rounded-full px-2 py-0.5 text-center text-[11px] font-bold', chip[row.status])}>{label[row.status]}</span>
          </div>
        ))}
      </div>
      {review.habits.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-semibold text-muted-foreground">Habits: tick what you did</div>
          {review.habits.map((h, i) => (
            <label key={h.id} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-muted/60">
              <input type="checkbox" checked={Boolean(h.done)} onChange={() => onToggle(i)} className="size-5 accent-[var(--fuel)]" />
              <span className={cn('text-sm', h.done && 'font-semibold')}>{h.label}</span>
            </label>
          ))}
        </div>
      )}
    </Panel>
  )
}
