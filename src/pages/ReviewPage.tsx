import { useCallback, useEffect, useReducer, useRef, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { trackReviewAnswered, trackReviewShown } from '../api/analytics'
import { practiceWords } from '../api/dictionary'
import { evaluateTypedAnswer } from '../api/evaluateAnswer'
import { TabBar } from '../components/TabBar'
import { MicButton } from '../features/player/MicButton'
import { SpeakModeDialog } from '../features/player/SpeakModeDialog'
import { reviewRouteState } from '../features/review/feedReview'
import { getDueReview, type DueReview } from '../features/review/getDueReview'
import { initialReviewState, reviewReducer } from '../features/review/reviewReducer'
import { nextIntervalDays } from '../features/review/schedule'
import { localize } from '../i18n/localize'
import type { Verdict } from '../lib/matchAnswer'
import { useUserStore } from '../store/useUserStore'

function ReviewQuiz({ review, accountId, onContinue }: { review: DueReview; accountId: string; onContinue: () => void }) {
  const { t } = useTranslation()
  const lang = useUserStore((s) => s.interfaceLanguage)
  const speakMode = useUserStore((s) => s.speakMode)
  const [state, dispatch] = useReducer(reviewReducer, initialReviewState)
  const [typing, setTyping] = useState(() => ['denied', 'unsupported'].includes(useUserStore.getState().micPermission))
  const [text, setText] = useState('')
  const [signInNeeded, setSignInNeeded] = useState(false)
  const shown = useRef(false)
  const answered = useRef(false)
  const { entry, gap, title } = review
  const translation = gap.translation[lang === 'es' ? 'en' : lang]
  const days = nextIntervalDays(entry.practiceCount + 1)

  useEffect(() => {
    if (shown.current) return
    shown.current = true
    useUserStore.setState({ lessonsSinceReview: 0 })
    trackReviewShown(entry.lessonId, entry.gapId)
  }, [entry])

  useEffect(() => {
    if (!state.result || answered.current) return
    answered.current = true
    trackReviewAnswered(state.result, entry.lessonId, entry.gapId)
    if (state.result === 'correct') {
      void practiceWords(accountId, [{ lessonId: entry.lessonId, gapId: entry.gapId }], true)
        .catch((error) => console.warn('Review practice was not saved; it will remain due', error))
    }
  }, [state.result, accountId, entry])

  useEffect(() => {
    if (state.result !== 'correct') return
    const timer = window.setTimeout(onContinue, 1400)
    return () => window.clearTimeout(timer)
  }, [state.result, onContinue])

  const onVerdict = useCallback((verdict: Verdict) => dispatch({ type: 'answer', verdict }), [])
  const submitText = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    onVerdict(evaluateTypedAnswer(gap, text))
    setText('')
  }
  const toggleButton = (
    <button type="button" className="icon-btn gap-panel__side-btn" onClick={() => setTyping((value) => !value)}
      aria-label={t(typing ? 'player.speakInstead' : 'player.typeInstead')} title={t(typing ? 'player.speakInstead' : 'player.typeInstead')}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d={typing
          ? 'M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z'
          : 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm0 2v10h16V7H4Zm2 2h2v2H6V9Zm3 0h2v2H9V9Zm3 0h2v2h-2V9Zm3 0h3v2h-3V9ZM6 12h2v2H6v-2Zm3 0h6v2H9v-2Zm7 0h2v2h-2v-2Z'} />
      </svg>
    </button>
  )
  const skipButton = (
    <button type="button" className="icon-btn gap-panel__side-btn" onClick={() => dispatch({ type: 'skip' })}
      aria-label={t('player.skip')} title={t('player.skip')}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d="M6 5.5v13a.75.75 0 0 0 1.14.64l10-6.5a.75.75 0 0 0 0-1.28l-10-6.5A.75.75 0 0 0 6 5.5ZM17 5h2v14h-2z" />
      </svg>
    </button>
  )

  return (
    <main className="review">
      <section className="review__question">
        <p className="review__caption">{t('review.caption', { title: localize(title, lang) })}</p>
        <h1>{t('review.question', { word: translation })}</h1>
      </section>
      <section className={`gap-panel review__panel${state.result ? ` gap-panel--${state.result === 'correct' ? 'correct' : 'revealed'}` : ''}`}
        aria-label={t('review.title')} aria-live="polite">
        {state.result ? (
          <>
            <p className="gap-panel__verdict">{t(state.result === 'correct' ? 'review.correct' : 'review.answer')}</p>
            <p className={`gap-panel__answer${state.result === 'correct' ? ' review__correct' : ''}`} lang="es">{gap.answer}</p>
            <p className="gap-panel__translation">{translation}</p>
            <p>{state.result !== 'correct' ? t('review.repeatTomorrow') : Number.isFinite(days)
              ? t('review.nextReview', { count: days, days }) : t('review.retired')}</p>
            <button type="button" className="btn btn--primary btn--block" onClick={onContinue}>{t('review.continue')}</button>
          </>
        ) : (
          <>
            {state.verdict === 'wrong' && <p className="gap-panel__feedback gap-panel__feedback--wrong" role="status">{t('review.tryAgain')}</p>}
            {state.verdict === 'unclear' && <p className="gap-panel__feedback" role="status">{t('player.unclear')}</p>}
            {typing ? (
              <>
                <form className="gap-panel__form" onSubmit={submitText}>
                  <input className="input" lang="es" value={text} onChange={(event) => setText(event.target.value)}
                    placeholder={t('player.typePlaceholder')} aria-label={t('player.typePlaceholder')}
                    autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="done" autoFocus />
                  <button type="submit" className="btn btn--primary" disabled={!text.trim()}>{t('player.check')}</button>
                </form>
                <div className="mic__row">
                  <div className="mic__side mic__side--start">{toggleButton}</div>
                  <span className="mic__gap" aria-hidden="true" />
                  <div className="mic__side mic__side--end">{skipButton}</div>
                </div>
              </>
            ) : (
              <MicButton lessonId={entry.lessonId} gapId={gap.id} mode={speakMode ?? 'tap'} autoStart={speakMode === 'tap'}
                start={toggleButton} end={skipButton} onVerdict={onVerdict} onDenied={() => setTyping(true)}
                onSignInRequired={() => { setSignInNeeded(true); setTyping(true) }} />
            )}
            {signInNeeded && <p className="notice mic__notice" role="status">{t('player.voiceSignIn')}</p>}
            {!typing && speakMode === null && <SpeakModeDialog />}
          </>
        )}
      </section>
    </main>
  )
}

export default function ReviewPage() {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const route = reviewRouteState(location.state)
  const accountId = useUserStore((s) => s.account?.id)
  const [loaded, setLoaded] = useState<{ accountId: string; review: DueReview | null } | null>(null)
  const [failed, setFailed] = useState(false)
  const next = route?.next
  const valid = route !== null
  const onContinue = useCallback(() => {
    if (next) navigate(`/lesson/${next}`, { replace: true, state: { enter: 'next' } })
  }, [navigate, next])

  useEffect(() => {
    if (!accountId || !valid) return
    let cancelled = false
    getDueReview(accountId, useUserStore.getState().learnedWords)
      .then((review) => { if (!cancelled) setLoaded({ accountId, review }) })
      .catch((error) => {
        if (cancelled) return
        console.warn('Review could not be loaded', error)
        setFailed(true)
      })
    return () => { cancelled = true }
  }, [accountId, valid, location.key])

  if (!route || !accountId || (loaded?.accountId === accountId && !loaded.review)) return <Navigate to="/app" replace />

  return (
    <>
      {loaded?.accountId === accountId && loaded.review
        ? <ReviewQuiz key={`${location.key}:${accountId}`} review={loaded.review} accountId={accountId} onContinue={onContinue} />
        : <main className="page page--with-tabbar">
            <p role="status">{t(failed ? 'app.error' : 'app.loading')}</p>
            {failed && <button type="button" className="btn btn--primary" onClick={onContinue}>{t('review.continue')}</button>}
          </main>}
      <TabBar />
    </>
  )
}
