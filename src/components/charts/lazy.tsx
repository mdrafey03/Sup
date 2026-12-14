import { Suspense, lazy, type ComponentProps } from 'react'
import type { DailyBarChart as DailyBarChartType } from './charts'

/**
 * Recharts is the biggest library in the app (about 110 kB zipped). On the home page
 * the charts sit below the fold, so the page draws first and the charts follow.
 */
const LazyDailyBarChart = lazy(() => import('./charts').then((m) => ({ default: m.DailyBarChart })))

/** Holds the chart's place while it loads, so nothing jumps. */
function ChartPlaceholder({ title, subtitle, height = 200 }: { title: string; subtitle?: string; height?: number }) {
  return (
    <figure className="chart-frame glass spotlight m-0 rounded-2xl p-4" aria-busy="true">
      <figcaption className="mb-3">
        <div className="font-display text-sm font-extrabold">{title}</div>
        {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
      </figcaption>
      <div style={{ height }} />
    </figure>
  )
}

export function DailyBarChart(props: ComponentProps<typeof DailyBarChartType>) {
  return (
    <Suspense fallback={<ChartPlaceholder title={props.title} subtitle={props.subtitle} height={props.height} />}>
      <LazyDailyBarChart {...props} />
    </Suspense>
  )
}
