import type { LessonSummary } from '../types/catalog'
import { apiFetch } from './http'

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

/**
 * Закріплені (pinned) першими, далі найновіші; з однаковою датою — у порядку каталогу. Без дати — в кінці.
 */
export function sortByAddedAt(list: LessonSummary[]): LessonSummary[] {
  return list
    .map((lesson, i) => ({ lesson, i }))
    .sort(
      (a, b) =>
        Number(!!b.lesson.pinned) - Number(!!a.lesson.pinned) ||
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

async function loadBackendCatalog(): Promise<LessonSummary[]> {
  try {
    const list = await apiFetch<BackendLesson[]>('/content/lessons')
    if (list.length) {
      return sortByAddedAt(list.map((lesson) => ({
        ...lesson,
        cover: lesson.cover ?? '',
        durationSec: lesson.durationSec ?? undefined,
        addedAt: lesson.addedAt ?? undefined,
        videoUrl: lesson.videoUrl ?? undefined,
      })))
    }
  } catch {
    lessonsCache = null
    return loadBundledCatalog()
  }
  lessonsCache = null
  return loadBundledCatalog()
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
