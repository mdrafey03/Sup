import { Play } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { BAR_KG, platesFor } from '@/lib/gear'
import { formatNumber } from '@/lib/metrics'
import { moveFor } from '@/lib/moves'
import { MUSCLES, musclesFor, type MuscleLevels } from '@/lib/muscles'
import { cn } from '@/lib/utils'

const BodyScan = lazy(() => import('@/components/today/BodyScan'))

const WORDS = {
  en: { plates: (side: string) => `Each side ${side} kg, on a ${BAR_KG} kg bar`, bar: `Just the ${BAR_KG} kg bar`, light: `Lighter than a ${BAR_KG} kg bar`, play: 'Play', pause: 'Pause' },
  hi: { plates: (side: string) => `हर तरफ़ ${side} किलो, रॉड ${BAR_KG} किलो की`, bar: `सिर्फ़ ${BAR_KG} किलो की रॉड`, light: `${BAR_KG} किलो की रॉड से हल्का`, play: 'चलाएँ', pause: 'रोकें' },
}

/** Which plates to pick up for a barbell exercise; null for anything else. */
export function plateText(name: string, kg: number | null, lang: 'en' | 'hi' = 'en'): string | null {
  if (!kg || !moveFor(name)?.bar) return null
  if (kg < BAR_KG) return WORDS[lang].light
  const { side, total } = platesFor(kg)
  if (!side.length) return WORDS[lang].bar
  return WORDS[lang].plates(side.map((p) => formatNumber(p, 2)).join(' + ')) + (total !== kg ? ` (${formatNumber(total, 2)} kg)` : '')
}

/** Whether there's anything to show for this exercise. */
export const canShow = (name: string) => moveFor(name) !== null || musclesFor(name).primary.length > 0

/** The exercise being done, start to finish, over and over. For a name we don't know, the muscles it works. */
export function MoveStage({ name, lang = 'en', className }: { name: string; lang?: 'en' | 'hi'; className?: string }) {
  const move = moveFor(name)
  const [broken, setBroken] = useState('')
  if (move && broken !== move.id) return <Clip key={move.id} id={move.id} name={name} lang={lang} className={className} onBroken={() => setBroken(move.id)} />
  if (!musclesFor(name).primary.length) return null
  return <MuscleView name={name} className={className} />
}

function Clip({ id, name, lang, className, onBroken }: { id: string; name: string; lang: 'en' | 'hi'; className?: string; onBroken: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const still = useReducedMotion()
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    // A phone saving battery may refuse; the play button is there for that.
    if (!still) video.current?.play().catch(() => {})
  }, [still])
  const toggle = () => (video.current?.paused ? void video.current.play().catch(() => {}) : video.current?.pause())
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`${name}. ${playing ? WORDS[lang].pause : WORDS[lang].play}`}
      className={cn('relative block h-72 w-full cursor-pointer overflow-hidden rounded-2xl bg-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#16241c]', className)}
    >
      <video
        ref={video}
        src={`${import.meta.env.BASE_URL}moves/${id}.mp4`}
        muted
        loop
        playsInline
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={onBroken}
        className="size-full object-contain p-2 brightness-[1.03]"
      />
      {!playing && (
        <span className="absolute right-3 bottom-3 grid size-11 place-items-center rounded-full bg-[#16241c] text-white">
          <Play className="size-5 fill-current" aria-hidden />
        </span>
      )}
    </button>
  )
}

function MuscleView({ name, className }: { name: string; className?: string }) {
  const levels = useMemo(() => {
    const { primary, secondary } = musclesFor(name)
    return Object.fromEntries(MUSCLES.map((m) => [m, primary.includes(m) ? 2 : secondary.includes(m) ? 1 : 0])) as MuscleLevels
  }, [name])
  return (
    <div className={cn('relative h-72 overflow-hidden rounded-2xl', className)} style={{ background: 'radial-gradient(circle at 50% 40%, #14291e, #0b1711 74%)' }}>
      <Suspense fallback={null}>
        <BodyScan levels={levels} className="absolute inset-0 size-full touch-pan-y" />
      </Suspense>
    </div>
  )
}
