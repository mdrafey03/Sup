import { lazy, Suspense, useEffect } from 'react'
import { LogoStacked } from '@/components/brand/Logo'
import { RouterProvider, createHashRouter, useRouteError } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { ConfirmHost } from '@/components/shared/confirm'
import { Toaster } from '@/components/ui/sonner'
import { Button } from '@/components/ui/button'
import { useMode } from '@/lib/mode'
import { useHub } from '@/store/hub'

const CoachApp = lazy(() => import('@/coach/CoachApp').then((m) => ({ default: m.CoachApp })))
const ClientApp = lazy(() => import('@/client/ClientApp').then((m) => ({ default: m.ClientApp })))

/** Shown instead of a blank screen if a page throws. Saved data is unaffected. */
function PageError() {
  const error = useRouteError()
  console.error(error)
  return (
    <div className="flex min-h-[60dvh] items-center justify-center p-6 text-center" role="alert">
      <div className="max-w-sm">
        <h1 className="font-display text-3xl font-bold uppercase">This page hit a problem</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your saved data is safe. Reload to try again.
        </p>
        <Button className="mt-4" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    </div>
  )
}

const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => ({
  lazy: async () => ({ Component: (await load())[name] }),
})

// Hash routes need no server rewrite rules, so deep links work on GitHub Pages.
// Made when the personal app opens (not at load), so the coach and client views,
// which have their own routes, never run this router in the background.
const makeRouter = () =>
  createHashRouter([
  {
    element: <AppShell />,
    children: [
      {
        errorElement: <PageError />,
        children: [
          { index: true, ...page(() => import('@/pages/Dashboard'), 'Dashboard') },
          { path: 'goals', ...page(() => import('@/pages/Goals'), 'GoalsPage') },
          { path: 'fitness', ...page(() => import('@/pages/Fitness'), 'FitnessPage') },
          { path: 'fitness-test', ...page(() => import('@/pages/FitnessTest'), 'FitnessTestPage') },
          { path: 'nutrition', ...page(() => import('@/pages/Nutrition'), 'NutritionPage') },
          { path: 'physique', ...page(() => import('@/pages/Physique'), 'PhysiquePage') },
          { path: 'progress', ...page(() => import('@/pages/Progress'), 'ProgressPage') },
          { path: 'check-in', ...page(() => import('@/pages/CheckIn'), 'CheckInPage') },
          { path: 'instagram', ...page(() => import('@/pages/Instagram'), 'InstagramPage') },
          { path: 'report', ...page(() => import('@/pages/Report'), 'ReportPage') },
          { path: 'coach', ...page(() => import('@/pages/Coach'), 'CoachPage') },
          { path: 'settings', ...page(() => import('@/pages/Settings'), 'SettingsPage') },
          { path: '*', ...page(() => import('@/pages/Dashboard'), 'Dashboard') },
        ],
      },
    ],
  },
])

// One router for the app's lifetime (made on first use, kept across switches).
let personalRouter: ReturnType<typeof makeRouter> | null = null
const getPersonalRouter = () => (personalRouter ??= makeRouter())

// The personal data store opens once per app start, even if the owner switches to
// Coach and back (opening it again would restart sync).
let personalStarted = false

/** The owner's own Fit Track, exactly as before. */
function PersonalApp() {
  const status = useHub((s) => s.status)
  const init = useHub((s) => s.init)
  const router = getPersonalRouter()

  useEffect(() => {
    if (personalStarted) return
    personalStarted = true
    void init()
  }, [init])


  if (status === 'loading') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-6" role="status">
        <LogoStacked width="min(280px, 60vw)" />
        <span className="label-mono">Loading</span>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6 text-center" role="alert">
        <div className="max-w-sm">
          <h1 className="font-display text-3xl font-bold uppercase">Storage unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This browser is blocking local storage, so nothing can be saved here. Private browsing
            windows often do this. Please open the hub in a normal window.
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <RouterProvider router={router} />
      <ConfirmHost />
      <Toaster />
    </>
  )
}

/**
 * Picks the side of the app: clients get only the client app; the owner gets their own
 * Fit Track or the coaching side, by the switch at the top.
 */
export function App() {
  const role = useMode((s) => s.role)
  const view = useMode((s) => s.view)
  const loading = (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6" role="status">
      <LogoStacked width="min(280px, 60vw)" />
      <span className="label-mono">Loading</span>
    </div>
  )
  if (role === 'client')
    return (
      <Suspense fallback={loading}>
        <ClientApp />
      </Suspense>
    )
  if (view === 'coach')
    return (
      <Suspense fallback={loading}>
        <CoachApp />
      </Suspense>
    )
  return <PersonalApp />
}
