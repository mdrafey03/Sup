import { Activity, Scale } from 'lucide-react'
import { Panel } from '@/components/shared/page'
import { LOAD_ZONE, loadSummary, weightTrend } from '@/lib/load'
import { formatNumber } from '@/lib/metrics'
import type { Member } from '@/lib/types'
import { cn } from '@/lib/utils'

const TONE = {
  good: 'text-success',
  warn: 'text-warning',
  bad: 'text-destructive',
  neutral: 'text-muted-foreground',
} as const

/**
 * The two numbers elite coaches read every morning beside recovery: training load
 * (session RPE × minutes, this week against the 4-week average) and the 7-day average
 * of morning weight.
 */
export function LoadPanel({ member }: { member: Member }) {
  const load = loadSummary(member)
  const zone = LOAD_ZONE[load.zone]
  const weight = weightTrend(member)
  const max = Math.max(1, ...load.days.map((d) => d.load ?? 0))
  const dehydrated = weight.todayVsAvg !== null && weight.todayVsAvg <= -1

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Panel>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Activity className="size-3.5" aria-hidden />
              Training load · last 7 days vs 4-week average
            </p>
            <p className="mt-1 font-display text-3xl font-black tabular-nums">
              {load.ratio === null ? '—' : load.ratio.toFixed(2)}
              <span className={cn('ml-2 text-base font-extrabold', TONE[zone.tone])}>{zone.label}</span>
            </p>
          </div>
          <div className="text-right text-xs text-muted-foreground">
            <div>
              This week <b className="text-foreground tabular-nums">{formatNumber(load.acute, 0)}</b>
            </div>
            <div>
              Usual week <b className="text-foreground tabular-nums">{formatNumber(load.chronic, 0)}</b>
            </div>
          </div>
        </div>
        <div className="mt-3 flex h-14 items-end gap-[3px]" aria-hidden>
          {load.days.map((d, i) => (
            <div
              key={i}
              className={cn('flex-1 rounded-t-sm', d.load === null ? 'bg-muted' : i >= 21 ? 'bg-train' : 'bg-train/45')}
              style={{ height: d.load === null ? 3 : `${Math.max(8, (d.load / max) * 100)}%` }}
              title={d.load === null ? undefined : `${formatNumber(d.load, 0)}`}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {zone.advice} Load = workout intensity (0–10) × minutes trained.
        </p>
      </Panel>

      <Panel>
        <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Scale className="size-3.5" aria-hidden />
          Morning weight · 7-day average
        </p>
        <p className="mt-1 font-display text-3xl font-black tabular-nums">
          {weight.avg === null ? '—' : `${formatNumber(weight.avg)} kg`}
          {weight.change !== null && (
            <span className={cn('ml-2 text-base font-extrabold', weight.change <= 0 ? 'text-success' : 'text-warning')}>
              {weight.change > 0 ? '▲ +' : weight.change < 0 ? '▼ −' : ''}
              {formatNumber(Math.abs(weight.change))} kg
            </span>
          )}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {weight.count === 0
            ? 'Weigh in each morning, fasted, after the toilet. Daily numbers jump around; the weekly average is the real trend.'
            : `${weight.count} of the last 7 mornings weighed${weight.prevAvg !== null ? `, against ${formatNumber(weight.prevAvg)} kg the week before` : ''}.`}
        </p>
        {dehydrated && (
          <p className="mt-2 rounded-lg bg-warning/15 px-2.5 py-1.5 text-xs font-semibold text-warning">
            Today is {formatNumber(Math.abs(weight.todayVsAvg!))}% under your average: likely low on fluids. Drink up before training.
          </p>
        )}
      </Panel>
    </div>
  )
}
