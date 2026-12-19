import { BedDouble, CalendarCheck, Camera, ClipboardList, Droplets, Dumbbell, House, PenLine, Scale, ShieldCheck, UserRound, Utensils, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useClerk, useUser } from '@clerk/react'
import { Link, NavLink, Outlet, RouterProvider, createHashRouter } from 'react-router'
import { BRAND } from '@/brand'
import { Ambient } from '@/components/brand/Ambient'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/brand/ThemeToggle'
import { EmptyState, Panel } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { useLang, useT, type Lang } from '@/i18n'
import type { StringKey } from '@/i18n/strings'
import { coachingApi, coachingErrorMessage, useSession } from '@/lib/coaching-api'
import { ConfirmHost, confirmAction } from '@/components/shared/confirm'
import { toast } from 'sonner'
import { IntakePage } from './Intake'
import { cn } from '@/lib/utils'

/**
 * The client app: phone-first, English or Hindi, and only ever the signed-in client's
 * own data. It does not load or touch the owner's personal Fit Track store. Step 1 is
 * the frame; logging arrives with the secure server (step 5).
 */

const NAV: { to: string; key: StringKey; icon: LucideIcon }[] = [
  { to: '/', key: 'nav.today', icon: House },
  { to: '/plan', key: 'nav.plan', icon: ClipboardList },
  { to: '/log', key: 'nav.log', icon: PenLine },
  { to: '/check-in', key: 'nav.checkin', icon: CalendarCheck },
  { to: '/me', key: 'nav.me', icon: UserRound },
]

function LangSwitch() {
  const lang = useLang((s) => s.lang)
  const setLang = useLang((s) => s.setLang)
  const t = useT()
  return (
    <div role="group" aria-label={t('lang.label')} className="glass inline-flex rounded-xl p-1">
      {(['en', 'hi'] as Lang[]).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={cn(
            'min-h-9 rounded-lg px-3 text-sm font-bold transition-colors',
            lang === l ? 'bg-brand-gradient text-primary-foreground glow' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {l === 'en' ? 'EN' : 'हिं'}
        </button>
      ))}
    </div>
  )
}

function firstName(user: ReturnType<typeof useUser>['user']) {
  return user?.firstName?.trim() || user?.primaryEmailAddress?.emailAddress.split('@')[0] || ''
}

function Shell() {
  const t = useT()
  return (
    <div className="relative flex min-h-dvh flex-col">
      <Ambient />
      <div className="sticky top-0 z-30 px-3 pt-3">
        <div className="glass-strong mx-auto flex h-16 max-w-3xl items-center justify-between gap-2 rounded-2xl px-3">
          <span className="flex min-w-0 items-center gap-2.5">
            <LogoMark className="size-9" />
            <span className="min-w-0 leading-none">
              <Wordmark height={17} />
              <span className="mt-1 block truncate text-[11px] font-medium text-muted-foreground">{t('common.with')}</span>
            </span>
          </span>
          <span className="flex items-center gap-1.5">
            <LangSwitch />
            <ThemeToggle />
          </span>
        </div>
      </div>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-32 outline-none">
        <Outlet />
      </main>
      <nav
        aria-label="Main"
        className="glass-strong fixed inset-x-3 z-40 mx-auto flex max-w-3xl rounded-2xl p-1"
        style={{ bottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        {NAV.map(({ to, key, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold',
                isActive ? 'text-primary-foreground' : 'text-muted-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span layoutId="client-dock" className="absolute inset-1 -z-10 rounded-xl bg-brand-gradient glow" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
                )}
                <Icon className="size-5" aria-hidden />
                {t(key)}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

function Title({ children, eyebrow }: { children: string; eyebrow?: string }) {
  return (
    <header className="mb-5">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 className="mt-1 font-display text-4xl leading-none font-black tracking-tight">
        <span className="text-gradient">{children}</span>
      </h1>
    </header>
  )
}

function TodayPage() {
  const t = useT()
  const { user } = useUser()
  // The name the coach typed in the invite, first word; Clerk sign-up does not ask for one.
  const invited = useSession((s) => s.me?.name?.trim().split(/\s+/)[0])
  const name = invited || firstName(user)
  const intakeDone = useSession((s) => s.me?.intakeDone)
  return (
    <>
      <Title eyebrow={name ? t('today.greeting', { name }) : undefined}>{t('today.title')}</Title>
      {intakeDone ? (
        <p className="mb-4 text-sm text-muted-foreground">
          {t('intake.done')}{' '}
          <Link to="/intake" className="font-semibold text-primary underline-offset-2 hover:underline">
            {t('intake.title')}
          </Link>
        </p>
      ) : (
        <Link to="/intake" className="glass mb-4 flex items-center gap-3 rounded-2xl border border-primary/40 p-4">
          <ClipboardList className="size-6 shrink-0 text-primary" aria-hidden />
          <span>
            <span className="block font-display text-base font-extrabold">{t('intake.cta')}</span>
            <span className="block text-sm text-muted-foreground">{t('intake.ctaBody')}</span>
          </span>
        </Link>
      )}
      <EmptyState title={t('today.emptyTitle')} description={t('today.emptyBody')} />
    </>
  )
}

function PlanPage() {
  const t = useT()
  return (
    <>
      <Title>{t('plan.title')}</Title>
      <EmptyState title={t('plan.emptyTitle')} description={t('plan.emptyBody')} />
    </>
  )
}

const LOG_ITEMS: { icon: LucideIcon; title: StringKey; hint: StringKey; color: string }[] = [
  { icon: Utensils, title: 'log.food', hint: 'log.foodHint', color: 'var(--fuel)' },
  { icon: Dumbbell, title: 'log.training', hint: 'log.trainingHint', color: 'var(--train)' },
  { icon: Droplets, title: 'log.water', hint: 'log.waterHint', color: 'var(--cardio)' },
  { icon: BedDouble, title: 'log.sleep', hint: 'log.sleepHint', color: 'var(--cardio)' },
  { icon: Scale, title: 'log.weight', hint: 'log.weightHint', color: 'var(--body)' },
  { icon: Camera, title: 'log.photos', hint: 'log.photosHint', color: 'var(--body)' },
]

function LogPage() {
  const t = useT()
  return (
    <>
      <Title>{t('log.title')}</Title>
      <p className="-mt-3 mb-4 text-sm text-muted-foreground">{t('log.intro')}</p>
      <div className="grid grid-cols-2 gap-3">
        {LOG_ITEMS.map(({ icon: Icon, title, hint, color }) => (
          <div key={title} className="glass flex flex-col gap-2 rounded-2xl p-4 opacity-80">
            <Icon className="size-6" style={{ color }} aria-hidden />
            <span className="font-display text-base font-extrabold">{t(title)}</span>
            <span className="text-xs text-muted-foreground">{t(hint)}</span>
            <span className="mt-1 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">{t('common.soon')}</span>
          </div>
        ))}
      </div>
    </>
  )
}

function CheckInPage() {
  const t = useT()
  return (
    <>
      <Title>{t('checkin.title')}</Title>
      <EmptyState title={t('checkin.emptyTitle')} description={t('checkin.emptyBody')} />
    </>
  )
}

function MePage() {
  const t = useT()
  const { signOut } = useClerk()
  const { user } = useUser()
  const coach = useSession((s) => s.me?.coach?.name)
  return (
    <>
      <Title>{t('me.title')}</Title>
      {user?.primaryEmailAddress && <p className="-mt-3 mb-4 text-sm font-semibold break-all text-muted-foreground">{user.primaryEmailAddress.emailAddress}</p>}
      <div className="grid gap-3">
        <Panel className="flex gap-3">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <div>
            <h2 className="font-display text-base font-extrabold">{t('me.privacyTitle')}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{t('me.privacyBody')}</p>
          </div>
        </Panel>
        <ConsentPanel />
        <Panel>
          <h2 className="font-display text-base font-extrabold">{t('me.dataTitle')}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{t('me.dataBody')}</p>
          <p className="mt-2 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">{t('common.soon')}</p>
        </Panel>
        <Panel className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold">{t('lang.label')}</span>
          <LangSwitch />
        </Panel>
        <Button variant="outline" size="lg" onClick={() => void signOut()}>
          {t('me.signOut')}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          {BRAND.appName} · {coach ?? BRAND.coachName}
        </p>
      </div>
    </>
  )
}

/** What they agreed to, and the one-tap way to take it back (DPDP: as easy as giving it). */
function ConsentPanel() {
  const t = useT()
  const consent = useSession((s) => s.me?.consent)
  const refresh = useSession((s) => s.refresh)
  if (!consent) return null
  async function withdraw() {
    const ok = await confirmAction({ title: t('consent.withdrawConfirm'), description: t('consent.withdrawBody'), confirmLabel: t('consent.withdraw') })
    if (!ok) return
    try {
      await coachingApi.withdrawConsent()
      await refresh()
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    }
  }
  return (
    <Panel>
      <p className="text-sm">{t('consent.given', { photos: consent.photos ? t('common.yes') : t('common.no') })}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{t('consent.version', { version: consent.version })}</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={withdraw}>
        {t('consent.withdraw')}
      </Button>
    </Panel>
  )
}

// Made on first open and kept, so switching back and forth is instant.
let savedRouter: ReturnType<typeof makeRouter> | null = null
const makeRouter = () =>
  createHashRouter([
  {
    element: <Shell />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'plan', element: <PlanPage /> },
      { path: 'log', element: <LogPage /> },
      { path: 'check-in', element: <CheckInPage /> },
      { path: 'me', element: <MePage /> },
      { path: 'intake', element: <IntakePage /> },
      { path: '*', element: <TodayPage /> },
    ],
  },
])

export function ClientApp() {
  const router = (savedRouter ??= makeRouter())
  return (
    <>
      <RouterProvider router={router} />
      <ConfirmHost />
      <Toaster />
    </>
  )
}
