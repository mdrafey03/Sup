import logoUrl from '@/assets/kairix-logo-on-dark.svg'
import logoLightUrl from '@/assets/kairix-logo.svg'
import stackedUrl from '@/assets/kairix-logo-stacked-on-dark.svg'
import symbolUrl from '@/assets/kairix-symbol-on-dark.svg'
import symbolLightUrl from '@/assets/kairix-symbol.svg'
import { cn } from '@/lib/utils'

/**
 * The KAIRIX logo, from the brand kit (kairix-site/brand/out). Always the supplied
 * artwork at its own proportions: never stretched, recoloured or set on a busy background.
 */

/** Width ÷ height of each artwork, from its viewBox. */
const LOGO_RATIO = 550.19 / 123.73
const STACKED_RATIO = 401.86 / 307.21

/** The symbol alone: the K. Square. */
export function LogoMark({ className, size }: { className?: string; size?: number }) {
  return (
    <img
      src={symbolUrl}
      alt=""
      width={size ?? 40}
      height={size ?? 40}
      draggable={false}
      className={cn('size-10 shrink-0 object-contain select-none', className)}
      style={size ? { width: size, height: size } : undefined}
    />
  )
}

/** Symbol and KAIRIX side by side: headers, navigation, reports. At least 36 px tall. */
export function Logo({ height = 36, className, light }: { height?: number; className?: string; light?: boolean }) {
  const width = Math.round(height * LOGO_RATIO)
  return (
    <img
      src={light ? logoLightUrl : logoUrl}
      alt="KAIRIX"
      width={width}
      height={height}
      draggable={false}
      className={cn('shrink-0 object-contain select-none', className)}
      style={{ height, width }}
    />
  )
}

/** Symbol over the wordmark and tagline: launch screen, welcome, empty states. */
export function LogoStacked({ width = 200, className }: { width?: number | string; className?: string }) {
  return (
    <img
      src={stackedUrl}
      alt="KAIRIX. Your moment. Earned."
      draggable={false}
      className={cn('h-auto object-contain select-none', className)}
      style={{ width, aspectRatio: `${STACKED_RATIO}` }}
    />
  )
}

/** The old lettering's name, kept so any older call site still shows the full logo. */
export const Wordmark = ({ height = 36, className }: { height?: number; className?: string }) => (
  <Logo height={Math.max(height, 36)} className={className} />
)

export const TAGLINE = 'Your moment. Earned.'

export { logoUrl, logoLightUrl, stackedUrl, symbolUrl, symbolLightUrl }
