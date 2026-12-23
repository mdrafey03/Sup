import { sinceLast } from '@/lib/alive'
import { DailyBarChart, LineTrendChart } from '@/components/charts/charts'
import { Field, TextAreaField } from '@/components/shared/fields'
import { PageHeader, Panel, SectionHeading } from '@/components/shared/page'
import { PhotoSlot } from '@/components/shared/PhotoSlot'
import { isoWeekNumber } from '@/lib/dates'
import { formatNumber, num } from '@/lib/metrics'
import type { ContentSlotId, InstagramKey, PhotoRef } from '@/lib/types'
import { CONTENT_SLOTS, INSTAGRAM_FIELDS, RETIRED_CONTENT_SLOT } from '@/lib/types'
import { mutate, useMember, useSelectedWeek, useWeekData, weekDraft } from '@/store/hub'

export function InstagramPage() {
  const member = useMember()
  const week = useSelectedWeek()
  const data = useWeekData()

  const set = (key: InstagramKey | 'notes', value: string) =>
    mutate((m) => {
      weekDraft(m, week).instagram[key] = value
    })

  const editSlot = (id: ContentSlotId, patch: { photo?: PhotoRef | undefined; caption?: string }) =>
    mutate((m) => {
      const content = weekDraft(m, week).content
      const slot = (content[id] ??= { caption: '' })
      Object.assign(slot, patch)
    })

  const trend = Object.keys(member.weeks)
    .sort()
    .map((key) => ({
      label: `W${isoWeekNumber(key)}`,
      followers: num(member.weeks[key].instagram.followers),
      views: num(member.weeks[key].instagram.views),
      reach: num(member.weeks[key].instagram.reach),
      reels: num(member.weeks[key].instagram.reels),
      stories: num(member.weeks[key].instagram.stories),
    }))
    .filter((row) => Object.entries(row).some(([k, v]) => k !== 'label' && v !== null))

  // A photo saved in the slot this page used to have stays visible rather than vanishing.
  const slots = data.content[RETIRED_CONTENT_SLOT.id]?.photo ? [...CONTENT_SLOTS, RETIRED_CONTENT_SLOT] : CONTENT_SLOTS

  /** Under each number: how it moved since the last week that has one. */
  const moved = (key: InstagramKey) => {
    const change = sinceLast(member, week, key)?.change
    if (change === undefined || change === null) return undefined
    if (change === 0) return 'Same as last time'
    return (
      <span className={change > 0 ? 'text-success' : undefined}>
        {change > 0 ? '+' : '−'}
        {formatNumber(Math.abs(change))} since last time
      </span>
    )
  }

  return (
    <>
      <PageHeader eyebrow="Instagram" title="Weekly reach & content" description="Track this week's numbers and the screenshots that go with them." />

      <Panel className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {INSTAGRAM_FIELDS.map((field) => (
          <Field
            key={field.key}
            label={field.label}
            unit={field.unit}
            numeric
            hint={moved(field.key)}
            value={data.instagram[field.key] ?? ''}
            onChange={(v) => set(field.key, v)}
          />
        ))}
      </Panel>

      <section className="mt-8">
        <SectionHeading title="Weekly screenshots" description="Instagram front page, the professional dashboard, and this week's content." />
        <div className="grid gap-4 sm:grid-cols-3">
          {slots.map(({ id, label }) => (
            <div key={id} className="flex flex-col gap-3">
              <PhotoSlot
                label={label}
                aspect="aspect-[4/5]"
                photo={data.content[id]?.photo}
                onChange={(photo) => editSlot(id, { photo })}
              />
              <Field
                label="Caption / purpose"
                value={data.content[id]?.caption ?? ''}
                onChange={(caption) => editSlot(id, { caption })}
              />
            </div>
          ))}
        </div>
      </section>

      <TextAreaField
        className="mt-6"
        label="Notes"
        value={data.instagram.notes ?? ''}
        onChange={(v) => set('notes', v)}
      />

      <section className="mt-8">
        <SectionHeading title="Trends" />
        <div className="grid gap-3 lg:grid-cols-2">
          <LineTrendChart title="Followers" subtitle="By week" data={trend} series={[{ key: 'followers', name: 'Followers' }]} />
          <LineTrendChart
            title="Views and viewers"
            subtitle="By week"
            data={trend}
            series={[
              { key: 'views', name: 'Views', slot: 0 },
              { key: 'reach', name: 'Viewers', slot: 1 },
            ]}
          />
          <DailyBarChart
            title="Content published"
            subtitle="Reels and stories, by week"
            data={trend}
            series={[
              { key: 'reels', name: 'Reels', slot: 0 },
              { key: 'stories', name: 'Stories', slot: 3 },
            ]}
          />
        </div>
      </section>
    </>
  )
}
