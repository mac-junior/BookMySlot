export type AppRoute = 'home' | 'how-it-works' | 'reviews' | 'book' | 'desk' | 'ops'

interface NavbarProps {
  currentRoute: AppRoute
  onNavigate: (route: AppRoute) => void
}

export function Navbar({ currentRoute, onNavigate }: NavbarProps) {
  const navItems: { id: AppRoute; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'how-it-works', label: 'How It Works' },
    { id: 'reviews', label: 'Reviews' },
  ]

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-left"
        >
          <img
            src="/favicon.svg"
            alt="BookMySlot Logo"
            className="h-9 w-9 rounded-lg shadow-sm"
          />
          <div>
            <span className="block text-base font-bold tracking-tight text-[#0F172A]">
              BookMySlot
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
              Smart Appointment Scheduling
            </span>
          </div>
        </button>

        <nav className="flex items-center gap-1 sm:gap-2">
          {navItems.map((item) => {
            const active = currentRoute === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-slate-100 text-[#0F172A]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </nav>

        <button
          type="button"
          onClick={() => onNavigate('book')}
          className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
        >
          Book a Slot
        </button>
      </div>
    </header>
  )
}