import { useEffect } from 'react'

export interface SidebarNavItem<T extends string = string> {
  key: T
  label: string
  caption?: string
  badge?: string
  badgeTone?: 'default' | 'warning'
}

interface SidebarProps<T extends string> {
  ariaLabel?: string
  items: ReadonlyArray<SidebarNavItem<T>>
  activeKey: T
  onSelect: (key: T) => void
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onMobileOpenChange: (open: boolean) => void
  header?: React.ReactNode
  footer?: React.ReactNode
}

export function Sidebar<T extends string>({
  ariaLabel = 'Sidebar Navigation',
  items,
  activeKey,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onMobileOpenChange,
  header,
  footer,
}: SidebarProps<T>) {
  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onMobileOpenChange(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen, onMobileOpenChange])

  const activeItem = items.find((i) => i.key === activeKey)

  function handleSelect(key: T) {
    onSelect(key)
    onMobileOpenChange(false)
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between gap-4 px-3 py-4 lg:py-5">
      <div className="space-y-4">
        {header && !collapsed && <div>{header}</div>}

        <div className="flex items-center justify-between px-2">
          {!collapsed && (
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Navigation
            </span>
          )}

          {/* Mobile close */}
          <button
            type="button"
            onClick={() => onMobileOpenChange(false)}
            aria-label="Close navigation menu"
            className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden"
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>

          {/* Desktop collapse */}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-[#0F172A] lg:inline-flex ${
              collapsed ? 'mx-auto' : ''
            }`}
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className={`h-4 w-4 transition-transform duration-200 ${
                collapsed ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12.5 5l-5 5 5 5" />
            </svg>
          </button>
        </div>

        <nav aria-label={ariaLabel} className="flex flex-col gap-1.5">
          {items.map((item) => {
            const active = activeKey === item.key
            const initial = item.label.trim().charAt(0).toUpperCase() || '?'

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  collapsed ? 'lg:justify-center lg:px-2' : 'justify-between'
                } ${
                  active
                    ? 'bg-[#1D4ED8] text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {collapsed ? (
                  <>
                    <span className="text-sm font-semibold lg:hidden">{item.label}</span>
                    <span className="relative hidden h-8 w-8 items-center justify-center rounded-lg text-xs font-extrabold lg:flex">
                      {initial}
                      {item.badge && (
                        <span
                          className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ${
                            active
                              ? 'bg-white ring-[#1D4ED8]'
                              : item.badgeTone === 'warning'
                              ? 'bg-amber-500 ring-white'
                              : 'bg-[#1D4ED8] ring-white'
                          }`}
                        />
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{item.label}</div>
                      {item.caption && (
                        <div
                          className={`truncate text-[11px] ${
                            active ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {item.caption}
                        </div>
                      )}
                    </div>

                    {item.badge && (
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : item.badgeTone === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {footer && !collapsed && (
        <div className="border-t border-slate-100 pt-3">{footer}</div>
      )}
    </div>
  )

  return (
    <>
      {/* Mobile compact bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <button
          type="button"
          onClick={() => onMobileOpenChange(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
        >
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
            <path strokeLinecap="round" d="M3 5.5h14M3 10h14M3 14.5h14" />
          </svg>
          <span>Menu</span>
        </button>

        <span className="truncate text-sm font-bold text-[#0F172A]">
          {activeItem?.label ?? 'Desk'}
        </span>
      </div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={() => onMobileOpenChange(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 h-full w-72 max-w-[82vw] overflow-y-auto bg-white shadow-xl">
            {navContent}
          </aside>
        </div>
      )}

      {/* Desktop sticky rail */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200 bg-white transition-[width] duration-200 lg:sticky lg:top-0 lg:block lg:h-screen ${
          collapsed ? 'lg:w-20' : 'lg:w-64'
        }`}
      >
        {navContent}
      </aside>
    </>
  )
}