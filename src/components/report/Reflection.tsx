import { Field } from '@/components/shared/fields'
import { Panel, SectionHeading } from '@/components/shared/page'
import type { Member, WeekReflection } from '@/lib/types'
import { cn } from '@/lib/utils'
import { mutate, weekDraft } from '@/store/hub'

/** The athlete's own words on the week: what every weekly coaching check-in asks for. */
export function ReflectionEditor({ member, weekKey }: { member: Member; weekKey: string }) {
  const r: WeekReflection = member.weeks[weekKey]?.reflection ?? {}
  const set = <K extends keyof WeekReflection>(key: K, value: WeekReflection[K]) =>
    mutate((m) => {
      const w = weekDraft(m, weekKey)
      w.reflection ??= {}
      w.reflection[key] = value
    })

  return (
    <section className="no-print mb-8">
      <SectionHeading
        title="Your week in your words"
        description="Coaches always ask for these four. They go into the PDF and the cover image."
      />
      <Panel className="grid gap-4 md:grid-cols-3">
        <Field label="Biggest win" placeholder="Hit every protein target" value={r.win ?? ''} onChange={(v) => set('win', v)} />
        <Field label="What got in the way" placeholder="Late shoot on Thursday" value={r.obstacle ?? ''} onChange={(v) => set('obstacle', v)} />
        <Field label="Focus for next week" placeholder="Lights out by 10:30" value={r.focus ?? ''} onChange={(v) => set('focus', v)} />
        <div className="md:col-span-3">
          <span className="text-sm font-semibold">How would you rate your week?</span>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Rate your week, 0 to 10">
            {Array.from({ length: 11 }, (_, n) => (
              <button
                key={n}
                type="button"
                aria-pressed={r.rating === n}
                onClick={() => set('rating', r.rating === n ? undefined : n)}
                className={cn(
                  'size-10 rounded-xl border text-sm font-bold tabular-nums transition-colors',
                  r.rating === n ? 'border-transparent bg-brand-gradient text-primary-foreground' : 'border-border hover:bg-accent',
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </Panel>
    </section>
  )
}
