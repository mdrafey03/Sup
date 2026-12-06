import { describe, expect, it } from 'vitest'
import { handle } from '../../worker/src/handler'
import { memoryPhotoStore, memoryVaultStore } from '../../worker/src/protocol'
import { localDate, toDays } from '../../worker/src/whoop'

const HOUR = 3_600_000

const sleep = (id: string, end: string, inBed: number, awake: number, extra: Record<string, unknown> = {}) => ({
  id,
  end,
  timezone_offset: '+05:30',
  nap: false,
  score_state: 'SCORED',
  score: { stage_summary: { total_in_bed_time_milli: inBed, total_awake_time_milli: awake, total_no_data_time_milli: 0 } },
  ...extra,
})

describe('WHOOP data', () => {
  it('dates a sleep by the local morning you woke up', () => {
    // 00:30 UTC is 06:00 the same day in India.
    expect(localDate('2026-12-06T00:30:00.000Z', '+05:30')).toBe('2026-12-06')
    // 20:00 UTC on the 5th is 01:30 on the 6th in India.
    expect(localDate('2026-12-05T20:00:00.000Z', '+05:30')).toBe('2026-12-06')
    expect(localDate('2026-12-06T03:00:00.000Z', '-05:00')).toBe('2026-12-05')
  })

  it('turns sleeps and recoveries into one row per morning, skipping naps', () => {
    const days = toDays(
      [
        sleep('a', '2026-12-06T01:00:00.000Z', 8 * HOUR, 0.5 * HOUR),
        sleep('nap', '2026-12-06T09:00:00.000Z', 1 * HOUR, 0, { nap: true }),
        sleep('b', '2026-12-05T01:00:00.000Z', 6 * HOUR, 0.25 * HOUR),
      ],
      [
        { sleep_id: 'a', score_state: 'SCORED', score: { resting_heart_rate: 57.6, hrv_rmssd_milli: 61.3, recovery_score: 78 } },
        { sleep_id: 'b', score_state: 'PENDING_SCORE', score: null },
      ],
    )
    expect(days).toEqual([
      { date: '2026-12-05', sleep: 5.8, rhr: null, hrv: null, recovery: null },
      { date: '2026-12-06', sleep: 7.5, rhr: 58, hrv: 61, recovery: 78 },
    ])
  })

  it('keeps the longest sleep when two end on the same morning', () => {
    const days = toDays(
      [sleep('short', '2026-12-06T00:00:00.000Z', 2 * HOUR, 0), sleep('long', '2026-12-06T02:00:00.000Z', 7 * HOUR, 0)],
      [],
    )
    expect(days).toHaveLength(1)
    expect(days[0].sleep).toBe(7)
  })
})

describe('WHOOP routes', () => {
  const options = { vaults: memoryVaultStore(), photos: memoryPhotoStore(), allowedOrigins: [], maxVaults: 3, whoop: null }

  it('needs the hub login to create a link', async () => {
    const response = await handle(new Request('https://sync.test/v1/whoop/links', { method: 'POST' }), options)
    expect(response.status).toBe(401)
  })

  it('reports when WHOOP is not set up on the server yet', async () => {
    const response = await handle(new Request('https://sync.test/whoop/callback?code=x&state=abcdefgh'), options)
    expect(response.status).toBe(503)
  })
})

describe('WHOOP steps and calories', () => {
  it('puts a cycle on the waking day it belongs to, in kcal', () => {
    const days = toDays([], [], [
      // Fell asleep 23:30 IST on the 5th: that WHOOP day is the 6th.
      { start: '2026-12-05T18:00:00.000Z', timezone_offset: '+05:30', score_state: 'SCORED', score: { kilojoule: 8368 }, step_count: 9876 },
      // Fell asleep 01:00 IST on the 7th: the 7th.
      { start: '2026-12-06T19:30:00.000Z', timezone_offset: '+05:30', score_state: 'PENDING_SCORE', score: null, step_count: 120 },
    ])
    expect(days).toEqual([
      { date: '2026-12-06', sleep: null, rhr: null, hrv: null, recovery: null, steps: 9876, burn: 2000 },
      { date: '2026-12-07', sleep: null, rhr: null, hrv: null, recovery: null, steps: 120 },
    ])
  })
})
