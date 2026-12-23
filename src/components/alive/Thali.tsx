import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { served, type Served } from '@/lib/foods'
import { cn } from '@/lib/utils'

const src = (photo: string) => `${import.meta.env.BASE_URL}food/${photo}.webp`

/** How big each dish is on the thali, and how far from the middle, for each number of dishes. */
function places(n: number): { size: number; spots: [number, number][] } {
  const ring = (count: number, r: number, from = -90) =>
    Array.from({ length: count }, (_, i): [number, number] => {
      const a = ((from + (360 / count) * i) * Math.PI) / 180
      return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]
    })
  if (n <= 1) return { size: 60, spots: [[50, 50]] }
  if (n === 2) return { size: 41, spots: ring(2, 21, 180) }
  if (n === 3) return { size: 38, spots: ring(3, 22) }
  if (n === 4) return { size: 35, spots: ring(4, 25, -135) }
  if (n === 5) return { size: 31, spots: ring(5, 27) }
  return { size: n < 8 ? 28 : 24, spots: [[50, 50], ...ring(n - 1, n < 8 ? 28.5 : 30)] }
}
const MOST = 9

/** The meal in real photos: food drops onto a steel thali as it's typed, drinks stand beside it. */
export function Thali({ text, label, className }: { text: string; label: string; className?: string }) {
  const { food, drinks } = useMemo(() => {
    const all = served(text)
    return { food: all.filter((s) => !s.drink).slice(0, MOST), drinks: all.filter((s) => s.drink).slice(0, 3) }
  }, [text])
  const { size, spots } = places(food.length)
  return (
    <div
      role="img"
      aria-label={label}
      className={cn('relative flex items-center justify-center overflow-hidden rounded-2xl p-3', className)}
      style={{ background: 'radial-gradient(circle at 50% 35%, #1d3a2b, #0b1711 78%)' }}
    >
      <div className="relative aspect-square h-full max-w-full min-w-0 shrink">
        <img src={src('thali')} alt="" className="size-full object-contain drop-shadow-[0_14px_18px_rgb(0_0_0/0.55)]" />
        <AnimatePresence>
          {food.map((s, i) => (
            <Dish key={s.photo + (s.photo === 'other' ? s.name : '')} item={s} x={spots[i][0]} y={spots[i][1]} size={size} />
          ))}
        </AnimatePresence>
      </div>
      {drinks.length > 0 && (
        <div className="relative z-10 -ml-3 flex h-full shrink-0 flex-col justify-end gap-1">
          <AnimatePresence>
            {drinks.map((s) => (
              <Drink key={s.photo} photo={s.photo} height={drinks.length === 1 ? 58 : drinks.length === 2 ? 46 : 31} />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

/** Falls once its photo has loaded, so the landing is never missed. */
function useDrop() {
  const still = useReducedMotion()
  const [ready, setReady] = useState(false)
  return {
    onLoad: () => setReady(true),
    initial: still ? { opacity: 0, y: 0, scale: 1 } : { opacity: 0, y: -170, scale: 1.25 },
    animate: ready ? { opacity: 1, y: 0, scale: 1 } : undefined,
    exit: { opacity: 0, scale: 0.8 },
    transition: { y: { type: 'spring' as const, stiffness: 260, damping: 19 }, scale: { type: 'spring' as const, stiffness: 260, damping: 17 }, opacity: { duration: 0.15 } },
  }
}

function Dish({ item, x, y, size }: { item: Served; x: number; y: number; size: number }) {
  const { onLoad, ...drop } = useDrop()
  return (
    <div className="absolute transition-[left,top,width,height] duration-300 ease-out" style={{ left: `${x - size / 2}%`, top: `${y - size / 2}%`, width: `${size}%`, height: `${size}%` }}>
      <motion.div {...drop} className="relative size-full">
        <img src={src(item.photo)} alt="" onLoad={onLoad} className="size-full object-contain drop-shadow-[0_5px_6px_rgb(0_0_0/0.45)]" />
        {item.photo === 'other' && (
          // No photo of this food: its own name in an empty katori, never a picture of something else.
          <span className="absolute inset-[12%] grid place-items-center text-center text-[11px] leading-tight font-semibold text-[#16241c]">
            <span className="line-clamp-3 max-w-full break-words">{item.name}</span>
          </span>
        )}
      </motion.div>
    </div>
  )
}

function Drink({ photo, height }: { photo: string; height: number }) {
  const { onLoad, ...drop } = useDrop()
  return (
    <motion.div {...drop} style={{ height: `${height}%` }} className="flex justify-center">
      <img src={src(photo)} alt="" onLoad={onLoad} className="h-full w-auto max-w-20 md:max-w-24 object-contain object-bottom drop-shadow-[0_8px_8px_rgb(0_0_0/0.5)]" />
    </motion.div>
  )
}
