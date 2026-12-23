import { lazy, Suspense, useMemo } from 'react'
import { BAR_KG, platesFor } from '@/lib/gear'
import { formatNumber } from '@/lib/metrics'
import { moveFor } from '@/lib/moves'
import { MUSCLES, musclesFor, type MuscleLevels } from '@/lib/muscles'
import { cn } from '@/lib/utils'
import { Scene } from '@/scenes/Scene'

const BodyScan = lazy(() => import('@/components/today/BodyScan'))

const WORDS = {
  en: { plates: (side: string) => `Each side ${side} kg, on a ${BAR_KG} kg bar`, bar: `Just the ${BAR_KG} kg bar`, light: `Lighter than a ${BAR_KG} kg bar` },
  hi: { plates: (side: string) => `हर तरफ़ ${side} किलो, रॉड ${BAR_KG} किलो की`, bar: `सिर्फ़ ${BAR_KG} किलो की रॉड`, light: `${BAR_KG} किलो की रॉड से हल्का` },
}

/** Which plates to pick up for a barbell exercise; null for anything else. */
export function plateText(name: string, kg: number | null, lang: 'en' | 'hi' = 'en'): string | null {
  const move = moveFor(name)
  if (!kg || move?.hold !== 'barbell') return null
  if (kg < BAR_KG) return WORDS[lang].light
  const { side, total } = platesFor(kg)
  if (!side.length) return WORDS[lang].bar
  return WORDS[lang].plates(side.map((p) => formatNumber(p, 2)).join(' + ')) + (total !== kg ? ` (${formatNumber(total, 2)} kg)` : '')
}

/** Whether there's anything to show for this exercise. */
export const canShow = (name: string) => moveFor(name) !== null || musclesFor(name).primary.length > 0

/**
 * The exercise being done, with the real weight; ticking a set starts the reps again.
 * For the few the figure can't do properly, the muscles they work.
 */
export function MoveStage({ name, kg, done = 0, className }: { name: string; kg: number | null; done?: number; className?: string }) {
  const props = useMemo(() => {
    const move = moveFor(name)
    return move && { ...move, ...musclesFor(name), kg: kg ?? 0, reps: done }
  }, [name, kg, done])
  const levels = useMemo(() => {
    const { primary, secondary } = musclesFor(name)
    return Object.fromEntries(MUSCLES.map((m) => [m, primary.includes(m) ? 2 : secondary.includes(m) ? 1 : 0])) as MuscleLevels
  }, [name])
  if (!props) {
    if (!canShow(name)) return null
    return (
      <div className={cn('relative h-72 overflow-hidden rounded-2xl', className)} style={{ background: 'radial-gradient(circle at 50% 40%, #14291e, #0b1711 74%)' }}>
        <Suspense fallback={null}>
          <BodyScan levels={levels} className="absolute inset-0 size-full touch-pan-y" />
        </Suspense>
      </div>
    )
  }
  return <Scene name="mover" props={props} label={`${name}, shown by a moving figure`} className={cn('h-72', className)} />
}
