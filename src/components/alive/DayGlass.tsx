import { useMemo, type ReactNode } from 'react'
import { Panel } from '@/components/shared/page'
import { Scene } from '@/scenes/Scene'

/** The day as an hourglass: every goal reached pours its share of the sand. */
export function DayGlass({ done, total, title, children }: { done: number; total: number; title: string; children?: ReactNode }) {
  const props = useMemo(() => ({ amount: total ? done / total : 0 }), [done, total])
  return (
    <Panel className="mb-6 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-4 rounded-3xl md:gap-8">
      <Scene name="hourglass" props={props} label={`${done} of ${total} done`} className="h-56 md:h-72" />
      <div className="min-w-0">
        <h2 className="font-display text-2xl leading-tight font-medium tracking-[-0.02em] md:text-3xl">{title}</h2>
        {children}
      </div>
    </Panel>
  )
}
