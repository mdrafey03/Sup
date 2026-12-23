import { lazy, Suspense, useMemo } from 'react'
import { MUSCLES, type Muscle, type MuscleLevels } from '@/lib/muscles'
import type { PhysiqueKey } from '@/lib/types'

const BodyScan = lazy(() => import('@/components/today/BodyScan'))

const ARM = 'Thickest part of the upper arm. Flexed or relaxed, but the same every time.'
const TAPE: Partial<Record<PhysiqueKey, { lit: Muscle[]; tip: string }>> = {
  neck: { lit: [], tip: 'Just below the Adam’s apple, tape level.' },
  chest: { lit: ['chest'], tip: 'Across the nipples, arms down, after a normal breath out.' },
  armL: { lit: ['biceps', 'triceps'], tip: ARM },
  armR: { lit: ['biceps', 'triceps'], tip: ARM },
  foreL: { lit: ['forearms'], tip: 'Thickest part, just below the elbow.' },
  foreR: { lit: ['forearms'], tip: 'Thickest part, just below the elbow.' },
  waist: { lit: ['core'], tip: 'Narrowest point, above the navel. Don’t pull in.' },
  abd: { lit: ['core'], tip: 'Level with the navel, relaxed.' },
  hip: { lit: ['glutes'], tip: 'Widest part of the glutes, feet together.' },
  thighL: { lit: ['quads', 'hamstrings'], tip: 'Halfway between hip and knee, weight on both feet.' },
  thighR: { lit: ['quads', 'hamstrings'], tip: 'Halfway between hip and knee, weight on both feet.' },
  calfL: { lit: ['calves'], tip: 'Thickest part, standing.' },
  calfR: { lit: ['calves'], tip: 'Thickest part, standing.' },
}

/** The body scan, lit where the tape goes for the measurement being typed. */
export function TapeGuide({ field }: { field: PhysiqueKey | null }) {
  const at = field ? TAPE[field] : undefined
  const levels = useMemo(() => Object.fromEntries(MUSCLES.map((m) => [m, at?.lit.includes(m) ? 2 : 0])) as MuscleLevels, [at])
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-40 w-28 shrink-0 md:h-72 md:w-56">
        <Suspense fallback={null}>
          <BodyScan levels={levels} className="absolute inset-0 size-full touch-pan-y" />
        </Suspense>
      </div>
      <p className="max-w-[28ch] text-sm md:text-base" aria-live="polite">
        {at ? at.tip : <span className="text-muted-foreground">Tap a measurement to see where the tape goes.</span>}
      </p>
    </div>
  )
}
