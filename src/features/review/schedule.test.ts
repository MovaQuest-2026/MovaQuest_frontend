import { describe, expect, it } from 'vitest'
import { DAY_MS, nextIntervalDays, pickDueWord, reviewEntries, type ReviewEntry } from './schedule'

const now = Date.parse('2026-11-30T12:00:00Z')
const word = (gapId: string, daysAgo: number, practiceCount = 1): ReviewEntry => ({
  lessonId: 'cafe', gapId, practiceCount, lastPracticedAt: new Date(now - daysAgo * DAY_MS).toISOString(),
})

describe('review schedule', () => {
  it('uses the practice count as the interval index and retires at five', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(nextIntervalDays)).toEqual([1, 3, 7, 21, 60, Infinity, Infinity])
  })

  it('includes the due boundary and excludes recent, future, invalid, and retired words', () => {
    const due = word('due', 3)
    expect(pickDueWord([word('recent', 2), due], now)).toBe(due)
    expect(pickDueWord([word('future', -1), word('retired', 1000, 5), { ...due, lastPracticedAt: 'bad' }], now)).toBeNull()
    expect(pickDueWord([], now)).toBeNull()
  })

  it('chooses by time overdue rather than oldest practice date', () => {
    const overdue = word('overdue', 10)
    expect(pickDueWord([word('older', 62, 4), overdue], now)).toBe(overdue)
  })

  it('merges learned words without replacing stats and makes unknown practice dates immediately due', () => {
    const known = { ...word('known', 1), learnedAt: new Date(now).toISOString(), lastPracticedAt: new Date(now).toISOString() }
    const entries = reviewEntries([known], { cafe: ['known', 'missing'] })
    expect(entries).toHaveLength(2)
    expect(entries[0]).toBe(known)
    expect(pickDueWord(entries, now)).toMatchObject({ gapId: 'missing', practiceCount: 1, lastPracticedAt: null })
  })

  it('breaks equal overdue and unknown-date ties using the injected rng', () => {
    const entries = [word('a', 9), word('b', 9)]
    expect(pickDueWord(entries, now, () => 0)).toBe(entries[0])
    expect(pickDueWord(entries, now, () => 0.99)).toBe(entries[1])
    const missing = reviewEntries([], { cafe: ['a', 'b'] })
    expect(pickDueWord(missing, now, () => 0.99)).toBe(missing[1])
  })
})
