import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, resolveAssetUrl } from '../lib/api'
import type {
  AuthResponse,
  BillingPlanId,
  InstitutionBooking,
  InstitutionProfile,
  ServiceItem,
} from '../types/api'
import { Sidebar, type SidebarNavItem } from './Sidebar'
import { Spinner } from './Spinner'

interface BranchDeskPageProps {
  auth: AuthResponse
  onSignOut: () => void
  onBackToPublic: () => void
}

type DeskTab = 'queue' | 'slots' | 'services' | 'billing' | 'profile'

const DURATION_PRESETS = [5, 10, 15, 20, 30, 45, 60]
const FREEZE_DURATION_OPTIONS = [7, 14, 30, 60, 90]

const BILLING_PLANS: ReadonlyArray<{
  id: BillingPlanId
  name: string
  cadence: string
  badge: string
  description: string
  features: ReadonlyArray<string>
}> = [
  {
    id: 'daily',
    name: 'Daily Pass',
    cadence: 'per day',
    badge: 'Flexible',
    description: 'Best for peak days, special drives, or low-volume offices.',
    features: [
      'Unlimited queue tickets for 24 hours',
      'All configured branch services',
      'Live check-in & grace window tracking',
    ],
  },
  {
    id: 'monthly',
    name: 'Monthly Plan',
    cadence: 'per month',
    badge: 'Most Popular',
    description: 'Built for banks, clinics, and branches operating daily queues.',
    features: [
      'Unlimited slots & bookings every day',
      'Custom handling times per service',
      'Priority support & renewal tracking',
    ],
  },
  {
    id: 'annual',
    name: 'Annual Plan',
    cadence: 'per year',
    badge: 'Best Value',
    description: 'Designed for established institutions wanting predictable yearly operations.',
    features: [
      'Everything in Monthly Plan',
      'Discounted annual branch rate',
      'Early access to queue analytics & alerts',
    ],
  },
]

function statusBadgeClass(status: string) {
  switch (status) {
    case 'CHECKED_IN':
      return 'bg-blue-100 text-[#1D4ED8]'
    case 'COMPLETED':
      return 'bg-emerald-100 text-emerald-800'
    case 'EXPIRED':
      return 'bg-slate-200 text-slate-600'
    default:
      return 'bg-amber-100 text-amber-800'
  }
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""')
  return /[",\n\r]/.test(safe) ? `"${safe}"` : safe
}

function exportBookingsCsv(bookings: ReadonlyArray<InstitutionBooking>, branchSlug: string) {
  const headers = ['Ticket Code', 'Visitor Name', 'Phone', 'Slot Time', 'Grace Expires', 'Status']
  const rows = bookings.map((b) => [
    b.bookingCode,
    b.customerName,
    b.customerPhone,
    new Date(b.slotStartTime).toLocaleString(),
    new Date(b.graceExpiresAt).toLocaleString(),
    b.status,
  ])

  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(','))
    .join('\r\n')

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const dateStamp = new Date().toISOString().slice(0, 10)
  link.href = url
  link.download = `bookmyslot-${branchSlug || 'queue'}-${dateStamp}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function getTrialBanner(auth: AuthResponse, nowMs: number): {
  label: string
  detail: string
  tone: 'info' | 'warning' | 'active'
} {
  if (auth.subscriptionStatus === 'ACTIVE') {
    const until = auth.paidUntil
      ? ` through ${new Date(auth.paidUntil).toLocaleDateString()}`
      : ''
    return {
      label: 'Active Plan',
      detail: `Your institution subscription is active${until}.`,
      tone: 'active',
    }
  }

  if (auth.subscriptionStatus === 'EXPIRED' || auth.subscriptionStatus === 'PAST_DUE') {
    return {
      label: 'Trial Ended',
      detail:
        'Your 30-day free trial has ended. Choose a Daily, Monthly, or Annual slot plan below to resume uninterrupted booking.',
      tone: 'warning',
    }
  }

  if (auth.trialEndsAt) {
    const msLeft = new Date(auth.trialEndsAt).getTime() - nowMs
    const daysLeft = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)))
    if (daysLeft === 0) {
      return {
        label: 'Trial Ends Today',
        detail:
          'Your 30-day free trial concludes today. Select a Daily, Monthly, or Annual plan to stay active.',
        tone: 'warning',
      }
    }
    return {
      label: `30-Day Free Trial · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`,
      detail: `Full access included until ${new Date(auth.trialEndsAt).toLocaleDateString()}.`,
      tone: daysLeft <= 5 ? 'warning' : 'info',
    }
  }

  return {
    label: '30-Day Free Trial',
    detail: 'First-time institutions get 30 days free before choosing a Daily, Monthly, or Annual plan.',
    tone: 'info',
  }
}

export function BranchDeskPage({ auth, onSignOut, onBackToPublic }: BranchDeskPageProps) {
  const [tab, setTab] = useState<DeskTab>('queue')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [bookings, setBookings] = useState<InstitutionBooking[]>([])
  const [services, setServices] = useState<ServiceItem[]>([])
  const [profile, setProfile] = useState<InstitutionProfile | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [codeFilter, setCodeFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [actionId, setActionId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  // Profile form state
  const [profileName, setProfileName] = useState(auth.name)
  const [profileLocation, setProfileLocation] = useState('')
  const [profilePhone, setProfilePhone] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)

  // Account lifecycle state (freeze unused slots, freeze account, soft-delete)
  const [freezeDays, setFreezeDays] = useState(14)
  const [freezeReason, setFreezeReason] = useState('')
  const [lifecycleBusy, setLifecycleBusy] = useState(false)
  const [confirmDeleteText, setConfirmDeleteText] = useState('')

  // Billing plan selection state (payment-ready)
  const [selectedPlan, setSelectedPlan] = useState<BillingPlanId | null>(null)

  // Slot generator state
  const [genServiceId, setGenServiceId] = useState('')
  const [genDate, setGenDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [startHour, setStartHour] = useState('08:00')
  const [endHour, setEndHour] = useState('16:00')
  const [generating, setGenerating] = useState(false)

  // Service CRUD state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null)
  const [svcName, setSvcName] = useState('')
  const [svcDesc, setSvcDesc] = useState('')
  const [svcDuration, setSvcDuration] = useState(15)
  const [svcGrace, setSvcGrace] = useState(10)
  const [svcActive, setSvcActive] = useState(true)
  const [savingService, setSavingService] = useState(false)

  const trialBanner = useMemo(() => getTrialBanner(auth, nowMs), [auth, nowMs])

  const activeServices = useMemo(
    () => services.filter((s) => s.isActive !== false),
    [services]
  )

  const isAccountFrozen =
    profile?.frozenUntil != null && new Date(profile.frozenUntil).getTime() > nowMs

  const headerLogoUrl = resolveAssetUrl(profile?.logoUrl ?? auth.logoUrl)
  const displayBranchName = profile?.name ?? auth.name

  const navItems: ReadonlyArray<SidebarNavItem<DeskTab>> = [
    {
      key: 'queue',
      label: 'Queue & Check-Ins',
      caption: 'Live visitor flow',
      badge: bookings.length > 0 ? String(bookings.length) : undefined,
    },
    {
      key: 'slots',
      label: 'Generate Slots',
      caption: 'Daily time blocks',
    },
    {
      key: 'services',
      label: `Services (${services.length})`,
      caption: `${activeServices.length} active`,
    },
    {
      key: 'billing',
      label: 'Plans & Billing',
      caption: auth.subscriptionStatus ?? 'TRIAL',
    },
    {
      key: 'profile',
      label: 'Profile',
      caption: 'Brand & freeze controls',
      badge: isAccountFrozen ? 'FROZEN' : undefined,
      badgeTone: isAccountFrozen ? 'warning' : 'default',
    },
  ]

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const loadDeskData = useCallback(async (showSpinner = true) => {
    setError('')
    if (showSpinner) setLoading(true)
    try {
      const [queueData, serviceData, profileData] = await Promise.all([
        api.getTodayBookings(auth.token),
        api.getMyServices(auth.token),
        api.getProfile(auth.token),
      ])
      setBookings(queueData)
      setServices(serviceData)
      setProfile(profileData)
      setNowMs(Date.now())
      setProfileName(profileData.name)
      setProfileLocation(profileData.location)
      setProfilePhone(profileData.companyPhone)
      setFreezeReason(profileData.freezeReason ?? '')

      const firstActive = serviceData.find((s) => s.isActive !== false)
      if (firstActive) {
        setGenServiceId((prev) =>
          serviceData.some((s) => s.id === prev && s.isActive !== false) ? prev : firstActive.id
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load branch desk.')
    } finally {
      setLoading(false)
    }
  }, [auth.token])

  useEffect(() => {
    let cancelled = false

    Promise.all([
      api.getTodayBookings(auth.token),
      api.getMyServices(auth.token),
      api.getProfile(auth.token),
    ])
      .then(([queueData, serviceData, profileData]) => {
        if (cancelled) return
        setError('')
        setBookings(queueData)
        setServices(serviceData)
        setProfile(profileData)
        setNowMs(Date.now())
        setProfileName(profileData.name)
        setProfileLocation(profileData.location)
        setProfilePhone(profileData.companyPhone)
        setFreezeReason(profileData.freezeReason ?? '')

        const firstActive = serviceData.find((s) => s.isActive !== false)
        if (firstActive) {
          setGenServiceId((prev) =>
            serviceData.some((s) => s.id === prev && s.isActive !== false) ? prev : firstActive.id
          )
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load branch desk.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [auth.token])

  const filteredBookings = useMemo(() => {
    const q = codeFilter.trim().toUpperCase()
    if (!q) return bookings
    return bookings.filter(
      (b) =>
        b.bookingCode.toUpperCase().includes(q) ||
        b.customerName.toUpperCase().includes(q) ||
        b.customerPhone.toUpperCase().includes(q)
    )
  }, [bookings, codeFilter])

  const queueStats = useMemo(() => {
    let pending = 0
    let checkedIn = 0
    let completed = 0
    for (const b of bookings) {
      if (b.status === 'BOOKED') pending += 1
      else if (b.status === 'CHECKED_IN') checkedIn += 1
      else if (b.status === 'COMPLETED') completed += 1
    }
    return {
      total: bookings.length,
      pending,
      checkedIn,
      completed,
    }
  }, [bookings])

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    if (!profileName.trim()) return
    setSavingProfile(true)
    setNotice('')
    setError('')
    try {
      const updated = await api.updateProfile(auth.token, {
        name: profileName.trim(),
        location: profileLocation.trim(),
        companyPhone: profilePhone.trim(),
      })
      setProfile(updated)
      setNotice('Branch profile updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setUploadingLogo(true)
    setNotice('')
    setError('')
    try {
      const { logoUrl } = await api.uploadProfileLogo(auth.token, file)
      setProfile((prev) => (prev ? { ...prev, logoUrl } : prev))
      setNotice('Branch logo updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload logo.')
    } finally {
      setUploadingLogo(false)
    }
  }

  async function handleRemoveLogo() {
    setUploadingLogo(true)
    setNotice('')
    setError('')
    try {
      await api.deleteProfileLogo(auth.token)
      setProfile((prev) => (prev ? { ...prev, logoUrl: null } : prev))
      setNotice('Branch logo removed.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove logo.')
    } finally {
      setUploadingLogo(false)
    }
  }

  async function handleFreezeUnusedSlots() {
    setLifecycleBusy(true)
    setNotice('')
    setError('')
    try {
      const res = await api.freezeUnusedSlots(auth.token)
      setNotice(`Froze ${res.frozenCount} unused upcoming slot(s). Existing bookings were untouched.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not freeze unused slots.')
    } finally {
      setLifecycleBusy(false)
    }
  }

  async function handleFreezeAccount(e: React.FormEvent) {
    e.preventDefault()
    setLifecycleBusy(true)
    setNotice('')
    setError('')
    try {
      const updated = await api.freezeAccount(auth.token, {
        days: freezeDays,
        reason: freezeReason.trim() || undefined,
      })
      setProfile(updated)
      setNowMs(Date.now())
      setNotice(`Account frozen for ${freezeDays} day(s).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not freeze account.')
    } finally {
      setLifecycleBusy(false)
    }
  }

  async function handleUnfreezeAccount() {
    setLifecycleBusy(true)
    setNotice('')
    setError('')
    try {
      const updated = await api.unfreezeAccount(auth.token)
      setProfile(updated)
      setNowMs(Date.now())
      setNotice('Account unfrozen and active.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unfreeze account.')
    } finally {
      setLifecycleBusy(false)
    }
  }

  async function handleDeleteAccount() {
    if (confirmDeleteText.trim().toUpperCase() !== 'DELETE') return
    setLifecycleBusy(true)
    setNotice('')
    setError('')
    try {
      await api.deleteAccount(auth.token)
      onSignOut()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete account.')
      setLifecycleBusy(false)
    }
  }

  function resetServiceForm() {
    setEditingServiceId(null)
    setSvcName('')
    setSvcDesc('')
    setSvcDuration(15)
    setSvcGrace(10)
    setSvcActive(true)
  }

  function startEditService(service: ServiceItem) {
    setEditingServiceId(service.id)
    setSvcName(service.name)
    setSvcDesc(service.description ?? '')
    setSvcDuration(service.slotDurationMins)
    setSvcGrace(service.gracePeriodMins)
    setSvcActive(service.isActive !== false)
    setNotice('')
    setError('')
  }

  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault()
    if (!svcName.trim()) return
    setSavingService(true)
    setNotice('')
    setError('')
    const payload = {
      name: svcName.trim(),
      description: svcDesc.trim() || undefined,
      slotDurationMins: Number(svcDuration),
      gracePeriodMins: Number(svcGrace),
      isActive: svcActive,
    }
    try {
      if (editingServiceId) {
        await api.updateService(auth.token, editingServiceId, payload)
        setNotice(`Updated "${payload.name}".`)
      } else {
        await api.createService(auth.token, payload)
        setNotice(`Added "${payload.name}" (${payload.slotDurationMins} min est.).`)
      }
      resetServiceForm()
      await loadDeskData(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save service.')
    } finally {
      setSavingService(false)
    }
  }

  async function handleToggleService(service: ServiceItem) {
    setActionId(service.id)
    setNotice('')
    setError('')
    const nextActive = service.isActive === false
    try {
      await api.updateService(auth.token, service.id, {
        name: service.name,
        description: service.description ?? undefined,
        slotDurationMins: service.slotDurationMins,
        gracePeriodMins: service.gracePeriodMins,
        isActive: nextActive,
      })
      setNotice(nextActive ? `Activated "${service.name}".` : `Paused "${service.name}".`)
      await loadDeskData(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update service status.')
    } finally {
      setActionId(null)
    }
  }

  async function handleDeleteService(service: ServiceItem) {
    setActionId(service.id)
    setNotice('')
    setError('')
    try {
      await api.deleteService(auth.token, service.id)
      if (editingServiceId === service.id) resetServiceForm()
      setNotice(`Removed "${service.name}".`)
      await loadDeskData(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete service.')
    } finally {
      setActionId(null)
    }
  }

  async function handleCheckIn(bookingId: string) {
    setActionId(bookingId)
    setNotice('')
    setError('')
    try {
      await api.checkInBooking(auth.token, bookingId)
      setNotice('Visitor checked in.')
      await loadDeskData(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed.')
    } finally {
      setActionId(null)
    }
  }

  async function handleComplete(bookingId: string) {
    setActionId(bookingId)
    setNotice('')
    setError('')
    try {
      await api.completeBooking(auth.token, bookingId)
      setNotice('Appointment marked completed.')
      await loadDeskData(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Completion failed.')
    } finally {
      setActionId(null)
    }
  }

  async function handleGenerateSlots(e: React.FormEvent) {
    e.preventDefault()
    if (!genServiceId) return
    setGenerating(true)
    setNotice('')
    setError('')
    try {
      const result = await api.generateSlots(auth.token, {
        serviceId: genServiceId,
        date: genDate,
        startTime: startHour,
        endTime: endHour,
      })
      setNotice(`Generated ${result.generated} new slot(s) for ${genDate}.`)
      await loadDeskData(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Slot generation failed.')
    } finally {
      setGenerating(false)
    }
  }

  function handleSelectPlan(planId: BillingPlanId, planName: string) {
    setSelectedPlan(planId)
    setError('')
    setNotice(
      `Selected ${planName}. Checkout integration (MTN MoMo, Orange Money, or card) will activate directly on this button once connected.`
    )
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-50 lg:flex">
      <Sidebar
        ariaLabel="Branch Desk Navigation"
        items={navItems}
        activeKey={tab}
        onSelect={setTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onMobileOpenChange={setMobileMenuOpen}
        header={
          <div className="flex items-center gap-3 px-2">
            <img
              src={headerLogoUrl ?? '/favicon.svg'}
              alt={`${displayBranchName} Logo`}
              className="h-10 w-10 rounded-lg border border-slate-200 object-cover"
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-[#0F172A]">
                {displayBranchName}
              </div>
              <div className="truncate text-[11px] text-slate-500">
                {profile?.slug ?? auth.slug}
              </div>
            </div>
          </div>
        }
        footer={
          <div className="space-y-2 px-2 text-xs text-slate-600">
            <div className="flex items-center justify-between">
              <span>Today&apos;s Tickets</span>
              <span className="font-bold text-[#0F172A]">{bookings.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Active Services</span>
              <span className="font-bold text-[#0F172A]">{activeServices.length}</span>
            </div>
          </div>
        }
      />

      <div className="min-w-0 flex-1 px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
            <div className="flex items-center gap-3">
              <img
                src={headerLogoUrl ?? '/favicon.svg'}
                alt={`${displayBranchName} Logo`}
                className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover shadow-sm sm:h-11 sm:w-11"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-extrabold text-[#0F172A] sm:text-2xl">
                    {displayBranchName}
                  </h1>
                  {isAccountFrozen && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                      FROZEN
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-slate-500">
                  {profile?.location ? `${profile.location} · ` : ''}Branch Queue &amp; Slot Operations
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBackToPublic}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 sm:flex-initial"
              >
                Public Site
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="flex-1 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 sm:flex-initial"
              >
                Sign Out
              </button>
            </div>
          </div>

          {/* Executive Trial & Plan Bar */}
          <div
            className={`mb-5 flex flex-col gap-3 rounded-xl border px-4 py-3 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between ${
              trialBanner.tone === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : trialBanner.tone === 'active'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-slate-200 bg-white text-slate-900 shadow-sm'
            }`}
          >
            <div className="flex items-start gap-3 sm:items-center">
              <span
                className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full sm:mt-0 ${
                  trialBanner.tone === 'warning'
                    ? 'bg-amber-500'
                    : trialBanner.tone === 'active'
                    ? 'bg-emerald-500'
                    : 'bg-[#1D4ED8]'
                }`}
              />
              <div className="text-xs sm:text-sm">
                <span className="font-bold">{trialBanner.label}</span>
                <span className="mx-2 hidden text-slate-300 sm:inline">|</span>
                <span className="block text-slate-600 sm:inline">
                  {auth.subscriptionStatus === 'ACTIVE'
                    ? trialBanner.detail
                    : 'Upgrade anytime with Daily, Monthly, or Annual slot plans.'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTab('billing')}
              className="w-full rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 sm:w-auto sm:py-1.5"
            >
              Manage Plan
            </button>
          </div>

          <main className="min-w-0">
            {notice && (
              <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {notice}
              </div>
            )}
            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {tab === 'queue' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Total Today
                    </div>
                    <div className="mt-1 text-2xl font-extrabold text-[#0F172A]">
                      {queueStats.total}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                      Pending
                    </div>
                    <div className="mt-1 text-2xl font-extrabold text-amber-900">
                      {queueStats.pending}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 shadow-sm">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
                      Checked In
                    </div>
                    <div className="mt-1 text-2xl font-extrabold text-[#1D4ED8]">
                      {queueStats.checkedIn}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                      Completed
                    </div>
                    <div className="mt-1 text-2xl font-extrabold text-emerald-900">
                      {queueStats.completed}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                  <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <input
                      type="text"
                      value={codeFilter}
                      onChange={(e) => setCodeFilter(e.target.value)}
                      placeholder="Filter by BMS code or visitor..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-[#0F172A] sm:w-64"
                    />

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <button
                        type="button"
                        disabled={filteredBookings.length === 0}
                        onClick={() =>
                          exportBookingsCsv(filteredBookings, profile?.slug ?? auth.slug)
                        }
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                      >
                        Export CSV
                      </button>

                      <button
                        type="button"
                        onClick={() => loadDeskData(true)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 sm:w-auto"
                      >
                        {loading && <Spinner className="h-3.5 w-3.5" />}
                        Refresh
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                          <th className="py-3 pr-3">Ticket</th>
                          <th className="py-3 pr-3">Visitor</th>
                          <th className="py-3 pr-3">Slot</th>
                          <th className="py-3 pr-3">Grace Ends</th>
                          <th className="py-3 pr-3">Status</th>
                          <th className="py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredBookings.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-500">
                              {loading ? 'Loading queue...' : 'No appointments match this filter.'}
                            </td>
                          </tr>
                        ) : (
                          filteredBookings.map((item) => (
                            <tr key={item.id}>
                              <td className="py-3.5 pr-3 font-mono font-bold text-[#0F172A]">
                                {item.bookingCode}
                              </td>
                              <td className="py-3.5 pr-3">
                                <div className="font-medium text-[#0F172A]">{item.customerName}</div>
                                <div className="text-xs text-slate-500">{item.customerPhone}</div>
                              </td>
                              <td className="py-3.5 pr-3 text-xs text-slate-600">
                                {new Date(item.slotStartTime).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                              <td className="py-3.5 pr-3 text-xs text-slate-600">
                                {new Date(item.graceExpiresAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                              <td className="py-3.5 pr-3">
                                <span
                                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusBadgeClass(
                                    item.status
                                  )}`}
                                >
                                  {item.status}
                                </span>
                              </td>
                              <td className="py-3.5 text-right">
                                <div className="inline-flex gap-2">
                                  {item.status === 'BOOKED' && (
                                    <button
                                      type="button"
                                      disabled={actionId === item.id}
                                      onClick={() => handleCheckIn(item.id)}
                                      className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                                    >
                                      Check In
                                    </button>
                                  )}
                                  {(item.status === 'BOOKED' || item.status === 'CHECKED_IN') && (
                                    <button
                                      type="button"
                                      disabled={actionId === item.id}
                                      onClick={() => handleComplete(item.id)}
                                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 disabled:opacity-60"
                                    >
                                      Complete
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {tab === 'slots' && (
              <form
                onSubmit={handleGenerateSlots}
                className="max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
              >
                <h2 className="text-lg font-bold text-[#0F172A]">Generate Counter Slots</h2>
                {activeServices.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                    No active services yet. Open the <strong>Services</strong> tab to add or activate one first.
                  </p>
                ) : (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                        Service
                      </label>
                      <select
                        value={genServiceId}
                        onChange={(e) => setGenServiceId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      >
                        {activeServices.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.slotDurationMins}m est.)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                          Date
                        </label>
                        <input
                          type="date"
                          value={genDate}
                          onChange={(e) => setGenDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                          Start
                        </label>
                        <input
                          type="time"
                          value={startHour}
                          onChange={(e) => setStartHour(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                          End
                        </label>
                        <input
                          type="time"
                          value={endHour}
                          onChange={(e) => setEndHour(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={generating}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-70 sm:w-auto"
                    >
                      {generating && <Spinner className="h-4 w-4" />}
                      {generating ? 'Generating...' : 'Generate Slots'}
                    </button>
                  </>
                )}
              </form>
            )}

            {tab === 'services' && (
              <div className="grid gap-6 lg:grid-cols-5">
                <form
                  onSubmit={handleSaveService}
                  className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:col-span-2"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-[#0F172A]">
                      {editingServiceId ? 'Edit Service' : 'Add Service'}
                    </h2>
                    {editingServiceId && (
                      <button
                        type="button"
                        onClick={resetServiceForm}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Service Name
                    </label>
                    <input
                      type="text"
                      required
                      value={svcName}
                      onChange={(e) => setSvcName(e.target.value)}
                      placeholder="e.g. Account Opening or Cash Withdrawal"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Description (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={svcDesc}
                      onChange={(e) => setSvcDesc(e.target.value)}
                      placeholder="What should visitors prepare or expect?"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0F172A]"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                        Est. Time (mins)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={240}
                        required
                        value={svcDuration}
                        onChange={(e) => setSvcDuration(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                        Grace Period (mins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        required
                        value={svcGrace}
                        onChange={(e) => setSvcGrace(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0F172A]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {DURATION_PRESETS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setSvcDuration(mins)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          svcDuration === mins
                            ? 'bg-[#1D4ED8] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={svcActive}
                      onChange={(e) => setSvcActive(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                    />
                    Visible for new public bookings
                  </label>

                  <button
                    type="submit"
                    disabled={savingService}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-70"
                  >
                    {savingService && <Spinner className="h-4 w-4" />}
                    {editingServiceId ? 'Save Changes' : 'Add Service'}
                  </button>
                </form>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:col-span-3">
                  <h2 className="mb-4 text-lg font-bold text-[#0F172A]">Configured Services</h2>
                  {services.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No services configured yet. Add your first service on the left.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {services.map((svc) => {
                        const isActive = svc.isActive !== false
                        return (
                          <div
                            key={svc.id}
                            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-bold text-[#0F172A]">{svc.name}</h3>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    isActive
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-200 text-slate-600'
                                  }`}
                                >
                                  {isActive ? 'Active' : 'Paused'}
                                </span>
                              </div>
                              {svc.description && (
                                <p className="mt-1 text-xs text-slate-600">{svc.description}</p>
                              )}
                              <p className="mt-1.5 text-xs font-medium text-slate-500">
                                Est. handling: <strong>{svc.slotDurationMins} mins</strong> · Grace window:{' '}
                                <strong>{svc.gracePeriodMins} mins</strong>
                              </p>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => startEditService(svc)}
                                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={actionId === svc.id}
                                onClick={() => handleToggleService(svc)}
                                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                              >
                                {isActive ? 'Pause' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                disabled={actionId === svc.id}
                                onClick={() => handleDeleteService(svc)}
                                className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'billing' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                        Current Subscription
                      </p>
                      <h2 className="mt-1 text-xl font-extrabold text-[#0F172A]">{trialBanner.label}</h2>
                      <p className="mt-1 text-sm text-slate-600">{trialBanner.detail}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:text-right">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Billing Status
                      </div>
                      <div className="text-sm font-bold text-[#0F172A]">
                        {auth.subscriptionStatus ?? 'TRIAL'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-5 md:grid-cols-3">
                  {BILLING_PLANS.map((plan) => {
                    const isSelected = selectedPlan === plan.id
                    return (
                      <div
                        key={plan.id}
                        className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition sm:p-6 ${
                          isSelected
                            ? 'border-[#1D4ED8] ring-2 ring-blue-100'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div>
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <span className="text-base font-extrabold text-[#0F172A]">{plan.name}</span>
                            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                              {plan.badge}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">{plan.description}</p>
                          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Billed {plan.cadence} · Pricing TBD
                          </p>
                          <ul className="mt-4 space-y-2 text-xs text-slate-700">
                            {plan.features.map((f) => (
                              <li key={f} className="flex items-start gap-2">
                                <span className="mt-0.5 text-emerald-600">✓</span>
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSelectPlan(plan.id, plan.name)}
                          className={`mt-6 w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                            isSelected
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-[#1D4ED8] text-white hover:bg-blue-700'
                          }`}
                        >
                          {isSelected ? 'Plan Selected' : `Choose ${plan.name}`}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {tab === 'profile' && (
              <div className="space-y-6">
                <div className="grid gap-6 lg:grid-cols-5">
                  <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:col-span-2">
                    <h2 className="text-lg font-bold text-[#0F172A]">Branch Logo</h2>
                    <p className="text-xs text-slate-500">
                      Displayed on the desk header and public booking directory. PNG, JPG, or WEBP up to 2 MB.
                    </p>

                    <div className="flex flex-wrap items-center gap-4">
                      <img
                        src={headerLogoUrl ?? '/favicon.svg'}
                        alt={`${displayBranchName} preview`}
                        className="h-20 w-20 rounded-xl border border-slate-200 object-cover"
                      />
                      <div className="space-y-2">
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                          {uploadingLogo && <Spinner className="h-3.5 w-3.5" />}
                          {uploadingLogo ? 'Uploading...' : 'Upload Photo'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            disabled={uploadingLogo}
                            onChange={handleLogoChange}
                            className="hidden"
                          />
                        </label>

                        {profile?.logoUrl && (
                          <button
                            type="button"
                            disabled={uploadingLogo}
                            onClick={handleRemoveLogo}
                            className="block rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                          >
                            Remove Logo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSaveProfile}
                    className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:col-span-3"
                  >
                    <h2 className="text-lg font-bold text-[#0F172A]">Institution Details</h2>

                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                        Institution Name
                      </label>
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0F172A]"
                      />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                          Location / Address
                        </label>
                        <input
                          type="text"
                          required
                          value={profileLocation}
                          onChange={(e) => setProfileLocation(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0F172A]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                          Company Phone
                        </label>
                        <input
                          type="text"
                          required
                          value={profilePhone}
                          onChange={(e) => setProfilePhone(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0F172A]"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
                          Login Email (Read-only)
                        </label>
                        <input
                          type="text"
                          disabled
                          value={profile?.email ?? ''}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold uppercase text-slate-400">
                          Booking Slug (Read-only)
                        </label>
                        <input
                          type="text"
                          disabled
                          value={profile?.slug ?? auth.slug}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-70 sm:w-auto"
                    >
                      {savingProfile && <Spinner className="h-4 w-4" />}
                      {savingProfile ? 'Saving...' : 'Save Profile'}
                    </button>
                  </form>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <div>
                      <h2 className="text-lg font-bold text-[#0F172A]">Slot &amp; Account Freeze</h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Freeze unused upcoming slots during closures without touching existing bookings, or pause the entire branch account for a set number of days.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="text-sm font-bold text-[#0F172A]">Freeze Unused Slots</div>
                          <div className="text-xs text-slate-500">
                            Hides unbooked future slots from citizens immediately.
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={lifecycleBusy}
                          onClick={handleFreezeUnusedSlots}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-100 disabled:opacity-60 sm:w-auto"
                        >
                          Freeze Unused Slots
                        </button>
                      </div>
                    </div>

                    {isAccountFrozen && profile?.frozenUntil ? (
                      <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                        <div className="text-sm font-bold text-amber-950">
                          Account Frozen Until {new Date(profile.frozenUntil).toLocaleDateString()}
                        </div>
                        {profile.freezeReason && (
                          <p className="text-xs text-amber-900">Reason: {profile.freezeReason}</p>
                        )}
                        <button
                          type="button"
                          disabled={lifecycleBusy}
                          onClick={handleUnfreezeAccount}
                          className="rounded-lg bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                        >
                          Unfreeze Account Now
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleFreezeAccount} className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                              Freeze Duration
                            </label>
                            <select
                              value={freezeDays}
                              onChange={(e) => setFreezeDays(Number(e.target.value))}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            >
                              {FREEZE_DURATION_OPTIONS.map((days) => (
                                <option key={days} value={days}>
                                  {days} days
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                              Reason (Optional)
                            </label>
                            <input
                              type="text"
                              value={freezeReason}
                              onChange={(e) => setFreezeReason(e.target.value)}
                              placeholder="e.g. Holiday or branch renovation"
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={lifecycleBusy}
                          className="w-full rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 sm:w-auto"
                        >
                          Freeze Account
                        </button>
                      </form>
                    )}
                  </div>

                  <div className="space-y-4 rounded-2xl border border-red-200 bg-white p-4 shadow-sm sm:p-6">
                    <div>
                      <h2 className="text-lg font-bold text-red-700">Delete Branch Account</h2>
                      <p className="mt-1 text-xs text-slate-600">
                        Deactivates the branch, hides it from public listings, and freezes future unused slots while preserving audit &amp; booking history.
                      </p>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                        Type <span className="font-mono text-red-700">DELETE</span> to confirm
                      </label>
                      <input
                        type="text"
                        value={confirmDeleteText}
                        onChange={(e) => setConfirmDeleteText(e.target.value)}
                        placeholder="DELETE"
                        className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm uppercase text-[#0F172A]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={lifecycleBusy || confirmDeleteText.trim().toUpperCase() !== 'DELETE'}
                      onClick={handleDeleteAccount}
                      className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                    >
                      Delete Account
                    </button>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}