import { describe, expect, it } from 'vitest'
import { boardRow, sortBoard, type BoardInput } from '../../coaching-worker/src/shared/board'
import { addDaysIso, type LogEntry } from '../../coaching-worker/src/shared/summary'
import type { TrainingPlan } from '../../coaching-worker/src/protocol'

const TODAY = '2027-02-14' // a Sunday
const ex = { id: 'sq', name: 'Squat', sets: '3', reps: '8', rest: '', effort: '', note: '', video: '' }
const train = { name: 'Full', rest: false, warmup: '', exercises: [ex], cardio: '' }
const rest = { name: '', rest: true, warmup: '', exercises: [], cardio: '' }
const TRAINING: TrainingPlan = { startDate: '2027-01-04', weeks: '8', progression: '', note: '', days: { mon: train, tue: rest, wed: train, thu: rest, fri: train, sat: rest, sun: rest } }

const base = (over: Partial<BoardInput> = {}): BoardInput => ({
  fileId: 'f1',
  name: 'Neha',
  phone: '',
  stage: 'active',
  hasAccount: true,
  consentGiven: true,
  doctorFlag: false,
  paidUntil: null,
  checkinDay: 0,
  monthlyAnchor: '2027-01-03',
  goal: 'fat',
  logs: [],
  checkins: [],
  training: TRAINING,
  nutrition: null,
  ...over,
})
const days = (n: number, data: (i: number) => LogEntry['data'], from = 0): LogEntry[] => Array.from({ length: n }, (_, i) => ({ date: addDaysIso(TODAY, -(from + i)), data: data(from + i) }))

describe('board colours', () => {
  it('green when logged today, amber when last log was yesterday, red when quiet 2+ days, grey when not active', () => {
    expect(boardRow(base({ logs: days(1, () => ({ steps: '8000' })) }), TODAY).status).toBe('green')
    expect(boardRow(base({ logs: days(1, () => ({}), 1) }), TODAY).status).toBe('amber')
    expect(boardRow(base({ logs: days(1, () => ({}), 2) }), TODAY).status).toBe('red')
    expect(boardRow(base({ logs: [] }), TODAY).status).toBe('red')
    expect(boardRow(base({ stage: 'counseling' }), TODAY).status).toBe('grey')
    expect(boardRow(base({ consentGiven: false }), TODAY).status).toBe('grey')
  })

  it('counts the streak and sessions this week', () => {
    const logs = days(5, (i) => (i === 2 || i === 4 ? { training: { done: true } } : {}))
    const row = boardRow(base({ logs }), TODAY)
    expect(row.streak).toBe(5)
    // Last 7 days (8–14 Feb): training Mon 8, Wed 10, Fri 12 → done on Fri 12 (i=2) and Wed 10 (i=4)
    expect([row.sessionsDone, row.sessionsPlanned]).toEqual([2, 3])
  })
})

describe('check-in status', () => {
  it('due on the day, overdue after 2 days, "review" when one is waiting', () => {
    // Today is the check-in day (Sunday), 6 weeks after the anchor → weekly.
    expect(boardRow(base(), TODAY).checkin).toBe('due')
    expect(boardRow(base(), addDaysIso(TODAY, 3)).checkin).toBe('overdue')
    expect(boardRow(base({ checkins: [{ kind: 'weekly', periodStart: addDaysIso(TODAY, -6), reviewed: true, questions: '' }] }), TODAY).checkin).toBeNull()
    expect(boardRow(base({ checkins: [{ kind: 'weekly', periodStart: addDaysIso(TODAY, -6), reviewed: false, questions: '' }] }), TODAY).checkin).toBe('review')
  })
})

describe('flags', () => {
  const keys = (input: BoardInput, today = TODAY) => boardRow(input, today).flags.map((f) => f.key)

  it('doctor and renewal', () => {
    expect(keys(base({ doctorFlag: true, paidUntil: addDaysIso(TODAY, 3) }))).toEqual(['doctor', 'renewal'])
    expect(boardRow(base({ paidUntil: addDaysIso(TODAY, -1) }), TODAY).flags[0].text).toMatch(/overdue/)
    expect(keys(base({ paidUntil: addDaysIso(TODAY, 20) }))).toEqual([])
  })

  it('a training-load spike against the usual week', () => {
    const usual = days(21, (i) => (i % 2 ? { training: { minutes: '45', intensity: 6 } } : {}), 7)
    const heavy = days(7, () => ({ training: { minutes: '90', intensity: 9 } }))
    expect(keys(base({ logs: [...heavy, ...usual] }))).toContain('load')
    expect(keys(base({ logs: [...days(7, (i) => (i % 2 ? { training: { minutes: '45', intensity: 6 } } : {})), ...usual] }))).not.toContain('load')
  })

  it('weight the wrong way for the goal, 2 weeks running', () => {
    const logs = [...days(7, () => ({ weight: '71' })), ...days(7, () => ({ weight: '70.5' }), 7), ...days(7, () => ({ weight: '70' }), 14)]
    expect(keys(base({ logs, goal: 'fat' }))).toContain('weight')
    expect(keys(base({ logs, goal: 'muscle' }))).not.toContain('weight')
    expect(boardRow(base({ logs }), TODAY).weightTrend).toBe(0.5)
  })

  it('low sleep, high strain, questions and a note today', () => {
    const logs = days(4, (i) => ({ sleep: '5', ratings: { soreness: i < 2 ? 9 : 3 }, note: i === 0 ? 'Knee hurts on stairs' : undefined }))
    const row = boardRow(base({ logs, checkins: [{ kind: 'weekly', periodStart: addDaysIso(TODAY, -6), reviewed: false, questions: 'Can I swap rice for roti?' }] }), TODAY)
    expect(row.flags.map((f) => f.key)).toEqual(['sleep', 'strain', 'questions', 'note'])
    expect(row.flags.find((f) => f.key === 'note')?.text).toMatch(/Knee hurts/)
  })
})

describe('board order', () => {
  it('quiet first, then check-ins to review, then by flags', () => {
    const quiet = boardRow(base({ name: 'Quiet' }), TODAY)
    const review = boardRow(base({ name: 'Review', logs: days(1, () => ({})), checkins: [{ kind: 'weekly', periodStart: addDaysIso(TODAY, -6), reviewed: false, questions: '' }] }), TODAY)
    const fine = boardRow(base({ name: 'Fine', logs: days(1, () => ({})), checkins: [{ kind: 'weekly', periodStart: addDaysIso(TODAY, -6), reviewed: true, questions: '' }] }), TODAY)
    const paused = boardRow(base({ name: 'Paused', stage: 'paused' }), TODAY)
    expect(sortBoard([fine, paused, review, quiet]).map((r) => r.name)).toEqual(['Quiet', 'Review', 'Fine', 'Paused'])
  })
})
