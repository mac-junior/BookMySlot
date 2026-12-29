import { useEffect, useState } from 'react'
import { BookingPage } from './components/BookingPage'
import { HowItWorksPage } from './components/HowItWorksPage'
import { InstitutionPortalPage } from './components/InstitutionPortalPage'
import { LandingPage } from './components/LandingPage'
import { Navbar, type AppRoute } from './components/Navbar'
import { ReviewsPage } from './components/ReviewsPage'
import type { AuthResponse } from './types/api'

const AUTH_STORAGE_KEY = 'bookmyslot_staff_auth'
const DESK_HASH = import.meta.env.VITE_DESK_HASH ?? '#desk-staff'

function getInitialRoute(): AppRoute {
  return window.location.hash === DESK_HASH ? 'desk' : 'home'
}

function loadStoredAuth(): AuthResponse | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as AuthResponse) : null
  } catch {
    return null
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getInitialRoute)
  const [selectedSlug, setSelectedSlug] = useState<string | undefined>(undefined)
  const [auth, setAuth] = useState<AuthResponse | null>(loadStoredAuth)

  useEffect(() => {
    const handleHashChange = () => {
      if (window.location.hash === DESK_HASH) {
        setRoute('desk')
      }
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  function handleNavigate(nextRoute: AppRoute, institutionSlug?: string) {
    if (institutionSlug) setSelectedSlug(institutionSlug)
    if (nextRoute !== 'desk' && window.location.hash === DESK_HASH) {
      history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    setRoute(nextRoute)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleAuthChange(nextAuth: AuthResponse | null) {
    setAuth(nextAuth)
    if (nextAuth) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextAuth))
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      {route !== 'desk' && <Navbar currentRoute={route} onNavigate={handleNavigate} />}

      <main className="flex-1">
        {route === 'home' && <LandingPage onNavigate={handleNavigate} />}
        {route === 'how-it-works' && <HowItWorksPage onNavigate={handleNavigate} />}
        {route === 'reviews' && <ReviewsPage />}
        {route === 'book' && <BookingPage initialSlug={selectedSlug} />}

        {route === 'desk' && (
          <InstitutionPortalPage
            auth={auth}
            onAuthChange={handleAuthChange}
            onBackToPublic={() => handleNavigate('home')}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        BookMySlot · Queue &amp; Appointment Platform for Institutions
      </footer>
    </div>
  )
}