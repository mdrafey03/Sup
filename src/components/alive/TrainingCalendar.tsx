import { SectionHeading, Panel } from '@/components/shared/page'
import { trainingCalendar } from '@/lib/alive'
import { fromDateKey, todayKey } from '@/lib/dates'
import type { Member } from '@/lib/types'
import { cn } from '@/lib/utils'

const WEEKS = 20
const month = new Intl.DateTimeFormat('en-GB', { month: 'short' })
const full = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

/** Every day you showed up in the last 20 weeks. */
export function TrainingCalendar({ member }: { member: Member }) {
  const today = todayKey()
  const weeks = trainingCalendar(member, today, WEEKS)
  const days = weeks.flat()
  const trained = days.filter((d) => d.state === 'trained').length
  return (
    <section className="mb-8">
      <SectionHeading title="Days you showed up" description={trained ? `${trained} training days in the last ${WEEKS} weeks.` : 'Each training day you log lights up a square.'} />
      <Panel>
        <div role="img" aria-label={`${trained} training days in the last ${WEEKS} weeks`} className="mx-auto flex max-w-3xl gap-[3px] md:gap-1.5">
          {weeks.map((w, i) => {
            const m = month.format(fromDateKey(w[0].date))
            const fresh = i === 0 || m !== month.format(fromDateKey(weeks[i - 1][0].date))
            return (
              <div key={w[0].date} className="flex min-w-0 flex-1 flex-col gap-[3px] md:gap-1.5">
                {w.map((d) => (
                  <span
                    key={d.date}
                    title={`${full.format(fromDateKey(d.date))}${d.state === 'trained' ? ': trained' : ''}`}
                    className={cn(
                      'aspect-square rounded-[3px] md:rounded-md',
                      d.state === 'trained' ? 'bg-primary' : d.state === 'rest' ? 'bg-foreground/[0.07]' : 'border border-border',
                      d.date === today && 'outline-2 outline-offset-1 outline-foreground/70',
                    )}
                  />
                ))}
                <span className="h-4 overflow-visible text-[11px] whitespace-nowrap text-muted-foreground">{fresh && i < WEEKS - 1 ? m : ''}</span>
              </div>
            )
          })}
        </div>
      </Panel>
    </section>
  )
}
