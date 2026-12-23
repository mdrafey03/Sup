import { Check } from 'lucide-react'
import { useState } from 'react'
import { Panel } from '@/components/shared/page'
import { previousPerformance } from '@/lib/session'
import { formatNumber, num } from '@/lib/metrics'
import { muscleText } from '@/lib/muscles'
import type { DayIndex, FitnessDay, Member, WeekKey } from '@/lib/types'
import { cn } from '@/lib/utils'
import { canShow, MoveStage, plateText } from './MoveStage'

/** The top of Train: the exercise you're on, being done, with the weight for this set. */
export function TrainStage({ member, week, day, fitness }: { member: Member; week: WeekKey; day: DayIndex; fitness: FitnessDay | undefined }) {
  const [picked, setPicked] = useState<{ day: string; id: string } | null>(null)
  const list = [
    ...(fitness?.strength ?? []).filter((x) => x.name.trim()).map((x) => ({ id: x.id, name: x.name.trim(), sets: x.kind === 'cardio' ? [] : x.sets, previous: previousPerformance(member, week, day, x.name) })),
    ...(fitness?.cardio ?? []).filter((x) => x.activity.trim()).map((x) => ({ id: x.id, name: x.activity.trim(), sets: [], previous: null })),
  ]
  if (!list.length)
    return (
      <Panel className="mb-6 overflow-hidden rounded-3xl p-0 md:p-0">
        <MoveStage name="Barbell bench press" kg={60} className="h-64 rounded-none md:h-72" />
        <div className="p-5">
          <h2 className="font-display text-2xl font-medium tracking-[-0.02em]">Ready when you are</h2>
          <p className="mt-1 text-sm text-muted-foreground">Add an exercise below. You’ll see it here, with your weight on the bar.</p>
        </div>
      </Panel>
    )

  const undone = list.find((x) => x.sets.some((s) => !s.done))
  const now = (picked?.day === `${week}:${day}` && list.find((x) => x.id === picked.id)) || undone || list[0]
  const at = now.sets.findIndex((s) => !s.done)
  const done = now.sets.filter((s) => s.done).length
  const set = now.sets[at]
  const last = now.previous?.sets[at]
  // The weight for this set: typed, else last time's, else the last one done today.
  const kg = num(set?.w) ?? num(last?.w) ?? num(now.sets.findLast((s) => num(s.w) !== null)?.w)
  const reps = set?.r?.trim() || last?.r?.trim()
  const plates = plateText(now.name, kg)
  return (
    <Panel className="mb-6 overflow-hidden rounded-3xl p-0 md:p-0">
      <div className="md:grid md:grid-cols-[1.2fr_1fr] md:items-center">
        {canShow(now.name) && <MoveStage name={now.name} kg={kg} done={done} className="h-72 rounded-none md:h-80" />}
        <div className="p-5 md:p-7">
          <p className="text-sm text-muted-foreground">{!now.sets.length ? 'Cardio' : at < 0 ? 'All sets done' : `Set ${at + 1} of ${now.sets.length}`}</p>
          <h2 className="mt-0.5 font-display text-2xl leading-tight font-medium tracking-[-0.02em] md:text-3xl">{now.name}</h2>
          {kg !== null && (
            <p className="mt-1 font-display text-xl font-medium text-primary tabular-nums">
              {formatNumber(kg, 2)} kg{reps ? ` for ${reps}` : ''}
            </p>
          )}
          {plates && <p className="mt-1 text-sm">{plates}</p>}
          <p className="mt-1 text-sm text-muted-foreground">{muscleText(now.name)}</p>
        </div>
      </div>
      {list.length > 1 && (
        <div role="group" aria-label="Exercise shown" className="flex gap-1.5 overflow-x-auto border-t border-border p-3">
          {list.map((x) => {
            const all = x.sets.length > 0 && x.sets.every((s) => s.done)
            return (
              <button
                key={x.id}
                type="button"
                aria-pressed={x.id === now.id}
                onClick={() => setPicked({ day: `${week}:${day}`, id: x.id })}
                className={cn(
                  'flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors',
                  x.id === now.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
              >
                {all && <Check className="size-3.5" aria-label="done" />}
                {x.name}
              </button>
            )
          })}
        </div>
      )}
    </Panel>
  )
}
