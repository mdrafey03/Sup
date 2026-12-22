import { motion, useReducedMotion } from 'motion/react'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatNumber } from '@/lib/metrics'
import { cn } from '@/lib/utils'

export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1]

/** Fades and lifts content in as it scrolls into view, with an optional stagger. */
export function Reveal({
  children,
  index = 0,
  className,
}: {
  children: ReactNode
  index?: number
  className?: string
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.5, delay: Math.min(index, 8) * 0.05, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  )
}

/** A number written as text: digits, grouping commas and a decimal point only. */
export const isPlainNumber = (text: string) => /^-?\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$|^-?\d+(\.\d+)?$/.test(text.trim())

/**
 * Odometer: each digit rolls up in its own window, the right-hand digit first, like a
 * tally counter. When the value changes only the digits that differ roll. Screen readers
 * get the plain number; with reduced motion the number is just shown.
 */
export function RollingNumber({ text, className }: { text: string; className?: string }) {
  const reduced = useReducedMotion()
  const [rolled, setRolled] = useState(false)
  useEffect(() => {
    // One frame at zero, then roll to the value.
    const id = requestAnimationFrame(() => setRolled(true))
    return () => cancelAnimationFrame(id)
  }, [])
  if (reduced) return <span className={className}>{text}</span>
  const chars = [...text]
  return (
    <span className={cn('relative inline-flex tabular-nums', className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex">
        {chars.map((ch, i) =>
          /\d/.test(ch) ? (
            <span key={`${chars.length}-${i}`} className="inline-block h-[1em] overflow-hidden leading-none">
              <span
                className="flex flex-col"
                style={{
                  // Ten digits twice, so the first roll always travels a full turn.
                  transform: `translateY(-${rolled ? 10 + Number(ch) : 0}em)`,
                  transition: `transform ${820 + (chars.length - i) * 70}ms cubic-bezier(0.16, 1, 0.3, 1)`,
                }}
              >
                {Array.from({ length: 20 }, (_, d) => (
                  <span key={d} className="block h-[1em] leading-none">
                    {d % 10}
                  </span>
                ))}
              </span>
            </span>
          ) : (
            <span key={`${chars.length}-${i}`} className="inline-block leading-none">
              {ch}
            </span>
          ),
        )}
      </span>
    </span>
  )
}

/** Shrinks its text to fit the width it is given (phones), never above its own size. */
export function FitLine({ children, className, min = 0.5 }: { children: ReactNode; className?: string; min?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      el.style.fontSize = ''
      const base = parseFloat(getComputedStyle(el).fontSize)
      const ratio = el.clientWidth / el.scrollWidth
      if (ratio < 1) el.style.fontSize = `${Math.max(min, ratio * 0.98) * base}px`
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  })
  return (
    <div ref={ref} className={cn('overflow-hidden whitespace-nowrap', className)}>
      {children}
    </div>
  )
}

/** Rolls up to a number (odometer). Shows the final value at once when motion is reduced. */
export function CountUp({
  value,
  format = (n: number) => formatNumber(n, 0),
}: {
  value: number
  format?: (n: number) => string
  duration?: number
}) {
  return <RollingNumber text={format(value)} />
}
