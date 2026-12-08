import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { TabBar } from '../components/TabBar'
import { formatTime } from '../features/dictionary/formatTime'
import { AudioButton, Icon, StatusDot } from '../features/dictionary/parts'
import { useDictionary } from '../features/dictionary/useDictionary'
import { localize, translate } from '../i18n/localize'
import { useUserStore } from '../store/useUserStore'
import { LessonCover } from '../components/LessonCover'

export function DictionaryWordPage() {
  const { lessonId = '', gapId = '' } = useParams()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const lang = useUserStore((s) => s.interfaceLanguage)
  const signedIn = useUserStore((s) => s.account !== null)
  const state = useDictionary()

  if (!signedIn) return <Navigate to="/dictionary" replace />

  const lesson = state.status === 'ready' ? state.lessons.find((l) => l.id === lessonId) : undefined
  const entry = lesson?.entries.find((e) => e.gapId === gapId)

  return (
    <>
      <main className="page page--with-tabbar dict">
        <div className="dict-detail__bar">
          <Link className="dict-detail__back" to="/dictionary" aria-label={t('dictionary.back')}>
            <Icon name="back" />
          </Link>
          <span className="dict-detail__label">{t('dictionary.detail.title')}</span>
          {entry && (
            <span className={`dict-pill dict-pill--${entry.status}`}>
              <StatusDot status={entry.status} />
              {t(`dictionary.status.${entry.status}`)}
            </span>
          )}
        </div>

        {state.status === 'loading' && <p className="muted">{t('app.loading')}</p>}
        {state.status === 'error' && <p className="notice notice--error">{t('app.error')}</p>}
        {state.status === 'ready' && !entry && (
          <div className="stack">
            <p className="notice notice--error">{t('dictionary.detail.notFound')}</p>
            <Link className="btn" to="/dictionary">
              {t('dictionary.back')}
            </Link>
          </div>
        )}

        {entry && lesson && (
          <>
            <section className="dict-detail__word">
              <div className="row">
                <h1>{entry.answer}</h1>
                <span className="spacer" />
                <AudioButton text={entry.answer} large />
              </div>
              {translate(entry.translation, lang) && <p className="dict-detail__tr">{translate(entry.translation, lang)}</p>}
            </section>

            <section className="dict-detail__sentence">
              <p className="dict-detail__eyebrow">{t('dictionary.detail.inContext')}</p>
              <p className="dict-detail__text">
                {entry.context} <mark>{entry.answer}</mark>
              </p>
              <AudioButton text={`${entry.context} ${entry.answer}`} />
            </section>

            {entry.practiceCount > 0 && (
              <section className="dict-detail__stats">
                <div>
                  <strong>{entry.practiceCount}</strong>
                  <span>{t('dictionary.detail.repeats')}</span>
                </div>
                {entry.lastPracticedAt && (
                  <div>
                    <strong>{new Date(entry.lastPracticedAt).toLocaleDateString(lang)}</strong>
                    <span>{t('dictionary.detail.lastPracticed')}</span>
                  </div>
                )}
              </section>
            )}

            <section className="stack">
              <p className="dict-detail__eyebrow">{t('dictionary.detail.source')}</p>
              <div className="dict-source">
                <LessonCover className="dict-source__cover" video={lesson.video} cover={lesson.cover} />
                <div className="dict-source__body">
                  <strong>{localize(lesson.title, lang)}</strong>
                  <span className="muted">{t('dictionary.detail.atTime', { time: formatTime(entry.pauseAt) })}</span>
                </div>
              </div>
            </section>

            <button
              type="button"
              className="btn btn--primary btn--block"
              onClick={() => navigate(`/lesson/${entry.lessonId}`, { state: { gapId: entry.gapId } })}
            >
              <Icon name="mic" size={18} />
              {t('dictionary.detail.practice')}
            </button>
          </>
        )}
      </main>
      <TabBar />
    </>
  )
}
