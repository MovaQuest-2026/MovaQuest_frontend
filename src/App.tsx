import { Suspense, lazy, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useBackendSession, useGoogleErrorReturn } from './features/account/useBackendSession'
import { useOnboardingCheck } from './features/account/useOnboardingCheck'
import { useProfileSync } from './features/account/useProfileSync'
import { useProgressSync } from './features/account/useProgressSync'
import { useReactionsSync } from './features/account/useReactionsSync'
import { useUserStore } from './store/useUserStore'
import { useSyncLanguage } from './i18n/useSyncLanguage'
import { useSyncTheme } from './lib/useSyncTheme'
import { LandingPage } from './landing/LandingPage'
import { AuthPage } from './pages/AuthPage'
import { AuthCallbackPage } from './pages/AuthCallbackPage'
import { LatestLessonPage } from './pages/LatestLessonPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { DictionaryPage } from './pages/DictionaryPage'
import { DictionaryWordPage } from './pages/DictionaryWordPage'
import { LessonsPage } from './pages/LessonsPage'
import { LessonPlayerPage } from './pages/LessonPlayerPage'
import { LessonResultPage } from './pages/LessonResultPage'
import { ProfilePage } from './pages/ProfilePage'

// Клікабельний прототип напрямків продукту: окремий лінивий чанк зі своїми стилями й стором.
const PrototypeApp = lazy(() => import('./prototype/PrototypeApp'))
// Політика конфіденційності: довгі тексти трьома мовами, тож окремий лінивий чанк.
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'))
const ReviewPage = lazy(() => import('./pages/ReviewPage'))

// Хто зареєструвався, але не завершив онбординг, бачить його знову на будь-якій сторінці застосунку.
// Гостей це не стосується: вхід необов'язковий.
function FinishOnboarding({ children }: { children: ReactNode }) {
  const pending = useUserStore((s) => s.account !== null && s.onboardingPending)
  const { pathname, search } = useLocation()
  return pending ? <Navigate to="/onboarding" replace state={{ from: pathname + search }} /> : children
}

const app = (page: ReactNode) => <FinishOnboarding>{page}</FinishOnboarding>

function App() {
  useSyncLanguage()
  useSyncTheme()
  useProfileSync()
  useReactionsSync()
  useProgressSync()
  useOnboardingCheck()
  useBackendSession()
  useGoogleErrorReturn()
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/auth" element={<AuthPage />} />
      {/* Сюди бекенд повертає після входу через Google. */}
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      {/* Вхід необов'язковий: відео відкривається одразу. Увійти можна з профілю або з підказки над відео; онбординг іде після реєстрації. */}
      <Route path="/onboarding" element={<OnboardingPage />} />
      {/* Публічна, без онбордингу: на неї посилаються лендінг, /auth, профіль і Google Play. */}
      <Route
        path="/privacy"
        element={
          <Suspense fallback={null}>
            <PrivacyPage />
          </Suspense>
        }
      />
      {/* /app, /lesson і «Головна» відкривають найновіше відео. */}
      <Route path="/app" element={app(<LatestLessonPage />)} />
      <Route path="/home" element={app(<LatestLessonPage />)} />
      <Route path="/lesson" element={app(<LatestLessonPage />)} />
      <Route path="/lessons" element={app(<LessonsPage />)} />
      <Route path="/dictionary" element={app(<DictionaryPage />)} />
      <Route path="/review" element={app(<Suspense fallback={null}><ReviewPage /></Suspense>)} />
      <Route path="/dictionary/:lessonId/:gapId" element={app(<DictionaryWordPage />)} />
      <Route path="/lesson/:lessonId" element={app(<LessonPlayerPage />)} />
      <Route path="/lesson/:lessonId/result" element={app(<LessonResultPage />)} />
      <Route path="/profile" element={app(<ProfilePage />)} />
      <Route
        path="/prototype/*"
        element={
          <Suspense fallback={null}>
            <PrototypeApp />
          </Suspense>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
