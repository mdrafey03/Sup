import { describe, expect, it } from 'vitest'
import { checkIn, compliance, rankClients, windowDates } from '@/lib/coach'
import { dayIndexOf, toDateKey, weekKeyOf } from '@/lib/dates'
import { blankDoc, blankExercise, blankFitnessDay, blankFood, blankMember, blankNutritionDay, blankWeek } from '@/lib/factory'
import type { HubDoc, Member } from '@/lib/types'

const TODAY = new Date(2026, 11, 6, 20) // Sunday 6 Dec 2026, evening

interface DayLog {
  train?: boolean
  food?: boolean
  supp?: boolean
}

/** Logs the given habits on each of the dates. */
function log(member: Member, dates: Date[], what: DayLog) {
  for (const date of dates) {
    const week = (member.weeks[weekKeyOf(date)] ??= blankWeek())
    const day = dayIndexOf(date)
    if (what.train) {
      const fitness = (week.fitness[day] ??= blankFitnessDay())
      fitness.strength.push({ ...blankExercise(), name: 'Squat' })
    }
    if (what.food || what.supp) {
      const nutrition = (week.nutrition[day] ??= blankNutritionDay())
      if (what.food) nutrition.meals.lunch = [{ ...blankFood(), name: 'Rice' }]
      if (what.supp) nutrition.supplements[member.supplements[0].id] = { breakfast: '5 g' }
    }
  }
}

function client(name: string, withStack = false) {
  const member = blankMember(name)
  if (withStack) member.supplements[0].name = 'Creatine'
  return member
}

function docOf(...members: Member[]): HubDoc {
  const doc = blankDoc()
  doc.members = Object.fromEntries(members.map((m) => [m.id, m]))
  doc.activeId = members[0].id
  return doc
}

describe('windowDates', () => {
  it('ends on the given day and runs back the given number of days', () => {
    const dates = windowDates(7, TODAY)
    expect(dates).toHaveLength(7)
    expect(toDateKey(dates[0])).toBe('2026-11-30')
    expect(toDateKey(dates[6])).toBe('2026-12-06')
  })
})

describe('compliance', () => {
  it('is 100 for five sessions and food every day without a supplement stack', () => {
    const member = client('Full')
    const week = windowDates(7, TODAY)
    log(member, week, { food: true })
    log(member, week.slice(0, 5), { train: true })
    const c = compliance(member, 7, TODAY)
    expect(c.trainingTarget).toBe(5)
    expect(c.parts.supplements).toBeNull()
    expect(c.score).toBe(100)
  })

  it('caps extra training at the target so it cannot hide missed food logs', () => {
    const member = client('Gym only')
    log(member, windowDates(7, TODAY), { train: true })
    expect(compliance(member, 7, TODAY).score).toBe(50)
  })

  it('counts supplements only for clients with a stack', () => {
    const member = client('Stack', true)
    const week = windowDates(7, TODAY)
    log(member, week, { food: true })
    log(member, week.slice(0, 5), { train: true })
    const c = compliance(member, 7, TODAY)
    expect(c.parts.supplements).toBe(0)
    expect(c.score).toBe(67)
  })

  it('scales the training target to the window', () => {
    expect(compliance(client('A'), 30, TODAY).trainingTarget).toBe(21)
    expect(compliance(client('A'), 90, TODAY).trainingTarget).toBe(64)
  })

  it('marks a window with no logs as empty', () => {
    expect(compliance(client('Nobody'), 7, TODAY).empty).toBe(true)
  })
})

describe('rankClients', () => {
  it('ranks best compliance first and gives ties the same rank', () => {
    const week = windowDates(7, TODAY)
    const best = client('Best')
    log(best, week, { food: true })
    log(best, week.slice(0, 5), { train: true })
    const half = client('Half')
    log(half, week, { food: true })
    const alsoHalf = client('Also half')
    log(alsoHalf, week, { food: true })
    const none = client('None')

    const rows = rankClients(docOf(none, half, best, alsoHalf), 7, TODAY)
    expect(rows.map((r) => r.member.name)).toEqual(['Best', 'Also half', 'Half', 'None'])
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 2, 4])
    expect(rows[3].rating).toBe('none')
  })

  it('flags a client whose compliance fell 20 % or more against the previous period', () => {
    const lastWeek = windowDates(7, new Date(2026, 10, 29))
    const thisWeek = windowDates(7, TODAY)

    const slipping = client('Slipping')
    log(slipping, lastWeek, { food: true })
    log(slipping, lastWeek.slice(0, 5), { train: true })
    log(slipping, thisWeek, { food: true })
    log(slipping, thisWeek.slice(0, 3), { train: true }) // 100 → 80: exactly 20 % down

    const steady = client('Steady')
    log(steady, lastWeek, { food: true })
    log(steady, lastWeek.slice(0, 5), { train: true })
    log(steady, thisWeek, { food: true })
    log(steady, thisWeek.slice(0, 4), { train: true }) // 100 → 90

    const rows = rankClients(docOf(slipping, steady), 7, TODAY)
    const byName = Object.fromEntries(rows.map((r) => [r.member.name, r]))
    expect(byName.Slipping.previous.score).toBe(100)
    expect(byName.Slipping.current.score).toBe(80)
    expect(byName.Slipping.change).toBeCloseTo(-0.2)
    expect(byName.Slipping.flagged).toBe(true)
    expect(byName.Steady.flagged).toBe(false)
  })

  it('does not flag a client with no previous period to compare against', () => {
    const fresh = client('New client')
    log(fresh, windowDates(7, TODAY).slice(0, 1), { food: true })
    const [row] = rankClients(docOf(fresh), 7, TODAY)
    expect(row.change).toBeNull()
    expect(row.flagged).toBe(false)
  })

  it('compares 30-day windows with the 30 days before them', () => {
    const member = client('Month')
    log(member, windowDates(30, new Date(2026, 10, 6)), { food: true })
    const [row] = rankClients(docOf(member), 30, TODAY)
    expect(row.previous.score).toBe(50)
    expect(row.current.score).toBe(0)
    expect(row.flagged).toBe(true)
  })
})

describe('checkIn', () => {
  it('puts this week next to last week with the change', () => {
    const member = client('Check')
    const lastWeek = (member.weeks['2026-11-23'] = blankWeek())
    lastWeek.physique = { weight: '80', bf: '18', waist: '84' }
    lastWeek.photos.front = { id: 'p1', name: 'a.jpg', type: 'image/jpeg', size: 1 }
    const thisWeek = (member.weeks['2026-11-30'] = blankWeek())
    thisWeek.physique = { weight: '79.4', bf: '17.5' }

    const c = checkIn(member, '2026-11-30', TODAY)
    expect(c.previousWeek).toBe('2026-11-23')
    const weight = c.measures.find((m) => m.key === 'weight')!
    expect(weight.change).toBe(-0.6)
    expect(c.measures.find((m) => m.key === 'waist')!.change).toBeNull()
    expect(c.measures.some((m) => m.key === 'bp')).toBe(false)
    expect(c.photos).toEqual({ last: 'p1', current: undefined })
    expect(c.scores.current.some((s) => s.id === 'training')).toBe(true)
  })
})
