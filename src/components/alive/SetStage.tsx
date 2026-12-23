import { lazy, Suspense, useMemo } from 'react'
import { gearFor, platesFor, BAR_KG } from '@/lib/gear'
import { MUSCLES, musclesFor, type MuscleLevels } from '@/lib/muscles'
import { formatNumber } from '@/lib/metrics'
import { Scene } from '@/scenes/Scene'

const BodyScan = lazy(() => import('@/components/today/BodyScan'))

const WORDS = {
  en: {
    muscles: 'Bright: works hardest. Dim: helps.',
    dumbbell: (kg: string) => `${kg} kg dumbbell`,
    typeDumbbell: 'Type the weight to see the dumbbell',
    typeBar: 'Type the weight and the plates slide on',
    light: `Lighter than a ${BAR_KG} kg bar`,
    plates: (side: string) => `Each side ${side} kg, on a ${BAR_KG} kg bar`,
    bar: `Just the ${BAR_KG} kg bar`,
  },
  hi: {
    muscles: 'चमकीला: सबसे ज़्यादा काम। हल्का: मदद करता है।',
    dumbbell: (kg: string) => `${kg} किलो का डम्बल`,
    typeDumbbell: 'वज़न लिखें, डम्बल दिख जाएगा',
    typeBar: 'वज़न लिखें, प्लेटें लग जाएँगी',
    light: `${BAR_KG} किलो की रॉड से हल्का`,
    plates: (side: string) => `हर तरफ़ ${side} किलो, रॉड ${BAR_KG} किलो की`,
    bar: `सिर्फ़ ${BAR_KG} किलो की रॉड`,
  },
}

/** Whether there's anything to show for this exercise yet. */
export const canStage = (name: string) => gearFor(name) !== 'body' || musclesFor(name).primary.length > 0

/**
 * The exercise being done, as the real thing: a loaded bar, a dumbbell, or (for machines,
 * cables and bodyweight) the muscles it works. The caption says which plates to pick up.
 */
export function SetStage({ name, kg, done, lang = 'en' }: { name: string; kg: number | null; done: number; lang?: 'en' | 'hi' }) {
  const say = WORDS[lang]
  const gear = gearFor(name)
  const weight = kg ?? 0
  const props = useMemo(() => ({ gear: gear === 'dumbbell' ? ('dumbbell' as const) : ('barbell' as const), kg: weight, reps: done }), [gear, weight, done])
  const levels = useMemo(() => {
    const { primary, secondary } = musclesFor(name)
    return Object.fromEntries(MUSCLES.map((m) => [m, primary.includes(m) ? 2 : secondary.includes(m) ? 1 : 0])) as MuscleLevels
  }, [name])

  if (gear === 'body') {
    if (!Object.values(levels).some(Boolean)) return null
    return (
      <div className="relative h-56 overflow-hidden rounded-2xl" style={{ background: 'radial-gradient(circle at 50% 40%, #14291e, #0b1711 74%)' }}>
        <Suspense fallback={null}>
          <BodyScan levels={levels} className="absolute inset-0 size-full touch-pan-y" />
        </Suspense>
        <p className="pointer-events-none absolute inset-x-3 bottom-2 text-center text-xs text-muted-foreground">{say.muscles}</p>
      </div>
    )
  }

  const { side, total } = platesFor(weight)
  const plates = side.map((p) => formatNumber(p, 2)).join(' + ')
  const caption =
    gear === 'dumbbell'
      ? weight
        ? say.dumbbell(formatNumber(weight, 2))
        : say.typeDumbbell
      : !weight
        ? say.typeBar
        : weight < BAR_KG
          ? say.light
          : side.length
            ? say.plates(plates) + (total !== weight ? ` (${formatNumber(total, 2)} kg)` : '')
            : say.bar
  return (
    <div>
      <Scene name="lift" props={props} label={caption} className="h-48" />
      <p className="mt-2 text-center text-xs font-medium text-muted-foreground tabular-nums">{caption}</p>
    </div>
  )
}
