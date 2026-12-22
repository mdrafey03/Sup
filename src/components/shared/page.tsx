import type { ReactNode } from 'react'
import { LogoMark } from '@/components/brand/Logo'
import { FitLine, RollingNumber, isPlainNumber } from '@/components/motion/motion'
import { cn } from '@/lib/utils'

/** "Strength progression" → Strength *progression*: the last word in the italic accent. */
export function Accented({ text }: { text: string }) {
  const at = text.trimEnd().lastIndexOf(' ')
  if (at < 1) return <>{text}</>
  return (
    <>
      {text.slice(0, at + 1)}
      <span className="serif-accent">{text.slice(at + 1)}</span>
    </>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className="mb-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <p className="eyebrow inline-flex items-center gap-2">
          <span aria-hidden className="size-1.5 rounded-full bg-primary shadow-[0_0_10px_var(--volt)]" />
          {eyebrow}
        </p>
        <h1 className="mt-3 font-display text-4xl leading-[1.02] font-semibold tracking-[-0.04em] md:text-6xl">
          <Accented text={title} />
        </h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function SectionHeading({
  title,
  description,
  actions,
  className,
}: {
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('mb-3 flex flex-wrap items-end justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="font-display text-xl leading-tight font-medium tracking-[-0.02em] md:text-2xl">
          <Accented text={title} />
        </h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({
  className,
  children,
  ...rest
}: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('glass spotlight rounded-2xl p-4 md:p-5', className)} {...rest}>
      {children}
    </div>
  )
}

export function StatTile({
  label,
  value,
  note,
  className,
}: {
  label: string
  value: ReactNode
  note?: string
  className?: string
}) {
  return (
    <div className={cn('glass spotlight lift rounded-2xl p-4', className)}>
      <div className="label-mono">{label}</div>
      <FitLine className="mt-3 font-display text-4xl leading-none font-medium tracking-[-0.03em] tabular-nums">
        {typeof value === 'string' && isPlainNumber(value) ? <RollingNumber text={value} /> : typeof value === 'number' ? <RollingNumber text={String(value)} /> : value}
      </FitLine>
      {note && <div className="mt-2 text-xs text-muted-foreground">{note}</div>}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="glass flex flex-col items-center rounded-2xl border-dashed px-6 py-9 text-center">
      <LogoMark size={56} className="mb-4" />
      <p className="font-display text-lg font-medium">{title}</p>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}
