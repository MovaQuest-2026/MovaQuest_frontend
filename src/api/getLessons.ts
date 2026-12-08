import type { LessonSummary } from '../types/catalog'
import { apiFetch, within } from './http'

type BackendLesson = Omit<LessonSummary, 'durationSec' | 'cover' | 'addedAt' | 'videoUrl'> & {
  durationSec: number | null
  cover: string | null
  addedAt: string | null
  videoUrl: string | null
}

let lessonsCache: Promise<LessonSummary[]> | null = null

// Зараз читає мок. Пізніше: GET {API_URL}/api/lessons (бекенд одразу віддає найновіші першими).
const catalog = import.meta.glob<LessonSummary[]>('../mocks/lessons/index.json', {
  import: 'default',
})

/** Найновіші першими; з однаковою датою — у порядку каталогу. Без дати — в кінці. */
export function sortByAddedAt(list: LessonSummary[]): LessonSummary[] {
  return list
    .map((lesson, i) => ({ lesson, i }))
    .sort(
      (a, b) =>
        (b.lesson.addedAt ?? '').localeCompare(a.lesson.addedAt ?? '') ||
        a.i - b.i,
    )
    .map((x) => x.lesson)
}

async function loadBundledCatalog(): Promise<LessonSummary[]> {
  const load = catalog['../mocks/lessons/index.json']
  if (!load) throw new Error('Lesson catalog is missing')
  return sortByAddedAt(await load())
}

/** Каталог бекенду або null (помилка чи порожній). */
async function fetchBackendCatalog(): Promise<LessonSummary[] | null> {
  try {
    const list = await apiFetch<BackendLesson[]>('/content/lessons')
    if (!list.length) return null
    return sortByAddedAt(list.map((lesson) => ({
      ...lesson,
      cover: lesson.cover ?? '',
      durationSec: lesson.durationSec ?? undefined,
      addedAt: lesson.addedAt ?? undefined,
      videoUrl: lesson.videoUrl ?? undefined,
    })))
  } catch {
    return null
  }
}

async function loadBackendCatalog(): Promise<LessonSummary[]> {
  const backend = fetchBackendCatalog()
  const fast = await within(backend)
  if (fast) return fast
  const cache = lessonsCache
  const bundled = await loadBundledCatalog()
  if (fast === null) {
    // Помилка: наступний виклик спробує бекенд знову.
    lessonsCache = null
  } else {
    // Бекенд прокидається: перше відео з вбудованого каталогу. Коли бекенд відповість, наступні виклики
    // отримають його каталог разом із вбудованими уроками, тож уже відкритий урок лишається в стрічці.
    void backend.then((list) => {
      if (list && lessonsCache === cache) {
        const known = new Set(list.map((l) => l.id))
        lessonsCache = Promise.resolve([...list, ...bundled.filter((l) => !known.has(l.id))])
      }
    })
  }
  return bundled
}

export function getLessons(): Promise<LessonSummary[]> {
  if (import.meta.env.VITE_MOCK_LESSONS === 'true') return loadBundledCatalog()
  return lessonsCache ??= loadBackendCatalog()
}

export function resetLessonsCache(): void {
  lessonsCache = null
}

/** Перший доступний урок стрічки (закріплений або найновіший, без comingSoon) або null, якщо таких немає. */
export async function getLatestLessonId(): Promise<string | null> {
  return (await getLessons()).find((l) => !l.comingSoon)?.id ?? null
}
