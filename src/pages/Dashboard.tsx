import { ArrowRight, BedDouble, CircleCheck, CircleDashed, ClipboardCheck, Cloud, Dumbbell, HeartPulse, KeyRound, Minus, PartyPopper, PersonStanding, Sparkles, Target, TrendingDown, TrendingUp, Utensils, X, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { LogoMark } from '@/components/brand/Logo'
import { DailyBarChart } from '@/components/charts/lazy'
import { CountUp, Reveal } from '@/components/motion/motion'
import { Field } from '@/components/shared/fields'
import { GOAL_ICONS, GoalMeter, goalStatus, goalValueLine, toneClass } from '@/components/shared/goals'
import { LoadPanel } from '@/components/load/LoadPanel'
import { Panel, SectionHeading, StatTile } from '@/components/shared/page'
import { ProgressRing } from '@/components/shared/ProgressRing'
import { Segmented } from '@/components/shared/Segmented'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  DAY_LONG,
  DAY_SHORT,
  dayIndexOf,
  formatDate,
  fromDateKey,
  greeting,
  isoWeekNumber,
  monthKeyOfWeek,
  monthLabel,
  todayKey,
  weekKeyOf,
  weekRangeLabel,
} from '@/lib/dates'
import { reportReadiness, smartFocus } from '@/lib/focus'
import { bodyHero, fuelHero, recovery, trainHero, type HeroMetric, type TrendWord } from '@/lib/insights'
import { overallScore, resolveGoals, type ResolvedGoal } from '@/lib/goals'
import {
  dayBurn,
  dayMacros,
  daySteps,
  formatNumber,
  nutritionDays,
  round1,
  trainingDays,
  valueAsOf,
  weekBurn,
  weekMacros,
  weekSteps,
  num,
} from '@/lib/metrics'
import { bodyScore, daySnapshot } from '@/lib/checkin'
import { useSync } from '@/lib/sync/runtime'
import type { GoalPeriod } from '@/lib/types'
import { DAY_INDEXES } from '@/lib/types'
import { cn } from '@/lib/utils'
import { fitnessDraft, mutate, useHub, useMember, useSelectedWeek, useWeekData } from '@/store/hub'

const decimal = (n: number) => formatNumber(n, 1)

function GoalTile({ goal }: { goal: ResolvedGoal }) {
  const Icon = GOAL_ICONS[goal.metric.id]
  const status = goalStatus(goal)
  const pct = goal.progress.achievedPct
  const reached = status.tone === 'good'
  return (
    <Link
      to="/goals"
      className="glass spotlight lift group flex h-full flex-col gap-2.5 rounded-2xl p-4 transition-transform duration-200"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
            <Icon className="size-4" aria-hidden />
          </span>
          <span className="truncate">{goal.metric.label}</span>
        </span>
        {reached && <PartyPopper className="float size-4 shrink-0 text-success" aria-label="Target reached" />}
      </div>
      <div className="font-display text-3xl leading-none font-black tabular-nums">
        {pct === null ? '—' : <><CountUp value={pct} format={decimal} />%</>}
      </div>
      <GoalMeter goal={goal} />
      <div className="min-h-8 text-xs leading-4">
        <div className="truncate text-muted-foreground">{goalValueLine(goal)}</div>
        <div className={cn('font-semibold', toneClass[status.tone])}>{status.text}</div>
      </div>
    </Link>
  )
}

function WelcomeCard({ canSync }: { canSync: boolean }) {
  const dismiss = () => mutate((_, doc) => void (doc.importPromptDismissed = true))
  return (
    <Panel className="mb-5 flex flex-col gap-3 border-primary/40 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-display text-lg font-extrabold">
          {canSync ? 'Already using Fit Track on another device?' : 'Have data in the old tracker file?'}
        </h2>
        <p className="text-sm text-muted-foreground">
          {canSync
            ? 'Enter your sync code in Settings to bring everything here. Coming from the old tracker file? Restore its backup there instead.'
            : 'Press Backup Data in the old file, then restore that backup here. Everything comes across, photos included.'}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Link to="/settings" className={buttonVariants()}>
          {canSync && <KeyRound aria-hidden />}
          {canSync ? 'Enter sync code' : 'Restore backup'}
        </Link>
        <Button variant="ghost" onClick={dismiss}>
          Start fresh
        </Button>
      </div>
    </Panel>
  )
}

const NUDGE_KEY = 'fittrack-sync-nudge-dismissed'

/** Data that lives on one device only is one lost phone away from gone. */
function SyncNudge() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(NUDGE_KEY) === '1'
    } catch {
      return false
    }
  })
  if (hidden) return null
  const hide = () => {
    try {
      localStorage.setItem(NUDGE_KEY, '1')
    } catch {
      /* private mode: hides for this visit only */
    }
    setHidden(true)
  }
  return (
    <Panel className="mb-5 flex items-center gap-3 py-3 md:py-3">
      <Cloud className="size-5 shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">Your data is only on this device.</span>{' '}
        <span className="text-muted-foreground">Turn on sync to see it on your phone and laptop too.</span>
      </p>
      <Link to="/settings" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
        Set up sync
      </Link>
      <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={hide}>
        <X aria-hidden />
      </Button>
    </Panel>
  )
}

const TREND_TEXT: Record<'activity' | 'body', Record<TrendWord, string>> = {
  activity: { 'above usual': 'Above your usual', steady: 'Steady with your usual', 'below usual': 'Below your usual', new: 'Building your baseline' },
  body: { 'above usual': 'Rising over 4 weeks', steady: 'Steady over 4 weeks', 'below usual': 'Falling over 4 weeks', new: 'Building your baseline' },
}

/** One of the three headline cards: ring, number, plain-word trend, one next step. */
function HeroCard({
  title,
  to,
  icon: Icon,
  color,
  metric,
  kind = 'activity',
}: {
  title: string
  to: string
  icon: LucideIcon
  color: string
  metric: HeroMetric
  kind?: 'activity' | 'body'
}) {
  const TrendIcon = metric.trend === 'above usual' ? TrendingUp : metric.trend === 'below usual' ? TrendingDown : Minus
  // Falling body fat is the win; for activity, above usual is.
  const good = kind === 'body' ? metric.trend === 'below usual' : metric.trend !== 'below usual'
  return (
    <Link to={to} className="glass lift group flex h-full flex-col gap-4 rounded-3xl p-5 transition-transform duration-200">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-bold" style={{ color }}>
          <Icon className="size-4" aria-hidden />
          {title}
        </span>
        <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>
      <div className="flex items-center gap-4">
        <ProgressRing value={metric.pct ?? 0} size={92} stroke={9} color={color} label={`${title} progress`}>
          <span className="text-sm font-black tabular-nums">{metric.pct === null ? '—' : `${Math.round(metric.pct)}%`}</span>
        </ProgressRing>
        <div className="min-w-0">
          <div className="font-display text-4xl leading-none font-black tracking-tight tabular-nums">{metric.value}</div>
          <div className="mt-1 text-xs font-semibold text-muted-foreground">{metric.unit}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">{metric.caption}</div>
        </div>
      </div>
      <div className="mt-auto flex flex-col gap-1.5 border-t border-border pt-3 text-xs">
        <span className={cn('flex items-center gap-1.5 font-semibold', metric.trend === 'new' ? 'text-muted-foreground' : good ? 'text-success' : 'text-warning')}>
          <TrendIcon className="size-3.5" aria-hidden />
          {TREND_TEXT[kind][metric.trend]}
        </span>
        <span className="text-foreground">{metric.action}</span>
      </div>
    </Link>
  )
}

/** Sleep and resting heart rate, against your own usual: the recovery side of the day. */
function RecoveryStrip() {
  const member = useMember()
  const r = recovery(member)
  const word = (t: TrendWord, lowerIsBetter = false) =>
    t === 'new' ? '' : t === 'steady' ? 'usual' : (t === 'above usual') !== lowerIsBetter ? 'above usual' : 'below usual'
  return (
    <section aria-label="Recovery" className="glass mb-8 flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:gap-6 md:px-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2.5">
          <BedDouble className="size-5 text-cardio" aria-hidden />
          <div>
            <div className="font-display text-xl leading-none font-black tabular-nums">{r.sleep === null ? '—' : `${r.sleep} h`}</div>
            <div className="text-[11px] text-muted-foreground">
              sleep{r.sleep7 !== null ? ` · 7-day avg ${r.sleep7} h` : ''}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <HeartPulse className="size-5 text-train" aria-hidden />
          <div>
            <div className="font-display text-xl leading-none font-black tabular-nums">{r.rhr === null ? '—' : `${r.rhr} bpm`}</div>
            <div className="text-[11px] text-muted-foreground">
              resting HR{r.rhr7 !== null ? ` · 7-day avg ${r.rhr7}` : ''}{word(r.rhrTrend) ? ` · ${word(r.rhrTrend)}` : ''}
            </div>
          </div>
        </div>
        {r.recoveryScore !== null && (
          <div className="flex items-center gap-2.5">
            <ProgressRing
              value={r.recoveryScore}
              size={44}
              stroke={5}
              label="Recovery"
              color={r.recoveryScore >= 67 ? 'var(--success)' : r.recoveryScore >= 34 ? 'var(--warning)' : 'var(--destructive)'}
            >
              <span className="text-[11px] font-black tabular-nums">{r.recoveryScore}</span>
            </ProgressRing>
            <div>
              <div className="font-display text-xl leading-none font-black tabular-nums">{r.recoveryScore}%</div>
              <div className="text-[11px] text-muted-foreground">recovery{r.hrv !== null ? ` · HRV ${r.hrv} ms` : ''}</div>
            </div>
          </div>
        )}
      </div>
      <p className="text-sm font-semibold sm:ml-auto sm:text-right">{r.note}</p>
    </section>
  )
}

/** Today's post-training check-in: its body score, and whether it has gone to the trainer. */
function CheckInCard() {
  const member = useMember()
  const week = weekKeyOf()
  const day = dayIndexOf()
  const f = member.weeks[week]?.fitness[day]
  const checkIn = f?.checkIn
  const snap = daySnapshot(member, week, day)
  const body = bodyScore(snap, checkIn?.ratings ?? {}, num(checkIn?.water))
  const sent = checkIn?.sentAt
  return (
    <Link
      to="/check-in"
      className="glass lift mb-8 flex items-center gap-4 rounded-3xl p-4 transition-transform duration-200 md:px-6"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-primary-foreground">
        <ClipboardCheck className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-display text-base font-extrabold">Daily check-in</div>
        <div className="truncate text-xs text-muted-foreground">
          {sent
            ? `Sent to ${member.trainer?.name || 'your trainer'} at ${new Date(sent).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
            : 'After training or before bed: rate how you feel, then send it to your trainer'}
        </div>
      </div>
      {body.score !== null && (
        <div className="text-right">
          <div className="font-display text-2xl leading-none font-black tabular-nums">{body.score}</div>
          <div className="text-[10px] font-semibold text-muted-foreground">body score</div>
        </div>
      )}
      {sent ? (
        <CircleCheck className="size-5 shrink-0 text-success" aria-label="Sent" />
      ) : (
        <ArrowRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      )}
    </Link>
  )
}

function TodayCard() {
  const member = useMember()
  const key = weekKeyOf()
  const today = dayIndexOf()
  const week = member.weeks[key]
  const fitness = week?.fitness[today]
  const macros = dayMacros(week?.nutrition[today])

  const set = (field: 'steps' | 'burn' | 'sleep' | 'rhr' | 'weight', value: string) =>
    mutate((m) => {
      fitnessDraft(m, key, today)[field] = value
    })

  return (
    <Panel className="flex flex-col">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-black">Today</h2>
        <span className="text-sm font-medium text-muted-foreground">{DAY_LONG[today - 1]}</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label="Steps" numeric value={fitness?.steps ?? ''} onChange={(v) => set('steps', v)} />
        <Field label="Calories burned" numeric unit="kcal" value={fitness?.burn ?? ''} onChange={(v) => set('burn', v)} />
        <Field label="Sleep last night" numeric unit="h" value={fitness?.sleep ?? ''} onChange={(v) => set('sleep', v)} />
        <Field label="Resting HR" numeric unit="bpm" value={fitness?.rhr ?? ''} onChange={(v) => set('rhr', v)} />
        <Field
          className="col-span-2"
          label="Morning weight"
          numeric
          unit="kg"
          hint="Fasted, after the toilet. The 7-day average is your trend."
          value={fitness?.weight ?? ''}
          onChange={(v) => set('weight', v)}
        />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl bg-accent/70 p-3">
          <dt className="text-xs text-muted-foreground">Calories in</dt>
          <dd className="font-display text-lg font-extrabold tabular-nums">{formatNumber(round1(macros.cal))} kcal</dd>
        </div>
        <div className="rounded-xl bg-accent/70 p-3">
          <dt className="text-xs text-muted-foreground">Protein</dt>
          <dd className="font-display text-lg font-extrabold tabular-nums">{formatNumber(round1(macros.pro))} g</dd>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to="/nutrition" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          <Utensils aria-hidden />
          Log food
        </Link>
        <Link to="/fitness" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          <Dumbbell aria-hidden />
          Log workout
        </Link>
      </div>
    </Panel>
  )
}

export function Dashboard() {
  const member = useMember()
  const week = useSelectedWeek()
  const data = useWeekData()
  const showWelcome = useHub(
    (s) => !s.doc.importPromptDismissed && Object.keys(s.doc.members[s.doc.activeId].weeks).length === 0,
  )
  const [period, setPeriod] = useState<GoalPeriod>('weekly')
  const syncAvailable = useSync((s) => s.available)
  const syncOff = useSync((s) => s.code === null)

  const isCurrent = week === weekKeyOf()
  const month = monthKeyOfWeek(week)
  const goals = resolveGoals(member, period, period === 'weekly' ? week : month)
  const summary = overallScore(goals)
  const weeklyGoals = period === 'weekly' ? goals : resolveGoals(member, 'weekly', week)
  const stepsTarget = weeklyGoals.find((g) => g.metric.id === 'steps')?.target

  const macros = weekMacros(data)
  const focus = smartFocus(member, week)
  const readiness = reportReadiness(member, week)
  const firstName = member.name.trim().split(/\s+/)[0] || 'there'

  const chartData = DAY_INDEXES.map((d) => ({
    label: DAY_SHORT[d - 1],
    intake: dayMacros(data.nutrition[d]).cal,
    burn: dayBurn(data.fitness[d]),
    steps: daySteps(data.fitness[d]),
  }))

  const weight = valueAsOf(member, 'weight', week)
  const bf = valueAsOf(member, 'bf', week)
  const snapshot: { label: string; value: number | null; unit: string; note: string; digits?: number }[] = [
    { label: 'Weight', value: weight, unit: ' kg', note: 'Physique', digits: 1 },
    { label: 'Body fat', value: bf, unit: '%', note: 'Physique', digits: 1 },
    { label: 'Calories burned', value: weekBurn(data), unit: ' kcal', note: 'Fitness' },
    { label: 'Steps', value: weekSteps(data), unit: '', note: 'Fitness' },
    { label: 'Calories intake', value: round1(macros.cal), unit: ' kcal', note: 'Nutrition' },
    { label: 'Protein', value: round1(macros.pro), unit: ' g', note: 'Nutrition', digits: 1 },
    { label: 'Carbs', value: round1(macros.carb), unit: ' g', note: 'Nutrition', digits: 1 },
    { label: 'Fat', value: round1(macros.fat), unit: ' g', note: 'Nutrition', digits: 1 },
    { label: 'Fiber', value: round1(macros.fiber), unit: ' g', note: 'Nutrition', digits: 1 },
  ]

  const chips = [
    { icon: Dumbbell, text: `${trainingDays(data)}/7 training days` },
    { icon: Utensils, text: `${nutritionDays(data)}/7 nutrition days` },
    { icon: Target, text: summary ? `${summary.active}/${summary.total} goals active` : 'No goals set yet' },
  ]

  return (
    <>
      {showWelcome ? (
        <WelcomeCard canSync={syncAvailable && syncOff} />
      ) : (
        syncAvailable && syncOff && <SyncNudge />
      )}

      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{greeting()}, {firstName}</p>
          <h1 className="mt-1 font-display text-4xl leading-none font-black tracking-tight md:text-5xl">Today</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {DAY_LONG[dayIndexOf() - 1]}, {formatDate(fromDateKey(todayKey()))}
          </p>
        </div>
      </header>

      <section aria-label="Today at a glance" className="mb-8 grid gap-3 md:grid-cols-3">
        <Reveal index={0} className="h-full">
          <HeroCard title="Train" to="/fitness" icon={Dumbbell} color="var(--train)" metric={trainHero(member)} />
        </Reveal>
        <Reveal index={1} className="h-full">
          <HeroCard title="Fuel" to="/nutrition" icon={Utensils} color="var(--fuel)" metric={fuelHero(member)} />
        </Reveal>
        <Reveal index={2} className="h-full">
          <HeroCard title="Body" to="/progress" icon={PersonStanding} color="var(--body)" metric={bodyHero(member)} kind="body" />
        </Reveal>
      </section>

      <RecoveryStrip />

      <section aria-label="Training load and weight trend" className="mb-8">
        <LoadPanel member={member} />
      </section>

      <CheckInCard />

      <section className="glass mb-8 flex flex-col gap-6 rounded-3xl p-5 md:flex-row md:items-center md:justify-between md:p-7">
        <div className="min-w-0">
          <p className="eyebrow">{isCurrent ? 'This week' : 'Past or planned week'}</p>
          <h2 className="mt-1 font-display text-3xl leading-none font-black tracking-tight md:text-4xl">Week {isoWeekNumber(week)}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{weekRangeLabel(week)}</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {chips.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
                <Icon className="size-3.5 text-primary" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Link to="/report" className={buttonVariants()}>
              Open report
              <ArrowRight aria-hidden />
            </Link>
            <Link to="/goals" className={buttonVariants({ variant: 'outline' })}>
              Set goals
            </Link>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4 self-center">
          {summary ? (
            <>
              <ProgressRing value={summary.score} size={132} stroke={11} label={`${period === 'weekly' ? 'Weekly' : 'Monthly'} goal score`} />
              <div className="text-sm">
                <div className="font-display text-lg font-extrabold">{period === 'weekly' ? 'Weekly' : 'Monthly'} goal score</div>
                <div className="text-muted-foreground">Average across active goals</div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-3 text-center">
              <LogoMark className="size-16 rounded-[18px]" />
              <Link to="/goals" className="text-sm font-semibold text-primary hover:underline">
                Set targets to see your score
              </Link>
            </div>
          )}
        </div>
      </section>

      <section className="mb-9">
        <SectionHeading
          title="Goals"
          description={period === 'weekly' ? `Week ${isoWeekNumber(week)}` : monthLabel(month)}
          actions={
            <Segmented
              label="Goal period"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'weekly', label: 'Weekly' },
                { value: 'monthly', label: 'Monthly' },
              ]}
            />
          }
        />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {goals.map((goal, i) => (
            <Reveal key={goal.metric.id} index={i} className="h-full">
              <GoalTile goal={goal} />
            </Reveal>
          ))}
        </div>
      </section>

      <div className="mb-9 grid gap-4 lg:grid-cols-3">
        {isCurrent && (
          <Reveal>
            <TodayCard />
          </Reveal>
        )}
        <Reveal index={1} className={isCurrent ? 'lg:col-span-2' : 'lg:col-span-3'}>
          <Panel className="h-full border-primary/30">
            <h2 className="flex items-center gap-2 font-display text-2xl font-black">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-gradient text-primary-foreground glow">
                <Sparkles className="size-5" aria-hidden />
              </span>
              Smart focus
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">From this week's logs and goals.</p>
            <ul className="mt-4 flex flex-col gap-2.5 text-sm">
              {focus.map((item) => (
                <li key={item} className="flex gap-2.5 rounded-xl bg-accent/60 p-3">
                  <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary shadow-[0_0_8px_rgb(var(--glow))]" />
                  {item}
                </li>
              ))}
            </ul>
          </Panel>
        </Reveal>
      </div>

      <section className="mb-9">
        <SectionHeading title="Weekly snapshot" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {snapshot.map((tile, i) => (
            <Reveal key={tile.label} index={i}>
              <StatTile
                label={tile.label}
                note={tile.note}
                value={
                  tile.value === null ? (
                    '—'
                  ) : (
                    <>
                      <CountUp value={tile.value} format={(n) => formatNumber(n, tile.digits ?? 0)} />
                      <span className="ml-0.5 text-lg font-bold text-muted-foreground">{tile.unit}</span>
                    </>
                  )
                }
              />
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mb-9">
        <SectionHeading title="This week by day" />
        <div className="grid gap-3 lg:grid-cols-2">
          <DailyBarChart
            title="Calories in and out"
            subtitle="Intake against burned, kcal"
            unit="kcal"
            data={chartData}
            series={[
              { key: 'intake', name: 'Intake', slot: 0 },
              { key: 'burn', name: 'Burned', slot: 2 },
            ]}
          />
          <DailyBarChart
            title="Steps"
            subtitle={stepsTarget ? `Line marks ${formatNumber(stepsTarget / 7, 0)} a day, your weekly target spread evenly` : 'Daily total'}
            data={chartData}
            series={[{ key: 'steps', name: 'Steps' }]}
            target={stepsTarget ? stepsTarget / 7 : undefined}
          />
        </div>
      </section>

      <section>
        <SectionHeading title="Report readiness" description="What the weekly report still needs." />
        <Panel className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {readiness.map((item) => {
            const complete = item.done >= item.total
            const Icon = complete ? CircleCheck : CircleDashed
            return (
              <div key={item.label} className="flex items-center gap-2 text-sm">
                <Icon className={cn('size-4 shrink-0', complete ? 'text-success' : 'text-muted-foreground')} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                <span className="font-semibold text-muted-foreground tabular-nums">
                  {item.done}/{item.total}
                </span>
              </div>
            )
          })}
        </Panel>
      </section>
    </>
  )
}
