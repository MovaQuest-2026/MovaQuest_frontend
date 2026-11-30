import { getDictionary } from '../../api/dictionary'
import { getLesson } from '../../api/getLesson'
import type { Gap, Localized } from '../../types/lesson'
import { pickDueWord, reviewEntries, type ReviewEntry } from './schedule'

export interface DueReview {
  entry: ReviewEntry
  gap: Gap
  title: Localized
}

export async function getDueReview(accountId: string, learnedWords: Record<string, string[]>): Promise<DueReview | null> {
  const { items } = await getDictionary(accountId)
  let entries = reviewEntries(items, learnedWords)
  const now = Date.now()
  let entry: ReviewEntry | null
  while ((entry = pickDueWord(entries, now))) {
    const gapId = entry.gapId
    try {
      const lesson = await getLesson(entry.lessonId)
      const gap = lesson.gaps.find((gap) => gap.id === gapId)
      if (gap) return { entry, gap, title: lesson.title }
    } catch (error) {
      if (!(error instanceof Error && error.message === `Unknown lesson: ${entry.lessonId}`)) throw error
    }
    entries = entries.filter((candidate) => candidate !== entry)
  }
  return null
}
