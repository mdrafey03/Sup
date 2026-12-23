import { useId } from 'react'

const OUTLINE = 'M10 8H52C52 26 34 36 33 46C34 56 52 66 52 84H10C10 66 28 56 29 46C28 36 10 26 10 8Z'

/** A small flat hourglass: sand left on top (0 to 1). Used by the rest timer and the coach's wall. */
export function MiniGlass({ level, color = 'var(--volt)', className }: { level: number; color?: string; className?: string }) {
  const id = useId()
  const p = Math.max(0, Math.min(1, level))
  const top = 36 * p
  const heap = (1 - p) * 30
  return (
    <svg viewBox="0 0 62 92" className={className} aria-hidden>
      <defs>
        <clipPath id={id}>
          <path d={OUTLINE} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="62" height="92" fill="rgb(255 255 255 / 0.06)" />
        <rect y={45 - top} width="62" height={top} fill={color} style={{ transition: 'all 400ms linear' }} />
        <path d={`M0 92V${92 - heap}Q31 ${84 - heap * 1.5} 62 ${92 - heap}V92Z`} fill={color} opacity="0.45" />
      </g>
      <path d={OUTLINE} fill="none" stroke="var(--foreground)" strokeOpacity="0.45" strokeWidth="1.5" />
      <path d="M6 6H56M6 86H56" stroke="var(--foreground)" strokeOpacity="0.85" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  )
}
