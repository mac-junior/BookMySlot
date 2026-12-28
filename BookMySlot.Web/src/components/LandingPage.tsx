import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { InstitutionSummary } from '../types/api'
import type { AppRoute } from './Navbar'
import { Spinner } from './Spinner'

interface LandingPageProps {
  onNavigate: (route: AppRoute, institutionSlug?: string) => void
}

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=2000&q=80'

const SECTORS = [
  {
    name: 'Banks & Microfinance',
    detail: 'Deposits, withdrawals, card pickups, and account onboarding.',
  },
  {
    name: 'Hospitals & Clinics',
    detail: 'Outpatient check-ins, lab draws, pharmacy windows, and triage.',
  },
  {
    name: 'Schools & Universities',
    detail: 'Admissions desks, transcript requests, bursar queues, and advising.',
  },
  {
    name: 'Public & Service Desks',
    detail: 'Any organization managing walk-ins, counters, or timed appointments.',
  },
]

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [institutions, setInstitutions] = useState<InstitutionSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [busyAction, setBusyAction] = useState<string | null>(null)

  useEffect(() => {
    api
      .getInstitutions()
      .then(setInstitutions)
      .catch(() => setInstitutions([]))
      .finally(() => setLoading(false))
  }, [])

  function navigateWithSpinner(actionKey: string, route: AppRoute, slug?: string) {
    setBusyAction(actionKey)
    window.setTimeout(() => {
      onNavigate(route, slug)
      setBusyAction(null)
    }, 180)
  }

  return (
    <div className="bg-[#F8FAFC]">
      {/* Dark Shadowy Hero */}
      <section className="relative overflow-hidden bg-[#0F172A]">
        <img
          src={HERO_IMAGE}
          alt="Multi-use service center architecture"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0F172A]/85 via-[#0F172A]/75 to-[#0F172A]/95" />

        <div className="relative mx-auto max-w-6xl px-4 py-28 sm:px-6 sm:py-36">
          <div className="max-w-2xl">
            <span className="inline-flex items-center rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-blue-200">
              Multi-Sector Queue Infrastructure
            </span>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
              Queue Smarter Across <span className="text-blue-400">Every Space</span>
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-slate-300">
              BookMySlot lets hospitals, clinics, schools, banks, and service desks publish timed
              slots—so people book ahead, check in with a code, and skip crowded waiting rooms.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => navigateWithSpinner('hero-book', 'book')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-7 py-3.5 text-base font-semibold text-white shadow-lg shadow-blue-900/40 transition hover:bg-blue-600 disabled:opacity-80"
              >
                {busyAction === 'hero-book' && <Spinner />}
                Book a Slot
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => navigateWithSpinner('hero-how', 'how-it-works')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-500/60 bg-white/5 px-6 py-3.5 text-base font-semibold text-white backdrop-blur-sm transition hover:bg-white/10 disabled:opacity-80"
              >
                {busyAction === 'hero-how' && <Spinner />}
                How It Works
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Sectors */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mb-8 max-w-2xl">
          <h2 className="text-2xl font-bold text-[#0F172A]">Built for Any Line</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            One scheduling and check-in model adaptable to any institution with counters, rooms, or
            service windows.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SECTORS.map((sector) => (
            <div
              key={sector.name}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h3 className="text-base font-bold text-[#0F172A]">{sector.name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{sector.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              title: 'Conflict-Free Reservations',
              body: 'Concurrent bookings resolve cleanly so two visitors cannot be assigned the same counter window.',
            },
            {
              title: 'Grace-Window Auto-Release',
              body: 'Unclaimed slots reopen automatically after the grace period, keeping throughput moving for people waiting.',
            },
            {
              title: 'Frictionless Ticket Codes',
              body: 'Visitors book with minimal details and verify status or check in using a short reference code.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h2 className="text-lg font-bold text-[#0F172A]">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Live Directory */}
      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold text-[#0F172A]">Live Onboarded Locations</h2>
            <p className="mt-1 text-sm text-slate-600">
              Organizations currently accepting online slots—starting with our pilot partner.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('book')}
            className="text-sm font-semibold text-[#1D4ED8] hover:underline"
          >
            Open booking desk →
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
            <Spinner className="h-4 w-4 text-[#1D4ED8]" />
            Loading onboarded locations...
          </div>
        ) : institutions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            No locations are publishing slots right now.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {institutions.map((inst) => (
              <div
                key={inst.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      Pilot Partner
                    </span>
                    <h3 className="mt-2 text-lg font-bold text-[#0F172A]">{inst.name}</h3>
                    <p className="mt-1 text-sm text-slate-600">{inst.location}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{inst.companyPhone}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
                    {inst.availableSlotsToday} open today
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => navigateWithSpinner(`branch-${inst.slug}`, 'book', inst.slug)}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-80"
                >
                  {busyAction === `branch-${inst.slug}` && <Spinner />}
                  Reserve a Slot
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}