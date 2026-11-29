import type { DictionaryStats, DictionaryWordStats } from './dictionary'
import { readTable, writeTable } from './mockDb'

// Мок /me/dictionary у localStorage (VITE_MOCK_PROGRESS=true): рахує повторення поверх «таблиці» learned_words.

interface PracticeRow {
  accountId: string
  lessonId: string
  gapId: string
  practiceCount: number
  lastPracticedAt: string
}
interface WordRow {
  accountId: string
  lessonId: string
  gapId: string
}

function build(accountId: string): DictionaryStats {
  const practice = readTable<PracticeRow>('word_practice').filter((r) => r.accountId === accountId)
  const items: DictionaryWordStats[] = practice.map((r) => ({
    lessonId: r.lessonId,
    gapId: r.gapId,
    learnedAt: r.lastPracticedAt,
    lastPracticedAt: r.lastPracticedAt,
    practiceCount: r.practiceCount,
  }))
  const now = new Date().toISOString()
  for (const w of readTable<WordRow>('learned_words')) {
    if (w.accountId === accountId && !items.some((i) => i.lessonId === w.lessonId && i.gapId === w.gapId)) {
      items.push({ lessonId: w.lessonId, gapId: w.gapId, learnedAt: now, lastPracticedAt: now, practiceCount: 1 })
    }
  }
  items.sort((a, b) => b.lastPracticedAt.localeCompare(a.lastPracticedAt))
  return { items, total: items.length, updatedAt: items[0]?.lastPracticedAt ?? null }
}

export async function mockGetDictionary(accountId: string): Promise<DictionaryStats> {
  return build(accountId)
}

export async function mockPracticeWords(
  accountId: string,
  items: { lessonId: string; gapId: string }[],
): Promise<DictionaryStats> {
  const rows = readTable<PracticeRow>('word_practice')
  const now = new Date().toISOString()
  for (const { lessonId, gapId } of items) {
    const row = rows.find((r) => r.accountId === accountId && r.lessonId === lessonId && r.gapId === gapId)
    if (row) {
      row.practiceCount += 1
      row.lastPracticedAt = now
    } else {
      const known = readTable<WordRow>('learned_words').some(
        (w) => w.accountId === accountId && w.lessonId === lessonId && w.gapId === gapId,
      )
      rows.push({ accountId, lessonId, gapId, practiceCount: known ? 2 : 1, lastPracticedAt: now })
    }
  }
  writeTable('word_practice', rows)
  return build(accountId)
}
