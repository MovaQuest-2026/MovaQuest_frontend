import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { getAnalyticsConsent, setAnalyticsConsent } from '../api/analytics'

// Банер згоди на аналітику: до натискання «Погодитись» GA4 не вантажиться.
export function ConsentBanner() {
  const { t } = useTranslation()
  const [answered, setAnswered] = useState(() => getAnalyticsConsent() !== null)
  if (answered) return null
  const choose = (granted: boolean) => {
    setAnalyticsConsent(granted)
    setAnswered(true)
  }
  return (
    <div className="consent" role="dialog" aria-label={t('consent.title')}>
      <p className="consent__text">
        {t('consent.body')} <Link to="/privacy">{t('consent.privacy')}</Link>
      </p>
      <div className="consent__actions">
        <button type="button" className="consent__btn" onClick={() => choose(false)}>{t('consent.decline')}</button>
        <button type="button" className="consent__btn consent__btn--primary" onClick={() => choose(true)}>{t('consent.accept')}</button>
      </div>
    </div>
  )
}
