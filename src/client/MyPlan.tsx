import { CloudOff, PlayCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { EmptyState, Panel } from '@/components/shared/page'
import { Segmented } from '@/components/shared/Segmented'
import { useLang, useT } from '@/i18n'
import type { StringKey } from '@/i18n/strings'
import { WEEKDAYS, coachingApi, type MyPlans, type NutritionPlan, type TrainingPlan } from '@/lib/coaching-api'
import { cn } from '@/lib/utils'

/**
 * The client's plan: today's session first, the week, nutrition targets and meal
 * options, the coach's notes and what changed. The last plan is kept on the phone, so it
 * still opens without internet in the gym.
 */

const CACHE = 'fittrack-my-plans'
type Day = (typeof WEEKDAYS)[number]
const todayKey = (): Day => WEEKDAYS[(new Date().getDay() + 6) % 7]

function readCache(): MyPlans | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? 'null') as MyPlans | null
  } catch {
    return null
  }
}

export function usePlans() {
  const [plans, setPlans] = useState<MyPlans | null>(readCache)
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    let cancelled = false
    coachingApi
      .myPlans()
      .then((p) => {
        if (cancelled) return
        setPlans(p)
        setOffline(false)
        try {
          localStorage.setItem(CACHE, JSON.stringify(p))
        } catch {
          /* storage full: fine */
        }
      })
      .catch(() => !cancelled && setOffline(true))
    return () => {
      cancelled = true
    }
  }, [])
  return { plans, offline }
}

function Session({ day, plan, highlight }: { day: Day; plan: TrainingPlan; highlight?: boolean }) {
  const t = useT()
  const d = plan.days[day]
  if (!d) return null
  return (
    <Panel className={cn(highlight && 'border border-primary/40')}>
      <p className="text-xs font-semibold text-muted-foreground">{t(`day.${day}` as StringKey)}</p>
      <h3 className="font-display text-xl font-black">{d.rest ? d.name || t('plan.restDay') : d.name || '—'}</h3>
      {d.rest ? (
        d.name ? <p className="mt-1 text-sm text-muted-foreground">{t('plan.restDay')}</p> : null
      ) : (
        <div className="mt-3 grid gap-2">
          {d.warmup && (
            <p className="text-sm">
              <b>{t('plan.warmup')}:</b> {d.warmup}
            </p>
          )}
          <ol className="grid gap-2">
            {d.exercises.map((ex, i) => (
              <li key={ex.id} className="rounded-xl bg-muted/60 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold">
                    {i + 1}. {ex.name}
                  </span>
                  {ex.video && (
                    <a href={ex.video} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-primary">
                      <PlayCircle className="size-4" aria-hidden />
                      {t('plan.watch')}
                    </a>
                  )}
                </div>
                <p className="mt-0.5 font-display text-lg font-extrabold tabular-nums">
                  {ex.sets} × {ex.reps}
                  <span className="ml-2 text-xs font-semibold text-muted-foreground">
                    {[ex.rest && t('plan.restTime', { rest: ex.rest }), ex.effort].filter(Boolean).join(' · ')}
                  </span>
                </p>
                {ex.note && <p className="mt-1 text-sm text-muted-foreground">{ex.note}</p>}
              </li>
            ))}
          </ol>
          {d.cardio && (
            <p className="text-sm">
              <b>{t('plan.cardio')}:</b> {d.cardio}
            </p>
          )}
        </div>
      )}
    </Panel>
  )
}

function TrainingView({ plan }: { plan: TrainingPlan }) {
  const t = useT()
  const today = todayKey()
  const [open, setOpen] = useState<Day | null>(null)
  return (
    <div className="grid gap-3">
      <h2 className="font-display text-lg font-extrabold">{t('plan.today')}</h2>
      <Session day={today} plan={plan} highlight />
      <h2 className="mt-2 font-display text-lg font-extrabold">{t('plan.week')}</h2>
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={open === d}
            onClick={() => setOpen(open === d ? null : d)}
            className={cn(
              'rounded-xl px-1 py-2 text-center text-[11px] font-bold',
              d === today ? 'bg-brand-gradient text-primary-foreground' : open === d ? 'bg-accent' : 'glass',
              plan.days[d]?.rest && d !== today && 'opacity-60',
            )}
          >
            {t(`day.${d}` as StringKey).slice(0, 3)}
            <span className="block truncate text-[10px] font-medium">{plan.days[d]?.name || (plan.days[d]?.rest ? '—' : '')}</span>
          </button>
        ))}
      </div>
      {open && open !== today && <Session day={open} plan={plan} />}
      {plan.progression && (
        <Panel>
          <h3 className="font-display text-base font-extrabold">{t('plan.progression')}</h3>
          <p className="mt-1 text-sm">{plan.progression}</p>
        </Panel>
      )}
      {plan.note && (
        <Panel>
          <h3 className="font-display text-base font-extrabold">{t('plan.coachNote')}</h3>
          <p className="mt-1 text-sm whitespace-pre-wrap">{plan.note}</p>
        </Panel>
      )}
    </div>
  )
}

const TARGET_KEYS: [keyof NutritionPlan['targets'], StringKey, string][] = [
  ['kcal', 'plan.t.kcal', 'kcal'],
  ['protein', 'plan.t.protein', 'g'],
  ['carbs', 'plan.t.carbs', 'g'],
  ['fat', 'plan.t.fat', 'g'],
  ['fiber', 'plan.t.fiber', 'g'],
  ['water', 'plan.t.water', 'L'],
  ['steps', 'plan.t.steps', ''],
]

function NutritionView({ plan }: { plan: NutritionPlan }) {
  const t = useT()
  return (
    <div className="grid gap-3">
      <h2 className="font-display text-lg font-extrabold">{t('plan.targets')}</h2>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {TARGET_KEYS.filter(([k]) => plan.targets[k]).map(([k, label, unit]) => (
          <div key={k} className="glass rounded-2xl p-3">
            <div className="text-[11px] font-semibold text-muted-foreground">{t(label)}</div>
            <div className="font-display text-xl font-black tabular-nums">
              {Number(plan.targets[k]).toLocaleString('en-IN')}
              {unit && <span className="ml-0.5 text-xs font-bold text-muted-foreground">{unit}</span>}
            </div>
          </div>
        ))}
      </div>
      {plan.basis && (
        <p className="text-xs text-muted-foreground">
          <b>{t('plan.basis')}:</b> {plan.basis}
        </p>
      )}
      <h2 className="mt-2 font-display text-lg font-extrabold">{t('plan.meals')}</h2>
      {plan.meals
        .filter((m) => m.options.some((o) => o.text.trim()))
        .map((m) => (
          <Panel key={m.id}>
            <h3 className="font-display text-base font-extrabold">{m.name}</h3>
            <ul className="mt-2 grid gap-2">
              {m.options
                .filter((o) => o.text.trim())
                .map((o, i) => (
                  <li key={o.id} className="rounded-xl bg-muted/60 p-3 text-sm">
                    <span className="text-[11px] font-bold text-muted-foreground">{t('plan.option', { n: String.fromCharCode(65 + i) })}</span>
                    <p>{o.text}</p>
                    {(o.kcal || o.protein) && (
                      <p className="mt-0.5 text-xs text-muted-foreground">{[o.kcal && `${o.kcal} kcal`, o.protein && `${o.protein} g protein`].filter(Boolean).join(' · ')}</p>
                    )}
                  </li>
                ))}
            </ul>
          </Panel>
        ))}
      {plan.supplements.length > 0 && (
        <Panel>
          <h3 className="font-display text-base font-extrabold">{t('plan.supplements')}</h3>
          <ul className="mt-1 grid gap-1 text-sm">
            {plan.supplements.map((s) => (
              <li key={s.id}>
                <b>{s.name}</b> {[s.amount, s.when].filter(Boolean).join(' · ')}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {plan.guidelines && (
        <Panel>
          <h3 className="font-display text-base font-extrabold">{t('plan.guidelines')}</h3>
          <p className="mt-1 text-sm whitespace-pre-wrap">{plan.guidelines}</p>
        </Panel>
      )}
      {plan.note && (
        <Panel>
          <h3 className="font-display text-base font-extrabold">{t('plan.coachNote')}</h3>
          <p className="mt-1 text-sm whitespace-pre-wrap">{plan.note}</p>
        </Panel>
      )}
    </div>
  )
}

export function MyPlanPage() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const { plans, offline } = usePlans()
  const [tab, setTab] = useState<'training' | 'nutrition'>('training')
  const date = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-GB', { day: 'numeric', month: 'short' })

  const title = (
    <header className="mb-4">
      <h1 className="font-display text-4xl leading-none font-black tracking-tight">
        <span className="text-gradient">{t('plan.title')}</span>
      </h1>
    </header>
  )
  if (!plans || (!plans.training && !plans.nutrition))
    return (
      <>
        {title}
        <EmptyState title={t('plan.emptyTitle')} description={t('plan.emptyBody')} />
      </>
    )

  const current = tab === 'training' ? plans.training : plans.nutrition
  return (
    <>
      {title}
      {offline && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-muted p-2.5 text-xs font-semibold">
          <CloudOff className="size-4" aria-hidden />
          {t('plan.offline')}
        </p>
      )}
      <div className="mb-4">
        <Segmented<'training' | 'nutrition'>
          label={t('plan.title')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'training', label: t('plan.training') },
            { value: 'nutrition', label: t('plan.nutrition') },
          ]}
        />
      </div>
      {current ? (
        <>
          <p className="mb-3 text-xs text-muted-foreground">
            {t('plan.updated', { date: date.format(new Date(current.publishedAt)) })}
            {current.note ? ` · ${current.note}` : ''}
          </p>
          {tab === 'training' ? <TrainingView plan={current.data as TrainingPlan} /> : <NutritionView plan={current.data as NutritionPlan} />}
        </>
      ) : (
        <EmptyState title={t('plan.notYet')} />
      )}
      {plans.history.length > 1 && (
        <Panel className="mt-4">
          <h3 className="font-display text-base font-extrabold">{t('plan.changes')}</h3>
          <ul className="mt-1 grid gap-1 text-sm">
            {plans.history.slice(0, 8).map((h) => (
              <li key={`${h.kind}-${h.version}`}>
                <span className="text-xs text-muted-foreground">{date.format(new Date(h.publishedAt))} · </span>
                {h.kind === 'training' ? t('plan.training') : t('plan.nutrition')}: {h.note || '—'}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  )
}
