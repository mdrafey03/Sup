import { CalendarCheck, Check, ChevronLeft, ChevronRight, CircleAlert, CloudAlert, CloudCheck, CloudOff, LoaderCircle, Menu } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { UserButton } from '@clerk/react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { toast } from 'sonner'
import { Ambient } from '@/components/brand/Ambient'
import { BuddyHost } from '@/components/buddy/Buddy'
import { ViewSwitch } from '@/components/mode/ViewSwitch'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/brand/ThemeToggle'
import { EASE_OUT } from '@/components/motion/motion'
import { Button } from '@/components/ui/button'
import { useWhoopAutoSync } from '@/components/whoop/WhoopPanel'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { isoWeekNumber, shiftWeek, weekKeyOf, weekRangeLabel } from '@/lib/dates'
import { SYNC_TOAST_KEY, useSync } from '@/lib/sync/runtime'
import { cn } from '@/lib/utils'
import { useHub, useMember, useSelectedWeek } from '@/store/hub'
import { NAV_GROUPS, NAV_ITEMS, PRIMARY_MOBILE, SECONDARY_MOBILE } from './nav'

function Brand({ compact }: { compact?: boolean }) {
  return (
    <Link to="/" className={cn('group flex min-w-0 items-center', compact ? 'gap-2' : 'gap-3')} aria-label="Fit Track, home">
      <LogoMark className={cn('transition-transform duration-300 group-hover:-rotate-6', compact && 'size-9')} />
      {/* Logo, week switcher and controls need about 460px together, so phones show just the mark. */}
      <span className={cn('min-w-0 leading-none', compact && 'hidden min-[460px]:block')}>
        <Wordmark height={compact ? 18 : 22} />
        {!compact && (
          <span className="mt-1.5 block text-[11px] font-medium whitespace-nowrap text-muted-foreground">
            Performance Hub
          </span>
        )}
      </span>
    </Link>
  )
}

/** Saving on this device comes first; once that is done, the sync state shows. */
function SaveStatus() {
  const saveState = useHub((s) => s.saveState)
  const sync = useSync((s) => s.status)
  const spinner = <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
  const content =
    saveState !== 'saved'
      ? {
          saving: { icon: spinner, text: 'Saving', tone: '', hint: 'Saving on this device' },
          error: { icon: <CircleAlert className="size-3.5" aria-hidden />, text: 'Not saved', tone: 'text-destructive', hint: 'Could not save on this device' },
        }[saveState]
      : {
          off: { icon: <Check className="size-3.5" aria-hidden />, text: 'Saved', tone: 'text-primary', hint: 'Saved on this device' },
          syncing: { icon: spinner, text: 'Syncing', tone: 'text-primary', hint: 'Saved here, syncing to your other devices' },
          synced: { icon: <CloudCheck className="size-3.5" aria-hidden />, text: 'Synced', tone: 'text-success', hint: 'Saved and synced to your other devices' },
          offline: { icon: <CloudOff className="size-3.5" aria-hidden />, text: 'Offline', tone: 'text-warning', hint: "Saved on this device. It syncs when you're back online" },
          error: { icon: <CloudAlert className="size-3.5" aria-hidden />, text: 'Sync issue', tone: 'text-destructive', hint: 'Saved on this device, but sync had a problem. See Settings' },
        }[sync]
  return (
    <Link
      to="/settings"
      role="status"
      title={content.hint}
      aria-label={content.hint}
      className={cn(
        'inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent',
        content.tone,
      )}
    >
      {content.icon}
      <span className="hidden sm:inline">{content.text}</span>
    </Link>
  )
}

function WeekSwitcher() {
  const week = useSelectedWeek()
  const setWeek = useHub((s) => s.setWeek)
  const current = weekKeyOf()
  return (
    <div className="flex min-w-0 items-center gap-1">
      <Button variant="ghost" size="icon-sm" aria-label="Previous week" onClick={() => setWeek(shiftWeek(week, -1))}>
        <ChevronLeft aria-hidden />
      </Button>
      {/* On phones, tapping the label returns to this week; wider screens get a separate button. */}
      <button
        type="button"
        disabled={week === current}
        onClick={() => setWeek(current)}
        aria-label={week === current ? undefined : `Week ${isoWeekNumber(week)}, ${weekRangeLabel(week)}. Go to this week`}
        className="shrink-0 rounded-lg px-1 text-center leading-tight enabled:cursor-pointer disabled:cursor-default sm:pointer-events-none"
      >
        <span aria-live="polite" className="flex items-center justify-center gap-1 font-display text-base font-extrabold whitespace-nowrap">
          {week !== current && <CalendarCheck className="size-3.5 text-primary sm:hidden" aria-hidden />}
          Week {isoWeekNumber(week)}
        </span>
        <span className="block text-[11px] whitespace-nowrap text-muted-foreground">
          <span className="sm:hidden">{weekRangeLabel(week, { year: false })}</span>
          <span className="hidden sm:inline">{weekRangeLabel(week)}</span>
        </span>
      </button>
      <Button variant="ghost" size="icon-sm" aria-label="Next week" onClick={() => setWeek(shiftWeek(week, 1))}>
        <ChevronRight aria-hidden />
      </Button>
      {week !== current && (
        <Button variant="outline" size="sm" onClick={() => setWeek(current)} className="ml-1 hidden sm:inline-flex">
          <CalendarCheck aria-hidden />
          This week
        </Button>
      )}
    </div>
  )
}

function Sidebar() {
  const member = useMember()
  const initial = (member.name.trim()[0] ?? 'R').toUpperCase()
  return (
    <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 p-3 lg:block">
      <div className="glass-strong flex h-full flex-col rounded-3xl p-4">
        <div className="px-1 py-1">
          <Brand />
        </div>
        <ViewSwitch className="mt-5" />
        <nav aria-label="Main" className="mt-6 flex flex-1 flex-col gap-4 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.id} className="flex flex-col gap-0.5">
              <div className="px-3 pb-1 text-[10px] font-bold tracking-[0.16em] text-muted-foreground/80 uppercase">{group.label}</div>
          {NAV_ITEMS.filter((item) => item.group === group.id).map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors duration-200',
                  isActive ? 'text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active"
                      className="absolute inset-0 -z-10 rounded-xl bg-brand-gradient glow"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <Icon className="size-[18px] shrink-0" aria-hidden />
                  {label}
                </>
              )}
            </NavLink>
          ))}
            </div>
          ))}
        </nav>
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-accent/60 p-2.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-gradient font-display text-lg font-extrabold text-primary-foreground glow">
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{member.name}</div>
            <div className="text-[11px] leading-tight text-muted-foreground">Built for the runway</div>
          </div>
          <ThemeToggle />
        </div>
      </div>
    </aside>
  )
}

function MobileDock() {
  const [moreOpen, setMoreOpen] = useState(false)
  const { pathname } = useLocation()
  const inMore = SECONDARY_MOBILE.some((item) => item.to === pathname)

  const item = (active: boolean) =>
    cn(
      'relative flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors duration-200',
      active ? 'text-primary-foreground' : 'text-muted-foreground',
    )
  const pill = (
    <motion.span
      layoutId="dock-active"
      className="absolute inset-1 -z-10 rounded-xl bg-brand-gradient glow"
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
    />
  )

  return (
    <>
      <nav
        aria-label="Main"
        className="no-print glass-strong fixed inset-x-3 z-40 flex rounded-2xl p-1 lg:hidden"
        style={{ bottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        {PRIMARY_MOBILE.map(({ to, label, short, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => item(isActive)}>
            {({ isActive }) => (
              <>
                {isActive && pill}
                <Icon className="size-5" aria-hidden />
                {short ?? label}
              </>
            )}
          </NavLink>
        ))}
        <button type="button" className={item(inMore)} aria-haspopup="dialog" onClick={() => setMoreOpen(true)}>
          {inMore && pill}
          <Menu className="size-5" aria-hidden />
          More
        </button>
      </nav>
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="glass-strong rounded-t-3xl pb-[env(safe-area-inset-bottom)]">
          <SheetHeader>
            <Brand />
            <ViewSwitch className="mt-3" />
            <SheetTitle className="mt-3 font-display text-xl font-extrabold">More</SheetTitle>
            <SheetDescription className="sr-only">Other sections of the hub</SheetDescription>
          </SheetHeader>
          <nav aria-label="More sections" className="grid gap-1 px-4 pb-4">
            {SECONDARY_MOBILE.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold',
                    isActive ? 'bg-brand-gradient text-primary-foreground glow' : 'hover:bg-accent',
                  )
                }
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>
        </SheetContent>
      </Sheet>
    </>
  )
}

/** Feeds the pointer position to the card under it, for the spotlight glow. */
function useSpotlight() {
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const card = (event.target as Element | null)?.closest?.('.spotlight') as HTMLElement | null
      if (!card) return
      const box = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${event.clientX - box.left}px`)
      card.style.setProperty('--my', `${event.clientY - box.top}px`)
    }
    document.addEventListener('pointermove', onMove, { passive: true })
    return () => document.removeEventListener('pointermove', onMove)
  }, [])
}

export function AppShell() {
  const { pathname } = useLocation()
  useSpotlight()
  useWhoopAutoSync()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Linking a device reloads every tab; say what happened once the page is back.
  useEffect(() => {
    const message = sessionStorage.getItem(SYNC_TOAST_KEY)
    if (!message) return
    sessionStorage.removeItem(SYNC_TOAST_KEY)
    toast.success(message)
  }, [])

  return (
    <div className="print-reset relative flex min-h-dvh">
      <Ambient />
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
        className="no-print sr-only z-50 rounded-md bg-brand-gradient px-3 py-2 text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="print-reset flex min-w-0 flex-1 flex-col">
        <div className="no-print sticky top-0 z-30 px-3 pt-3">
          <div className="glass-strong mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 rounded-2xl px-3 md:px-4">
            <div className="lg:hidden">
              <Brand compact />
            </div>
            <WeekSwitcher />
            <div className="flex items-center gap-1">
              <SaveStatus />
              <ThemeToggle className="lg:hidden" />
              {/* Account menu (sign out) in the top bar on every screen size. */}
              <span className="flex pl-1">
                <UserButton />
              </span>
            </div>
          </div>
        </div>
        <main
          id="main"
          tabIndex={-1}
          className="print-reset mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-32 outline-none md:px-6 lg:pb-12"
        >
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: EASE_OUT }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
      <MobileDock />
      <BuddyHost />
    </div>
  )
}
