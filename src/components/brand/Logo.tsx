import markUrl from '@/assets/logo-mark.png'
import wordmarkUrl from '@/assets/logo-wordmark.png'
import { cn } from '@/lib/utils'

/** The mark: a lime pulse line on a dark tile. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('grid size-10 shrink-0 place-items-center rounded-[11px] border border-border bg-[var(--panel-2)]', className)}
    >
      <svg viewBox="0 0 24 24" className="size-[58%]" fill="none" stroke="var(--volt)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12h4l3-8 4 16 3-8h6" />
      </svg>
    </span>
  )
}

/** The name, set in the app's own type. `height` keeps older call sites sized as before. */
export function Wordmark({ height = 22, className }: { height?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label="Fit Track"
      className={cn('inline-block font-semibold whitespace-nowrap text-foreground', className)}
      style={{ fontSize: Math.round(height * 0.68), letterSpacing: '0.14em', lineHeight: `${height}px` }}
    >
      FIT TRACK
    </span>
  )
}

// Kept for places that still need an image (e.g. report exports).
export { markUrl, wordmarkUrl }
