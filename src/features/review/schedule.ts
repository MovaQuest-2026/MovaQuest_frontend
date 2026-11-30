import type { DictionaryWordStats } from '../../api/dictionary'

export const REVIEW_EVERY_LESSONS = 50
export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 21, 60] as const
export const RETIRED_PRACTICE_COUNT = 5
export const DAY_MS = 86_400_000

export type ReviewEntry = Omit<DictionaryWordStats, 'learnedAt' | 'lastPracticedAt'> & {
  learnedAt?: string
  lastPracticedAt: string | null
}

export function nextIntervalDays(practiceCount: number): number {
  return practiceCount >= RETIRED_PRACTICE_COUNT ? Infinity : REVIEW_INTERVAL_DAYS[practiceCount]
}

export function reviewEntries(items: DictionaryWordStats[], learnedWords: Record<string, string[]>): ReviewEntry[] {
  const entries: ReviewEntry[] = [...items]
  for (const [lessonId, gapIds] of Object.entries(learnedWords)) {
    for (const gapId of gapIds) {
      if (!entries.some((entry) => entry.lessonId === lessonId && entry.gapId === gapId)) {
        entries.push({ lessonId, gapId, practiceCount: 1, lastPracticedAt: null })
      }
    }
  }
  return entries
}

export function pickDueWord(entries: ReviewEntry[], now: number, rng = Math.random): ReviewEntry | null {
  let mostOverdue = -1
  let candidates: ReviewEntry[] = []
  for (const entry of entries) {
    const interval = nextIntervalDays(entry.practiceCount)
    if (!Number.isFinite(interval)) continue
    const overdue = entry.lastPracticedAt === null ? Infinity : now - Date.parse(entry.lastPracticedAt) - interval * DAY_MS
    if (overdue < 0 || Number.isNaN(overdue)) continue
    if (overdue > mostOverdue) {
      mostOverdue = overdue
      candidates = [entry]
    } else if (overdue === mostOverdue) {
      candidates.push(entry)
    }
  }
  return candidates.length ? candidates[Math.floor(rng() * candidates.length)] : null
}
