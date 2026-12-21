import { CalendarCheck, ClipboardList, LayoutGrid, UserPlus, Workflow, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { UserButton } from '@clerk/react'
import { Link, NavLink, Outlet, RouterProvider, createHashRouter } from 'react-router'
import { BRAND } from '@/brand'
import { Ambient } from '@/components/brand/Ambient'
import { LogoMark, Wordmark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/brand/ThemeToggle'
import { ViewSwitch } from '@/components/mode/ViewSwitch'
import { EmptyState, PageHeader, Panel, StatTile } from '@/components/shared/page'
import { ConfirmHost } from '@/components/shared/confirm'
import { Button, buttonVariants } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { COACHING } from '@/lib/coaching-api'
import { cn } from '@/lib/utils'
import { LiveClients } from './LiveClients'
import { FileView } from './FileView'
import { LivePipeline } from './Pipeline'
import { ClientBoard } from './Board'
import { ReviewQueue, ReviewScreen } from './Reviews'

/**
 * The coaching side, for the owner only. Step 1 is the frame: pages, navigation and
 * what each page will hold. Client data arrives with the secure server (step 2 onward)
 * and never touches the owner's personal Fit Track data.
 */

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Clients', icon: LayoutGrid },
  { to: '/pipeline', label: 'Pipeline', icon: Workflow },
  { to: '/plans', label: 'Plans', icon: ClipboardList },
  { to: '/reviews', label: 'Reviews', icon: CalendarCheck },
]

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <LogoMark />
      <span className="leading-none">
        <Wordmark height={22} />
        <span className="mt-1.5 block text-[11px] font-medium text-muted-foreground">Coach · {BRAND.coachFirstName}</span>
      </span>
    </div>
  )
}

function navClass(active: boolean) {
  return cn(
    'relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors duration-200',
    active ? 'text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
  )
}

function Shell() {
  return (
    <div className="relative flex min-h-dvh">
      <Ambient />
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 p-3 lg:block">
        <div className="glass-strong flex h-full flex-col rounded-3xl p-4">
          <Brand />
          <ViewSwitch className="mt-5" />
          <nav aria-label="Coach" className="mt-6 flex flex-1 flex-col gap-0.5">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => navClass(isActive)}>
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="coach-nav"
                        className="absolute inset-0 -z-10 rounded-xl bg-brand-gradient glow"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )}
                    <Icon className="size-[18px]" aria-hidden />
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center justify-between">
            <ThemeToggle />
            <UserButton />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 px-3 pt-3 lg:hidden">
          <div className="glass-strong flex h-16 items-center justify-between gap-2 rounded-2xl px-3">
            <LogoMark className="size-9" />
            <ViewSwitch />
            <span className="flex items-center gap-1">
              <ThemeToggle />
              <UserButton />
            </span>
          </div>
        </div>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-32 outline-none md:px-6 lg:pb-12">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Coach"
        className="glass-strong fixed inset-x-3 z-40 flex rounded-2xl p-1 lg:hidden"
        style={{ bottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        {NAV.map(({ to, label, icon: Icon }) => (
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
                  <motion.span layoutId="coach-dock" className="absolute inset-1 -z-10 rounded-xl bg-brand-gradient glow" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
                )}
                <Icon className="size-5" aria-hidden />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

/** What a page will hold, and which build step brings it. */
function Coming({ step, items }: { step: number; items: string[] }) {
  return (
    <Panel className="mt-4">
      <p className="text-xs font-bold tracking-wider text-muted-foreground uppercase">Arrives in step {step}</p>
      <ul className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
        {items.map((i) => (
          <li key={i} className="flex gap-2">
            <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
            {i}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function ClientsPage() {
  if (COACHING)
    return (
      <>
        <PageHeader eyebrow="Coach" title="Clients" description="Who logged today, who went quiet, and what needs you. Each client sees only their own data." />
        <ClientBoard />
        <div className="mt-8">
          <LiveClients />
        </div>
      </>
    )
  return (
    <>
      <PageHeader
        eyebrow="Coach"
        title="Clients"
        description="Who logged today, who went quiet, and whose check-in is due, at a glance."
        actions={
          <Button disabled title="Invites arrive with secure client accounts (step 2)">
            <UserPlus aria-hidden />
            Invite client
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Active clients" value="0" />
        <StatTile label="Logged today" value="0" note="of active clients" />
        <StatTile label="Quiet 2+ days" value="0" note="needs a nudge" />
        <StatTile label="Check-ins due" value="0" note="this week" />
      </div>
      <div className="mt-6">
        <EmptyState
          title="No clients yet"
          description="Invite your first client once secure client accounts are switched on. Each client gets their own email and password and sees only their own data."
        />
      </div>
      <Coming
        step={6}
        items={[
          'One card per client: green logged today, amber nothing yet, red quiet 2+ days',
          'Load spikes and weight-trend flags from their logs',
          'Tap a client: Today · Week · Photos · Plan · Notes',
          'Weekly feedback they see in their app',
        ]}
      />
    </>
  )
}

const STAGES: { name: string; hint: string }[] = [
  { name: 'Enquiry', hint: 'Interested, not yet spoken' },
  { name: 'Counseling', hint: '30–45 min call, intake form' },
  { name: 'Payment', hint: 'Fee recorded' },
  { name: 'Fitness test', hint: 'Baseline results' },
  { name: 'Active', hint: 'Plan live, logging daily' },
]

function PipelinePage() {
  if (COACHING)
    return (
      <>
        <PageHeader eyebrow="Coach" title="Pipeline" description="Every client's stage, from first enquiry to active coaching." />
        <LivePipeline />
      </>
    )
  return (
    <>
      <PageHeader eyebrow="Coach" title="Pipeline" description="Every client's stage, from first enquiry to active coaching." />
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
        {STAGES.map((s, i) => (
          <div key={s.name} className="glass w-56 shrink-0 rounded-2xl p-3">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-sm font-extrabold">
                {i + 1}. {s.name}
              </span>
              <span className="text-xs font-bold text-muted-foreground tabular-nums">0</span>
            </div>
            <p className="text-xs text-muted-foreground">{s.hint}</p>
            <div className="mt-3 rounded-xl border border-dashed border-border px-2 py-6 text-center text-xs text-muted-foreground">No one here</div>
          </div>
        ))}
      </div>
      <Coming
        step={3}
        items={[
          'Move a client between stages, with a date and note',
          'Intake form and counseling notes, kept encrypted',
          'PAR-Q+ health screen: flags "get doctor clearance" first',
          'Payment record: amount, date, UPI reference',
          'Consent recorded before any health data is collected',
          'Paused and Ended stages for breaks and finished clients',
        ]}
      />
    </>
  )
}

function PlansPage() {
  if (COACHING)
    return (
      <>
        <PageHeader eyebrow="Coach" title="Plans" description="Each client's training and nutrition plan is built in their file, so it fits their intake and test results." />
        <EmptyState
          title="Build plans inside a client's file"
          description="Open a client from Clients or Pipeline, then use the Training and Nutrition tabs. Save any plan as a template there to reuse it for the next client."
          action={
            <Link to="/pipeline" className={buttonVariants()}>
              Open Pipeline
            </Link>
          }
        />
      </>
    )
  return (
    <>
      <PageHeader eyebrow="Coach" title="Plans" description="Build each client's training and nutrition plan; they see it in their app." />
      <EmptyState title="No plans yet" description="Plans are built per client, after their counseling call and fitness test." />
      <Coming
        step={4}
        items={[
          'Training: days, exercises, sets × reps, notes',
          'Nutrition: calories and macros suggested from their weight',
          'Meals and swaps they can choose from',
          'Versions, so you can see what changed and when',
        ]}
      />
    </>
  )
}

function ReviewsPage() {
  if (COACHING)
    return (
      <>
        <PageHeader eyebrow="Coach" title="Reviews" description="Weekly and monthly check-ins waiting for your reply, oldest first." />
        <ReviewQueue />
      </>
    )
  return (
    <>
      <PageHeader eyebrow="Coach" title="Reviews" description="Weekly check-ins waiting for your feedback." />
      <EmptyState title="No check-ins to review" description="Clients send a weekly check-in; it lands here for you to reply." />
      <Coming
        step={6}
        items={[
          'Their week next to their plan: adherence, load, weight trend',
          'Win, obstacle, next week’s focus and their 0–10 rating',
          'Photos side by side with a slider',
          'Your reply, which they see in their app',
        ]}
      />
    </>
  )
}

// Made on first open and kept, so switching back and forth is instant.
let savedRouter: ReturnType<typeof makeRouter> | null = null
const makeRouter = () =>
  createHashRouter([
  {
    element: <Shell />,
    children: [
      { index: true, element: <ClientsPage /> },
      { path: 'pipeline', element: <PipelinePage /> },
      { path: 'plans', element: <PlansPage /> },
      { path: 'reviews', element: <ReviewsPage /> },
      { path: 'reviews/:fileId', element: <ReviewScreen /> },
      { path: 'files/:id', element: <FileView /> },
      { path: '*', element: <ClientsPage /> },
    ],
  },
])

export function CoachApp(): ReactNode {
  const router = (savedRouter ??= makeRouter())
  return (
    <>
      <RouterProvider router={router} />
      <ConfirmHost />
      <Toaster />
    </>
  )
}

