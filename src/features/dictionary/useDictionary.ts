import { useEffect, useMemo, useState } from 'react'
import { getDictionary, type DictionaryWordStats } from '../../api/dictionary'
import { getLesson } from '../../api/getLesson'
import { getLessons } from '../../api/getLessons'
import { useUserStore } from '../../store/useUserStore'
import type { Lesson, Localized, Translation } from '../../types/lesson'

export type WordStatus = 'learned' | 'missed' | 'new'

export interface DictionaryEntry {
  lessonId: string
  gapId: string
  answer: string
  context: string
  translation: Translation
  pauseAt: number
  status: WordStatus
  practiceCount: number
  lastPracticedAt: string | null
}

export interface DictionaryLesson {
  id: string
  title: Localized
  cover: string
  /** Файлове відео: обкладинка з його першого кадру (LessonCover). */
  video?: string
  entries: DictionaryEntry[]
}

export type DictionaryState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; lessons: DictionaryLesson[]; sample: DictionaryLesson | null }

const NO_STATS = new Map<string, DictionaryWordStats>()

let catalog: Promise<Lesson[]> | null = null

function loadCatalog(): Promise<Lesson[]> {
  catalog ??= getLessons()
    .then((list) => Promise.all(list.filter((l) => !l.comingSoon).map((l) => getLesson(l.id))))
    .catch((error) => {
      catalog = null
      throw error
    })
  return catalog
}

export function useDictionary(): DictionaryState {
  const [load, setLoad] = useState<{ status: 'loading' } | { status: 'error' } | { status: 'ready'; lessons: Lesson[] }>({
    status: 'loading',
  })
  const accountId = useUserStore((s) => s.account?.id ?? null)
  const signedIn = accountId !== null
  const [stats, setStats] = useState<Map<string, DictionaryWordStats>>(new Map())
  const completed = useUserStore((s) => s.completedLessons)
  const learned = useUserStore((s) => s.learnedWords)
  const active = useUserStore((s) => s.activeLessons)

  useEffect(() => {
    let cancelled = false
    loadCatalog()
      .then((lessons) => !cancelled && setLoad({ status: 'ready', lessons }))
      .catch(() => !cancelled && setLoad({ status: 'error' }))
    return () => {
      cancelled = true
    }
  }, [])

  const learnedCount = Object.values(learned).reduce((sum, gaps) => sum + gaps.length, 0)

  useEffect(() => {
    if (accountId === null) return
    let cancelled = false
    getDictionary(accountId)
      .then((d) => !cancelled && setStats(new Map(d.items.map((w) => [`${w.lessonId}/${w.gapId}`, w]))))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [accountId, learnedCount])

  return useMemo<DictionaryState>(() => {
    if (load.status !== 'ready') return load
    const wordStats = signedIn ? stats : NO_STATS
    const met = new Set([...Object.keys(completed), ...Object.keys(active), ...Object.keys(learned)])

    const build = (lesson: Lesson): DictionaryLesson => ({
      id: lesson.id,
      title: lesson.title,
      cover: lesson.cover,
      video: lesson.video.type === 'file' ? lesson.video.src : undefined,
      entries: lesson.gaps.map((gap) => {
        const attempted = active[lesson.id]?.machine.results.some((r) => r.gapId === gap.id) || Boolean(completed[lesson.id])
        const status: WordStatus = learned[lesson.id]?.includes(gap.id) ? 'learned' : attempted ? 'missed' : 'new'
        return {
          lessonId: lesson.id,
          gapId: gap.id,
          answer: gap.answer,
          context: gap.context,
          translation: gap.translation,
          pauseAt: gap.pauseAt,
          status,
          practiceCount: wordStats.get(`${lesson.id}/${gap.id}`)?.practiceCount ?? (status === 'learned' ? 1 : 0),
          lastPracticedAt: wordStats.get(`${lesson.id}/${gap.id}`)?.lastPracticedAt ?? null,
        }
      }),
    })

    return {
      status: 'ready',
      lessons: signedIn ? load.lessons.filter((l) => met.has(l.id)).map(build) : [],
      sample: load.lessons[0] ? build(load.lessons[0]) : null,
    }
  }, [load, signedIn, completed, learned, active, stats])
}
