import type { AppRoute } from './Navbar'

interface HowItWorksPageProps {
  onNavigate: (route: AppRoute) => void
}

export function HowItWorksPage({ onNavigate }: HowItWorksPageProps) {
  const steps = [
    {
      num: '01',
      title: 'Choose a Branch & Service',
      desc: 'Select your preferred location and pick the service you need—such as Cash Deposit, Withdrawal, or Account Inquiry.',
    },
    {
      num: '02',
      title: 'Pick an Available Time',
      desc: 'Browse open counter windows for the day and choose the time that fits your schedule.',
    },
    {
      num: '03',
      title: 'Receive Your Ticket Code',
      desc: 'Enter your name and phone number to get a short booking code (such as BMS-4829) along with your check-in deadline.',
    },
    {
      num: '04',
      title: 'Arrive & Check In',
      desc: 'Visit the counter during your window and share your code with staff to be served right away.',
    },
  ]

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <div className="text-center">
        <span className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
          How It Works
        </span>
        <h1 className="mt-2 text-3xl font-extrabold text-[#0F172A] sm:text-4xl">
          Four Simple Steps to Faster Service
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-base text-slate-600">
          BookMySlot helps you spend less time waiting in line and more time on what matters.
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-2">
        {steps.map((step) => (
          <div
            key={step.num}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-[#1D4ED8]">
              {step.num}
            </span>
            <h2 className="mt-4 text-lg font-bold text-[#0F172A]">{step.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-12 rounded-2xl bg-[#0F172A] p-8 text-white sm:p-10">
        <h2 className="text-2xl font-bold">On-Time Arrival Policy</h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
          Every booking includes a short grace period after your scheduled start time. If you
          cannot check in before that window closes, your reservation is released automatically so
          another customer can take the spot.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('book')}
            className="rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-600"
          >
            Book a Slot
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reviews')}
            className="rounded-xl border border-slate-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
          >
            Share Feedback
          </button>
        </div>
      </div>
    </div>
  )
}