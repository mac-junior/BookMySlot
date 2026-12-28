import { useState } from 'react'
import { BookingPage } from './components/BookingPage'
import { HowItWorksPage } from './components/HowItWorksPage'
import { LandingPage } from './components/LandingPage'
import { Navbar, type AppRoute } from './components/Navbar'
import { ReviewsPage } from './components/ReviewsPage'

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home')
  const [selectedSlug, setSelectedSlug] = useState<string | undefined>(undefined)

  function handleNavigate(nextRoute: AppRoute, institutionSlug?: string) {
    if (institutionSlug) setSelectedSlug(institutionSlug)
    setRoute(nextRoute)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <Navbar currentRoute={route} onNavigate={handleNavigate} />

      <main className="flex-1">
        {route === 'home' && <LandingPage onNavigate={handleNavigate} />}
        {route === 'how-it-works' && <HowItWorksPage onNavigate={handleNavigate} />}
        {route === 'reviews' && <ReviewsPage />}
        {route === 'book' && <BookingPage initialSlug={selectedSlug} />}
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        BookMySlot · Queue &amp; Appointment Platform for Institutions
      </footer>
    </div>
  )
}