import { Segmented } from '@/components/shared/Segmented'
import { useMode, type OwnerView } from '@/lib/mode'

/** The owner's switch between their own Fit Track and the coaching side. Clients never see it. */
export function ViewSwitch({ className }: { className?: string }) {
  const role = useMode((s) => s.role)
  const view = useMode((s) => s.view)
  const setView = useMode((s) => s.setView)
  if (role !== 'owner') return null
  return (
    <div className={className}>
      <Segmented<OwnerView>
        label="Switch between My Fit Track and Coach"
        value={view}
        onChange={(v) => v !== view && setView(v)}
        options={[
          { value: 'personal', label: 'My Fit Track' },
          { value: 'coach', label: 'Coach' },
        ]}
      />
    </div>
  )
}
