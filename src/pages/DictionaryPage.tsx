import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { TabBar } from '../components/TabBar'
import { AudioButton, Icon, StatusDot } from '../features/dictionary/parts'
import { useDictionary, type DictionaryEntry, type DictionaryLesson } from '../features/dictionary/useDictionary'
import { localize, translate } from '../i18n/localize'
import { normalize } from '../lib/matchAnswer'
import { useUserStore } from '../store/useUserStore'
import { LessonCover } from '../components/LessonCover'

type Filter = 'all' | 'learned' | 'toLearn'
type Sort = 'lesson' | 'alpha'

const FILTERS: Filter[] = ['all', 'learned', 'toLearn']

export function DictionaryPage() {
  const { t } = useTranslation()
  const signedIn = useUserStore((s) => s.account !== null)
  const state = useDictionary()
  const total = state.status === 'ready' ? state.lessons.reduce((n, l) => n + l.entries.length, 0) : 0

  return (
    <>
      <main className="page page--with-tabbar dict">
        <header className="dict__head">
          <h1 className="page__title">
            {t('dictionary.title')}
            {total > 0 && <span className="dict__count">{total}</span>}
          </h1>
          <span className="dict__book" aria-hidden="true">
            <Icon name="book" size={22} />
          </span>
        </header>

        {state.status === 'loading' && <Skeleton />}
        {state.status === 'error' && <p className="notice notice--error">{t('app.error')}</p>}
        {state.status === 'ready' && !signedIn && <Guest sample={state.sample} />}
        {state.status === 'ready' && signedIn && total === 0 && <Empty />}
        {state.status === 'ready' && signedIn && total > 0 && <WordList lessons={state.lessons} />}
      </main>
      <TabBar />
    </>
  )
}

function WordList({ lessons }: { lessons: DictionaryLesson[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const lang = useUserStore((s) => s.interfaceLanguage)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('lesson')

  const all = lessons.flatMap((l) => l.entries)
  const learned = all.filter((e) => e.status === 'learned').length
  const counts: Record<Filter, number> = { all: all.length, learned, toLearn: all.length - learned }
  const next = all.find((e) => e.status !== 'learned')

  const q = normalize(query)
  const matches = (e: DictionaryEntry) =>
    (filter === 'all' || (filter === 'learned') === (e.status === 'learned')) &&
    (q === '' || normalize(e.answer).includes(q) || normalize(translate(e.translation, lang) ?? '').includes(q))

  const groups = lessons.map((l) => ({ lesson: l, entries: l.entries.filter(matches) })).filter((g) => g.entries.length > 0)
  const flat = groups.flatMap((g) => g.entries).sort((a, b) => a.answer.localeCompare(b.answer, 'es'))
  const found = flat.length

  const open = (e: DictionaryEntry) => navigate(`/dictionary/${e.lessonId}/${e.gapId}`)

  return (
    <>
      <div className="dict__progress">
        <div className="dict__progress-text">
          <span>{t('dictionary.progress', { learned, total: all.length })}</span>
          <span>{Math.round((learned / all.length) * 100)}%</span>
        </div>
        <div className="dict__bar" aria-hidden="true">
          <span style={{ width: `${(learned / all.length) * 100}%` }} />
        </div>
      </div>

      <label className="dict__search">
        <Icon name="search" size={19} />
        <input
          type="search"
          value={query}
          placeholder={t(lang === 'es' ? 'dictionary.searchEs' : 'dictionary.search')}
          aria-label={t('dictionary.searchLabel')}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button type="button" className="dict__clear" aria-label={t('dictionary.clear')} onClick={() => setQuery('')}>
            <Icon name="close" size={16} />
          </button>
        )}
      </label>

      <div className="filter-chips" role="group" aria-label={t('lessons.filter.label')}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={`filter-chips__chip${filter === f ? ' is-active' : ''}`}
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
          >
            {t(`dictionary.filter.${f}`)} <span className="dict__chip-count">{counts[f]}</span>
          </button>
        ))}
      </div>

      {next && !q && (
        <button type="button" className="dict-practice" onClick={() => navigate(`/lesson/${next.lessonId}`, { state: { gapId: next.gapId } })}>
          <span className="dict-practice__icon" aria-hidden="true">
            <Icon name="spark" size={22} />
          </span>
          <span className="dict-practice__text">
            <strong>{t('dictionary.practice.title')}</strong>
            <small>{t('dictionary.practice.hint')}</small>
          </span>
          <span className="dict-practice__cta">
            {t('dictionary.practice.cta', { count: counts.toLearn })}
            <Icon name="arrow" size={18} />
          </span>
        </button>
      )}

      <section className="dict__list" aria-label={t('dictionary.title')}>
        <div className="dict__topline">
          <span>{q ? t('dictionary.results', { count: found }) : t('dictionary.yourWords')}</span>
          <label className="dict__sort">
            <span className="dict__sr">{t('dictionary.sortLabel')}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="lesson">{t('dictionary.sort.lesson')}</option>
              <option value="alpha">{t('dictionary.sort.alpha')}</option>
            </select>
          </label>
        </div>

        {found === 0 && (
          <div className="dict-state">
            <span className="dict-state__icon" aria-hidden="true">
              <Icon name="search" size={30} />
            </span>
            <h2>{t('dictionary.noResults.title')}</h2>
            <p className="muted">{t('dictionary.noResults.text')}</p>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setQuery('')
                setFilter('all')
              }}
            >
              {t('dictionary.noResults.clear')}
            </button>
          </div>
        )}

        {found > 0 && sort === 'alpha' && (
          <ul className="dict__rows">
            {flat.map((e) => (
              <Row key={`${e.lessonId}:${e.gapId}`} entry={e} onOpen={open} />
            ))}
          </ul>
        )}

        {found > 0 &&
          sort === 'lesson' &&
          groups.map(({ lesson, entries }) => (
            <div key={lesson.id} className="dict__group">
              <LessonHeader lesson={lesson} />
              <ul className="dict__rows">
                {entries.map((e) => (
                  <Row key={e.gapId} entry={e} onOpen={open} />
                ))}
              </ul>
            </div>
          ))}
      </section>
    </>
  )
}

function LessonHeader({ lesson }: { lesson: DictionaryLesson }) {
  const lang = useUserStore((s) => s.interfaceLanguage)
  const done = lesson.entries.filter((e) => e.status === 'learned').length
  return (
    <div className="dict-lesson">
      <LessonCover className="dict-lesson__cover" video={lesson.video} cover={lesson.cover} />
      <strong>{localize(lesson.title, lang)}</strong>
      <span className="dict-lesson__count">
        {done}/{lesson.entries.length}
      </span>
    </div>
  )
}

function Row({ entry, onOpen }: { entry: DictionaryEntry; onOpen: (e: DictionaryEntry) => void }) {
  const lang = useUserStore((s) => s.interfaceLanguage)
  const tr = translate(entry.translation, lang)
  return (
    <li className="dict-row">
      <button type="button" className="dict-row__info" onClick={() => onOpen(entry)}>
        <span className="dict-row__word">
          {entry.answer}
          <StatusDot status={entry.status} />
        </span>
        {tr && <span className="dict-row__tr">{tr}</span>}
      </button>
      <AudioButton text={entry.answer} />
    </li>
  )
}

function Guest({ sample }: { sample: DictionaryLesson | null }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const lang = useUserStore((s) => s.interfaceLanguage)
  return (
    <>
      <section className="dict-state dict-state--card">
        <span className="dict-state__icon dict-state__icon--accent" aria-hidden="true">
          <Icon name="book" size={30} />
        </span>
        <h2>{t('dictionary.guest.title')}</h2>
        <p className="muted">{t('dictionary.guest.text')}</p>
        <Link className="btn btn--primary btn--block" to="/auth" state={{ from: pathname }}>
          {t('dictionary.guest.cta')}
        </Link>
      </section>
      {sample && (
        <section className="dict__sample" aria-hidden="true">
          <p className="dict__sample-label">{t('dictionary.guest.preview')}</p>
          <LessonHeader lesson={sample} />
          <ul className="dict__rows">
            {sample.entries.slice(0, 3).map((e) => {
              const tr = translate(e.translation, lang)
              return (
                <li key={e.gapId} className="dict-row">
                  <div className="dict-row__info">
                    <span className="dict-row__word">{e.answer}</span>
                    {tr && <span className="dict-row__tr">{tr}</span>}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}

function Empty() {
  const { t } = useTranslation()
  return (
    <section className="dict-state">
      <span className="dict-state__icon dict-state__icon--accent" aria-hidden="true">
        <Icon name="book" size={30} />
      </span>
      <h2>{t('dictionary.empty.title')}</h2>
      <p className="muted">{t('dictionary.empty.text')}</p>
      <Link className="btn btn--primary" to="/app">
        {t('dictionary.empty.cta')}
      </Link>
    </section>
  )
}

function Skeleton() {
  const { t } = useTranslation()
  return (
    <div className="dict__skeleton" role="status" aria-label={t('app.loading')}>
      <span className="dict__skeleton-bar dict__skeleton-bar--search" />
      <span className="dict__skeleton-bar dict__skeleton-bar--chips" />
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className="dict__skeleton-bar" />
      ))}
    </div>
  )
}
