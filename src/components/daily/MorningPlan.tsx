import { Plus, RotateCcw, Save, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { Field } from '@/components/shared/fields'
import { Panel, SectionHeading } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { AUTO_TARGET_KEYS, autoTargets, defaultTemplate, planFromTemplate, planText as planTextFor, reviewDay } from '@/lib/daily'
import { newId } from '@/lib/factory'
import { formatNumber } from '@/lib/metrics'
import type { DailyPlan, DayIndex, Member, WeekKey } from '@/lib/types'
import { DAILY_TARGETS } from '@/lib/types'
import { fitnessDraft, mutate } from '@/store/hub'
import { PlanCard } from './DailyCard'
import { SendBar } from './SendBar'

/** The day's plan, or (until it's touched) the person's standing plan, not yet saved. */
export function planFor(member: Member, week: WeekKey, day: DayIndex): { plan: DailyPlan; saved: boolean } {
  const saved = member.weeks[week]?.fitness[day]?.plan
  if (saved) return { plan: saved, saved: true }
  const template = member.dailyTemplate ?? defaultTemplate(member, week)
  // Stable ids for the unsaved preview, so the list doesn't re-render on every keystroke.
  const plan = planFromTemplate(template)
  plan.habits.forEach((h, i) => (h.id = `preview-${i}`))
  return { plan, saved: false }
}

/** Saves the day's plan, creating it from the standing plan the first time it's edited. */
export function editPlan(member: Member, week: WeekKey, day: DayIndex, recipe: (plan: DailyPlan) => void) {
  mutate((m) => {
    const f = fitnessDraft(m, week, day)
    if (!f.plan) {
      f.plan = planFromTemplate(m.dailyTemplate ?? defaultTemplate(member, week))
    }
    recipe(f.plan)
  })
}

export function MorningPlan({ member, week, day, dateLabel }: { member: Member; week: WeekKey; day: DayIndex; dateLabel: string }) {
  const { plan } = planFor(member, week, day)
  const auto = autoTargets(member, week, day)
  const review = reviewDay(member, week, day, plan, false)
  const edit = (recipe: (p: DailyPlan) => void) => editPlan(member, week, day, recipe)

  function saveAsStandard() {
    mutate((m) => {
      m.dailyTemplate = {
        targets: Object.fromEntries(Object.entries(plan.targets).filter(([, v]) => v?.trim())),
        habits: plan.habits.map((h) => h.label).filter((l) => l.trim()),
      }
    })
    toast.success('Saved. Every new day starts from this plan.')
  }

  function resetToStandard() {
    mutate((m) => {
      const f = fitnessDraft(m, week, day)
      f.plan = planFromTemplate(m.dailyTemplate ?? defaultTemplate(member, week))
    })
  }

  return (
    <>
      <section className="mb-6">
        <SectionHeading
          title="Today's targets"
          description="Nutrition and water work themselves out from your latest weight. Type a number only to override."
        />
        <Panel className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {DAILY_TARGETS.map((t) => {
            const isAuto = AUTO_TARGET_KEYS.includes(t.key)
            const autoValue = auto[t.key]
            const typed = plan.targets[t.key] ?? ''
            return (
              <Field
                key={t.key}
                label={`${t.label}${t.limit ? ' (max)' : ''}`}
                numeric
                unit={t.unit}
                placeholder={isAuto && autoValue !== undefined ? formatNumber(autoValue, 1) : 'Not set'}
                hint={
                  isAuto && autoValue !== undefined ? (
                    typed.trim() ? (
                      // Typed over the automatic value: show what it should be, and undo in one tap.
                      <button
                        type="button"
                        onClick={() => edit((p) => void delete p.targets[t.key])}
                        className="inline-flex cursor-pointer items-center gap-1 font-semibold text-primary hover:underline"
                      >
                        <Sparkles className="size-3" aria-hidden />
                        Use auto ({formatNumber(autoValue, 1)}
                        {t.unit ? ` ${t.unit}` : ''})
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="size-3" aria-hidden />
                        {t.key === 'steps' ? 'Auto from weekly steps goal' : 'Auto from weight'}
                      </span>
                    )
                  ) : undefined
                }
                value={typed}
                onChange={(v) => edit((p) => void (p.targets[t.key] = v))}
              />
            )
          })}
          <Field label="Session" placeholder="Push / Legs / Rest" value={plan.session ?? ''} onChange={(v) => edit((p) => void (p.session = v))} />
        </Panel>
      </section>

      <section className="mb-6">
        <SectionHeading title="Focus for today" description="One thing that would make today a win, in your own words. Process, not outcome." />
        <Panel>
          <Field
            label="Focus"
            placeholder="Hit protein at every meal, lights out by 10:30"
            value={plan.focus ?? ''}
            onChange={(v) => edit((p) => void (p.focus = v))}
          />
        </Panel>
      </section>

      <section className="mb-6">
        <SectionHeading
          title="Habits"
          description="Daily non-negotiables, the way elite athletes run their days. Tick them tonight."
          actions={
            <Button variant="outline" size="sm" onClick={() => edit((p) => void p.habits.push({ id: newId(), label: '' }))}>
              <Plus aria-hidden />
              Add habit
            </Button>
          }
        />
        <Panel className="flex flex-col gap-2">
          {plan.habits.map((h, i) => (
            <div key={h.id} className="flex items-center gap-2">
              <span aria-hidden className="size-4 shrink-0 rounded-md border-2 border-fuel" />
              <input
                aria-label={`Habit ${i + 1}`}
                value={h.label}
                placeholder="New habit"
                onChange={(e) => edit((p) => void (p.habits[i].label = e.target.value))}
                className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-field px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <Button variant="ghost" size="icon-sm" aria-label={`Remove ${h.label || 'habit'}`} onClick={() => edit((p) => void p.habits.splice(i, 1))}>
                <X aria-hidden />
              </Button>
            </div>
          ))}
          <div className="mt-2 flex flex-wrap gap-2 border-t border-border pt-3">
            <Button variant="outline" size="sm" onClick={saveAsStandard}>
              <Save aria-hidden />
              Use this plan every day
            </Button>
            <Button variant="ghost" size="sm" onClick={resetToStandard}>
              <RotateCcw aria-hidden />
              Reset to my standard plan
            </Button>
          </div>
        </Panel>
      </section>

      <section className="mb-4">
        <SectionHeading title="Send this morning" description="Your trainer sees what you've committed to. Tonight's report checks each one." />
        <SendBar
          what="today's goals"
          fileName={`Fit Track goals ${dateLabel}`}
          text={planTextFor(member, dateLabel, plan, review)}
          sentAt={plan.sentAt}
          onSent={() => edit((p) => void (p.sentAt = new Date().toISOString()))}
          card={(ref) => <PlanCard ref={ref} member={member} date={dateLabel} plan={plan} review={review} />}
        />
      </section>
    </>
  )
}
