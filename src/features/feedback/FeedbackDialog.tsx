import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { FEEDBACK_MAX_LENGTH, FEEDBACK_RATINGS, sendFeedback, type Feedback } from '../../api/feedback'
import { Segmented } from '../../components/Segmented'

interface FeedbackDialogProps {
  source: Feedback['source']
  lessonId?: string
  onClose: () => void
}

type SendState = 'idle' | 'busy' | 'error' | 'done'

/** Відгук про застосунок: оцінка 1–5 і необов'язковий коментар. Портал у body: стрічка зсуває сторінки transform-ом. */
export function FeedbackDialog({ source, lessonId, onClose }: FeedbackDialogProps) {
  const { t } = useTranslation()
  const [rating, setRating] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [state, setState] = useState<SendState>('idle')
  const dialog = useRef<HTMLDivElement>(null)

  useEffect(() => {
    dialog.current?.focus()
  }, [])

  const submit = async () => {
    if (rating === null) return
    setState('busy')
    try {
      await sendFeedback({ rating, message, source, lessonId })
      setState('done')
    } catch {
      setState('error')
    }
  }

  const close = () => {
    if (state !== 'busy') onClose()
  }

  return createPortal(
    <div className="dialog-backdrop dialog-backdrop--center" onClick={close}>
      <div
        ref={dialog}
        tabIndex={-1}
        className="dialog feedback"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && close()}
      >
        <h2 id="feedback-title" className="section-title">
          {t(state === 'done' ? 'feedback.thanksTitle' : 'feedback.title')}
        </h2>
        {state === 'done' ? (
          <>
            <p className="muted" role="status">{t('feedback.thanksBody')}</p>
            <button type="button" className="btn btn--primary btn--block" onClick={onClose}>
              {t('app.close')}
            </button>
          </>
        ) : (
          <>
            <div className="field">
              <span className="field__label">{t('feedback.ratingLabel')}</span>
              <Segmented
                label={t('feedback.ratingLabel')}
                value={rating ?? 0}
                options={FEEDBACK_RATINGS.map((r) => ({ value: r, label: String(r) }))}
                onChange={setRating}
              />
              <span className="field__hint feedback__scale">
                <span>{t('feedback.ratingLow')}</span>
                <span>{t('feedback.ratingHigh')}</span>
              </span>
            </div>
            <label className="field">
              <span className="field__label">{t('feedback.messageLabel')}</span>
              <textarea
                className="input"
                rows={4}
                maxLength={FEEDBACK_MAX_LENGTH}
                placeholder={t('feedback.messagePlaceholder')}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            {state === 'error' && (
              <p className="notice notice--error" role="alert">
                {t('feedback.error')}
              </p>
            )}
            <div className="row">
              <button type="button" className="btn spacer" disabled={state === 'busy'} onClick={onClose}>
                {t('feedback.later')}
              </button>
              <button
                type="button"
                className="btn btn--primary spacer"
                disabled={rating === null || state === 'busy'}
                onClick={() => void submit()}
              >
                {state === 'busy' ? t('feedback.sending') : t('feedback.send')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
