import { describe, expect, it } from 'vitest'
import { autoTargets, defaultTemplate, effectiveTarget, planFromTemplate, reviewDay } from '@/lib/daily'
import { blankFitnessDay, blankMember, blankWeek } from '@/lib/factory'

const WEEK = '2026-12-14' // a Monday

function member() {
  const m = blankMember('Rafey')
  m.weight = '78'
  m.weeks[WEEK] = blankWeek()
  return m
}

describe('daily goals', () => {
  it('starts from research-based targets, with nutrition and water following the weight', () => {
    const m = member()
    const t = defaultTemplate(m, WEEK)
    // Only sleep is stored; steps, nutrition and water all work themselves out.
    expect(t.targets).toEqual({ sleep: '8' })
    expect(t.habits.length).toBeGreaterThanOrEqual(5)
    expect(autoTargets(m, WEEK, 1)).toMatchObject({ steps: 10000, water: 3.2, protein: 180 })
  })

  it('takes daily steps from the week’s steps goal, typed or set by the weight goal', () => {
    const m = member()
    m.goals.weekly[WEEK] = { steps: { target: '84000' } }
    expect(autoTargets(m, WEEK, 1).steps).toBe(12000)
  })

  it('lets a typed number override the automatic one', () => {
    const m = member()
    const auto = autoTargets(m, WEEK, 1)
    expect(effectiveTarget({ targets: {}, habits: [] }, auto, 'protein')).toBe(180)
    expect(effectiveTarget({ targets: { protein: '200' }, habits: [] }, auto, 'protein')).toBe(200)
  })

  it('measures targets from the day’s logs and counts ticked habits', () => {
    const m = member()
    const plan = planFromTemplate({ targets: { steps: '10000', water: '3', protein: '180', calories: '2200' }, habits: ['Sunlight', 'Mobility'] })
    plan.session = 'Push'
    plan.habits[0].done = true
    m.weeks[WEEK].fitness[1] = { ...blankFitnessDay(), type: 'Push', steps: '10400', strength: [{ id: 'e', name: 'Bench', sets: [{ w: '60', r: '8' }] }], checkIn: { water: '2.6', ratings: {} } }
    m.weeks[WEEK].nutrition[1] = { meals: { lunch: [{ id: 'f', name: 'Bowl', cal: '2350', pro: '185', carb: '', fat: '', fiber: '' }] }, supplements: {} }

    const r = reviewDay(m, WEEK, 1, plan, true)
    const status = Object.fromEntries(r.rows.map((x) => [x.key, x.status]))
    // Carbs and calories burned weren't typed: they come in automatically from the weight.
    expect(status).toEqual({ steps: 'hit', water: 'close', protein: 'hit', carbs: 'missed', calories: 'close', burn: 'missed', session: 'hit' })
    expect(r.done).toBe(4) // steps, protein, session, one habit
    expect(r.total).toBe(9)
  })

  it('leaves unmet goals open during the day and calls them missed at night', () => {
    const m = member()
    const plan = planFromTemplate({ targets: { steps: '10000' }, habits: [] })
    m.weeks[WEEK].fitness[1] = { ...blankFitnessDay(), steps: '3000' }
    expect(reviewDay(m, WEEK, 1, plan, false).rows[0].status).toBe('open')
    expect(reviewDay(m, WEEK, 1, plan, true).rows[0].status).toBe('missed')
  })
})
