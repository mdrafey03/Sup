import { CalendarCheck, ClipboardList, House, MessageCircle, ShieldCheck, TrendingUp, UserRound, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useClerk, useUser } from '@clerk/react'
import { Link, NavLink, Outlet, RouterProvider, createHashRouter } from 'react-router'
import { BRAND } from '@/brand'
import { Ambient } from '@/components/brand/Ambient'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/brand/ThemeToggle'
import { Accented, EmptyState, Panel } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { useLang, useT, type Lang } from '@/i18n'
import type { StringKey } from '@/i18n/strings'
import { coachingApi, coachingErrorMessage, useSession } from '@/lib/coaching-api'
import { ConfirmHost, confirmAction } from '@/components/shared/confirm'
import { toast } from 'sonner'
import { IntakePage } from './Intake'
import { CheckInPage as ClientCheckInPage, REPLY_SEEN } from './CheckIn'
import { MyPlanPage, usePlans } from './MyPlan'
import { ProgressPage } from './Progress'
import { PrivacyPage } from './Privacy'
import { TodayLog, flushLogQueue } from './TodayLog'
import { checkinDue, isoDay, parseDay, sessionFor } from '@/lib/checkin-summary'
import type { CheckinView, TrainingPlan } from '@/lib/coaching-api'
import { cn } from '@/lib/utils'

/**
 * The client app: phone-first, English or Hindi, and only ever the signed-in client's
 * own data. It does not load or touch the owner's personal Fit Track store. Step 1 is
 * the frame; logging arrives with the secure server (step 5).
 */

const NAV: { to: string; key: StringKey; icon: LucideIcon }[] = [
  { to: '/', key: 'nav.today', icon: House },
  { to: '/plan', key: 'nav.plan', icon: ClipboardList },
  { to: '/progress', key: 'progress.title', icon: TrendingUp },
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
      <h1 className="mt-2 font-display text-[44px] leading-[0.95] font-semibold tracking-[-0.04em]">
        <Accented text={children} />
      </h1>
    </header>
  )
}

/** The client's cover line: today's session from the coach's plan, then their name in italic. */
function CoverLine({ name, plan }: { name: string | undefined; plan: TrainingPlan | null }) {
  const t = useT()
  const [today] = useState(() => isoDay(new Date()))
  const session = sessionFor(plan, today)
  const title = session ? t('today.sessionDay', { name: session.name.trim() || t('today.title') }) : t('today.restDay')
  return (
    <header className="mb-5">
      <p className="eyebrow flex items-center gap-2">
        <span aria-hidden className="size-1.5 rounded-full bg-primary shadow-[0_0_10px_var(--volt)]" />
        {parseDay(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}
      </p>
      <h1 className="mt-3 font-display text-[48px] leading-[0.92] font-semibold tracking-[-0.045em]">
        {title},
        {name && <span className="serif-accent block text-[54px]">{name}.</span>}
      </h1>
      {plan && (
        <p className="mt-3 text-sm text-muted-foreground">
          {session ? t('today.planned', { n: String(session.exercises.length) }) : t('today.restLine')}
        </p>
      )}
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
  const { plans } = usePlans()
  const hasPlan = Boolean(plans?.training || plans?.nutrition)
  return (
    <>
      <CoverLine name={name} plan={(plans?.training?.data as TrainingPlan | undefined) ?? null} />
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
      <TodayBanners />
      {hasPlan ? <TodayLog /> : <EmptyState title={t('today.emptyTitle')} description={t('today.emptyBody')} />}
    </>
  )
}

/** Today's banners: "Coach Rafey replied" (until seen) and "check-in due" (until sent). */
function TodayBanners() {
  const t = useT()
  const schedule = useSession((s) => s.me?.schedule)
  const { plans } = usePlans()
  const [today] = useState(() => isoDay(new Date()))
  const [checkins, setCheckins] = useState<CheckinView[] | null>(null)
  useEffect(() => {
    let cancelled = false
    coachingApi
      .myCheckins()
      .then((list) => !cancelled && setCheckins(list))
      .catch(() => !cancelled && setCheckins([]))
    return () => {
      cancelled = true
    }
  }, [])
  const latestReply = Math.max(0, ...(checkins ?? []).map((c) => c.review?.reviewedAt ?? 0))
  const replied = latestReply > Number(localStorage.getItem(REPLY_SEEN) ?? 0)
  const anchor = schedule ? (schedule.monthlyAnchor ?? (plans?.training?.data as TrainingPlan | undefined)?.startDate ?? null) : null
  const due = schedule && checkins ? checkinDue(today, schedule.checkinDay, anchor) : null
  const sent = due && checkins?.some((c) => c.kind === due.kind && c.periodStart === due.periodStart)
  return (
    <>
      {replied && (
        <Link to="/check-in" className="mb-4 flex items-center gap-3 rounded-2xl border-2 border-primary/60 bg-primary/10 p-4">
          <MessageCircle className="size-6 shrink-0 text-primary" aria-hidden />
          <span className="font-display text-base font-extrabold">{t('review.banner')}</span>
        </Link>
      )}
      {due && !sent && (
        <Link to="/check-in" className="mb-4 flex items-center gap-3 rounded-2xl bg-brand-gradient p-4 text-primary-foreground glow">
          <CalendarCheck className="size-6 shrink-0" aria-hidden />
          <span className="font-display text-base font-extrabold">{t('checkin.due', { kind: t(due.kind === 'monthly' ? 'checkin.monthly' : 'checkin.weekly') })}</span>
        </Link>
      )}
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
        <DataPanel />
        <Link to="/privacy" className="text-center text-sm font-semibold text-primary hover:underline">
          {t('me.privacyNotice')}
        </Link>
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
/** Download everything, or ask the coach to delete it (Me page). */
function DataPanel() {
  const t = useT()
  const lang = useLang((s) => s.lang)
  const requested = useSession((s) => s.me?.deleteRequestedAt ?? null)
  const refresh = useSession((s) => s.refresh)
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      const blob = await coachingApi.exportMyData()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `fit-track-my-data-${isoDay(new Date())}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      toast.success(t('me.downloaded'))
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function askDelete() {
    const ok = await confirmAction({ title: t('me.deleteConfirm'), description: t('me.deleteBody'), confirmLabel: t('me.deleteAsk') })
    if (!ok) return
    try {
      await coachingApi.requestDelete()
      await refresh()
    } catch (error) {
      toast.error(coachingErrorMessage(error))
    }
  }

  const date = requested ? new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(requested)) : ''
  return (
    <Panel>
      <h2 className="font-display text-base font-extrabold">{t('me.dataTitle')}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{t('me.dataBody')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={download} disabled={busy}>
          {t('me.download')}
        </Button>
        {!requested && (
          <Button variant="outline" size="sm" onClick={askDelete}>
            {t('me.deleteAsk')}
          </Button>
        )}
      </div>
      {requested && <p className="mt-3 text-sm font-semibold">{t('me.deleteSent', { date })}</p>}
    </Panel>
  )
}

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
      { path: 'plan', element: <MyPlanPage /> },
      { path: 'log', element: <TodayPage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'check-in', element: <ClientCheckInPage /> },
      { path: 'me', element: <MePage /> },
      { path: 'intake', element: <IntakePage /> },
      { path: 'privacy', element: <PrivacyPage /> },
      { path: '*', element: <TodayPage /> },
    ],
  },
])

export function ClientApp() {
  useEffect(() => {
    void flushLogQueue()
  }, [])
  const router = (savedRouter ??= makeRouter())
  return (
    <>
      <RouterProvider router={router} />
      <ConfirmHost />
      <Toaster />
    </>
  )
}
