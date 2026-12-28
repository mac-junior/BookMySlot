import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import type {
  AuthResponse,
  InstitutionBooking,
  ServiceItem,
} from '../types/api'

interface InstitutionPortalPageProps {
  auth: AuthResponse | null
  onAuthChange: (auth: AuthResponse | null) => void
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function InstitutionPortalPage({
  auth,
  onAuthChange,
}: InstitutionPortalPageProps) {
  // Login form state
  const [email, setEmail] = useState('bamenda@nfc-demo.cm')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Forced password-reset state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')

  // Dashboard state
  const [services, setServices] = useState<ServiceItem[]>([])
  const [bookings, setBookings] = useState<InstitutionBooking[]>([])
  const [genServiceId, setGenServiceId] = useState('')
  const [genDate, setGenDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  )
  const [genStart, setGenStart] = useState('08:00:00')
  const [genEnd, setGenEnd] = useState('16:00:00')
  const [notice, setNotice] = useState('')

  // Refresh dashboard data
  const refreshDashboard = useCallback(async (token: string) => {
    const [svcList, bkgList] = await Promise.all([
      api.getMyServices(token),
      api.getTodayBookings(token),
    ])

    setServices(svcList)
    setBookings(bkgList)

    setGenServiceId((current) =>
      current || svcList[0]?.id || ''
    )
  }, [])

  // Load dashboard when authentication is ready
  useEffect(() => {
    if (!auth || auth.mustChangePassword) return

    let cancelled = false

    async function loadDashboard() {
      try {
        const [svcList, bkgList] = await Promise.all([
          api.getMyServices(auth!.token),
          api.getTodayBookings(auth!.token),
        ])

        if (cancelled) return

        setServices(svcList)
        setBookings(bkgList)

        setGenServiceId((current) =>
          current || svcList[0]?.id || ''
        )
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to load dashboard.'
          )
        }
      }
    }

    loadDashboard()

    return () => {
      cancelled = true
    }
  }, [auth])

  // Login
  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    setError('')
    setLoading(true)

    try {
      const res = await api.login(email.trim(), password)

      setCurrentPassword(password)
      setPassword('')

      onAuthChange(res)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Login failed.'
      )
    } finally {
      setLoading(false)
    }
  }

  // Change temporary password
  async function handleChangePassword(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault()

    if (!auth) return

    setError('')
    setLoading(true)

    try {
      const updated = await api.changePassword(
        auth.token,
        currentPassword,
        newPassword
      )

      setCurrentPassword('')
      setNewPassword('')

      onAuthChange(updated)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Password update failed.'
      )
    } finally {
      setLoading(false)
    }
  }

  // Generate slots
  async function handleGenerateSlots(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault()

    if (!auth || !genServiceId) return

    setError('')
    setNotice('')

    try {
      const res = await api.generateSlots(auth.token, {
        serviceId: genServiceId,
        date: genDate,
        startTime: genStart,
        endTime: genEnd,
      })

      setNotice(
        `Generated ${res.generated} new slot(s) for ${genDate}.`
      )

      // Refresh dashboard after generating slots
      await refreshDashboard(auth.token)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Slot generation failed.'
      )
    }
  }

  // Check in or complete booking
  async function handleAction(
    action: 'check-in' | 'complete',
    bookingId: string
  ) {
    if (!auth) return

    setError('')

    try {
      if (action === 'check-in') {
        await api.checkInBooking(auth.token, bookingId)
      } else {
        await api.completeBooking(auth.token, bookingId)
      }

      await refreshDashboard(auth.token)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Action failed.'
      )
    }
  }

  // 1. Unauthenticated Login View
  if (!auth) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-[#0F172A]">Branch Staff Portal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in with your institution credentials to manage slots and check-ins.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  // 2. Forced First-Login Password Reset Gate
  if (auth.mustChangePassword) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-amber-200 bg-white p-8 shadow-sm">
          <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            Security Gate
          </span>
          <h1 className="mt-3 text-2xl font-bold text-[#0F172A]">Change Temporary Password</h1>
          <p className="mt-1 text-sm text-slate-600">
            You must set a permanent password before accessing {auth.name}&apos;s dashboard.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleChangePassword} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Current Temporary Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                New Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              {loading ? 'Updating...' : 'Save Password & Unlock Dashboard'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  // 3. Unlocked Branch Desk Dashboard
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F172A]">{auth.name} — Desk Dashboard</h1>
          <p className="text-sm text-slate-600">Generate time slots and check customers in.</p>
        </div>
        <button
          type="button"
          onClick={() => onAuthChange(null)}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Sign Out
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* Slot Generator */}
      <form
        onSubmit={handleGenerateSlots}
        className="mb-8 grid gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-5"
      >
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
            Service
          </label>
          <select
            value={genServiceId}
            onChange={(e) => setGenServiceId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">Date</label>
          <input
            type="date"
            value={genDate}
            onChange={(e) => setGenDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Start
            </label>
            <input
              type="text"
              value={genStart}
              onChange={(e) => setGenStart(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">End</label>
            <input
              type="text"
              value={genEnd}
              onChange={(e) => setGenEnd(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
            />
          </div>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="w-full rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Generate Slots
          </button>
        </div>
      </form>

      {/* Today's Bookings Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-bold text-[#0F172A]">Today&apos;s Bookings</h2>
          <button
            type="button"
            onClick={() => refreshDashboard(auth.token)}
            className="text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Code</th>
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Phone</th>
                <th className="px-6 py-3">Slot</th>
                <th className="px-6 py-3">Grace Ends</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    No bookings for today yet.
                  </td>
                </tr>
              ) : (
                bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-bold text-[#0F172A]">{b.bookingCode}</td>
                    <td className="px-6 py-3">{b.customerName}</td>
                    <td className="px-6 py-3 text-slate-600">{b.customerPhone}</td>
                    <td className="px-6 py-3">{formatTime(b.slotStartTime)}</td>
                    <td className="px-6 py-3 text-slate-600">{formatTime(b.graceExpiresAt)}</td>
                    <td className="px-6 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {b.status}
                      </span>
                    </td>
                    <td className="space-x-2 px-6 py-3 text-right">
                      {b.status === 'BOOKED' && (
                        <button
                          type="button"
                          onClick={() => handleAction('check-in', b.id)}
                          className="rounded-lg bg-[#1D4ED8] px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Check In
                        </button>
                      )}
                      {b.status === 'CHECKED_IN' && (
                        <button
                          type="button"
                          onClick={() => handleAction('complete', b.id)}
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Complete
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}