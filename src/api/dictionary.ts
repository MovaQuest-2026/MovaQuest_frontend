import { apiFetch } from './http'
import { mockGetDictionary, mockPracticeWords } from './dictionaryMock'

// Словник акаунта на бекенді (/api/v1/me/dictionary). Вимагає сесію (гість: 401).
//   GET  /me/dictionary[?lessonId=]   → { items: [{ lessonId, gapId, learnedAt, lastPracticedAt, practiceCount }], total, updatedAt }
//   POST /me/dictionary/practice      { items: [{ lessonId, gapId }] } → той самий словник; кожне слово +1 повторення
// Перше «вивчене» слово надсилає POST /me/progress/words (практика = 1). VITE_MOCK_PROGRESS=true вмикає мок.

const MOCK = import.meta.env.VITE_MOCK_PROGRESS === 'true'

export interface DictionaryWordStats {
  lessonId: string
  gapId: string
  learnedAt: string
  lastPracticedAt: string
  practiceCount: number
}

export interface DictionaryStats {
  items: DictionaryWordStats[]
  total: number
  updatedAt: string | null
}

export async function getDictionary(accountId: string): Promise<DictionaryStats> {
  if (MOCK) return mockGetDictionary(accountId)
  return apiFetch<DictionaryStats>('/me/dictionary')
}

export async function practiceWords(
  accountId: string,
  items: { lessonId: string; gapId: string }[],
  keepalive = false,
): Promise<DictionaryStats> {
  if (MOCK) return mockPracticeWords(accountId, items)
  return apiFetch<DictionaryStats>('/me/dictionary/practice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
    keepalive,
  })
}
