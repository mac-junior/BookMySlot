import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  AdminAuditLog,
  AdminBranchPreview,
  AdminErrorLog,
  AdminInstitutionRow,
  FeatureFlag,
} from '../types/api'
import { Spinner } from './Spinner'

interface AdminDashboardPageProps {
  token: string
  onSignOut: () => void
}

type AdminTab = 'users' | 'errors' | 'features' | 'audit'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5299'

async function adminFetch<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  headers.set('Authorization', `Bearer ${token}`)
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  if (!res.ok) {
    let msg = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (body?.error) msg = body.error
    } catch {
      // keep default message
    }
    throw new Error(msg)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export function AdminDashboardPage({ token, onSignOut }: AdminDashboardPageProps) {
  const [tab, setTab] = useState<AdminTab>('users')
  const [search, setSearch] = useState('')
  const [users, setUsers] = useState<AdminInstitutionRow[]>([])
  const [errors, setErrors] = useState<AdminErrorLog[]>([])
  const [flags, setFlags] = useState<FeatureFlag[]>([])
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([])
  const [preview, setPreview] = useState<AdminBranchPreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadAll = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    setErrorMsg('')
    try {
      const [u, e, f, a] = await Promise.all([
        adminFetch<AdminInstitutionRow[]>('/api/admin/institutions', token),
        adminFetch<AdminErrorLog[]>('/api/admin/errors', token),
        adminFetch<FeatureFlag[]>('/api/admin/feature-flags', token),
        adminFetch<AdminAuditLog[]>('/api/admin/audit-logs', token),
      ])
      setUsers(u)
      setErrors(e)
      setFlags(f)
      setAuditLogs(a)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load admin data.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    let cancelled = false
    Promise.all([
      adminFetch<AdminInstitutionRow[]>('/api/admin/institutions', token),
      adminFetch<AdminErrorLog[]>('/api/admin/errors', token),
      adminFetch<FeatureFlag[]>('/api/admin/feature-flags', token),
      adminFetch<AdminAuditLog[]>('/api/admin/audit-logs', token),
    ])
      .then(([u, e, f, a]) => {
        if (cancelled) return
        setUsers(u)
        setErrors(e)
        setFlags(f)
        setAuditLogs(a)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load admin data.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [token])

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.slug.toLowerCase().includes(q) ||
        u.subscriptionStatus.toLowerCase().includes(q)
    )
  }, [users, search])

  async function handlePreview(row: AdminInstitutionRow) {
    setBusyId(row.id)
    setErrorMsg('')
    try {
      const data = await adminFetch<AdminBranchPreview>(
        `/api/admin/institutions/${row.id}/preview`,
        token
      )
      setPreview(data)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not open read-only view.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleReset(row: AdminInstitutionRow) {
    setBusyId(row.id)
    setNotice('')
    setErrorMsg('')
    try {
      await adminFetch(`/api/admin/institutions/${row.id}/send-reset`, token, { method: 'POST' })
      setNotice(`Password reset triggered for ${row.email}.`)
      await loadAll(false)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reset failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleRefund(row: AdminInstitutionRow) {
    setBusyId(row.id)
    setNotice('')
    setErrorMsg('')
    try {
      await adminFetch(`/api/admin/institutions/${row.id}/refund`, token, { method: 'POST' })
      setNotice(`Refund recorded for ${row.name}.`)
      await loadAll(false)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Refund action failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleBlockToggle(row: AdminInstitutionRow) {
    setBusyId(row.id)
    setNotice('')
    setErrorMsg('')
    try {
      await adminFetch(`/api/admin/institutions/${row.id}/block`, token, {
        method: 'POST',
        body: JSON.stringify({ blocked: !row.isBlocked }),
      })
      setNotice(!row.isBlocked ? `Blocked ${row.name}.` : `Unblocked ${row.name}.`)
      await loadAll(false)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Block toggle failed.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleFlagToggle(flag: FeatureFlag) {
    setBusyId(flag.key)
    setNotice('')
    setErrorMsg('')
    try {
      await adminFetch(`/api/admin/feature-flags/${encodeURIComponent(flag.key)}`, token, {
        method: 'PUT',
        body: JSON.stringify({ enabled: !flag.enabled }),
      })
      setNotice(`${flag.label} turned ${!flag.enabled ? 'ON' : 'OFF'}.`)
      await loadAll(false)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update feature flag.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F172A]">BookMySlot Dev Console</h1>
          <p className="text-xs text-slate-500">
            Users, billing actions, error tracking, feature switches &amp; audit log
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadAll(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
          >
            {loading && <Spinner className="h-3.5 w-3.5" />}
            Refresh
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            ['users', `Users (${users.length})`],
            ['errors', `Errors (${errors.length})`],
            ['features', `Features (${flags.length})`],
            ['audit', `Audit Log (${auditLogs.length})`],
          ] as [AdminTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === key
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, slug, or plan..."
            className="mb-5 w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0F172A]"
          />

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">User / Branch</th>
                  <th className="py-3 pr-4">Signed Up</th>
                  <th className="py-3 pr-4">Last Login</th>
                  <th className="py-3 pr-4">Plan</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3.5 pr-4">
                      <div className="font-semibold text-[#0F172A]">
                        {u.name}{' '}
                        {u.isBlocked && (
                          <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                            BLOCKED
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-600">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-600">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#1D4ED8]">
                        {u.subscriptionStatus}
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => handlePreview(u)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => handleReset(u)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                        >
                          Reset PW
                        </button>
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => handleRefund(u)}
                          className="rounded-lg border border-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                        >
                          Refund
                        </button>
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => handleBlockToggle(u)}
                          className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          {u.isBlocked ? 'Unblock' : 'Block'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'errors' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {errors.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No errors logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {errors.map((err) => (
                <div key={err.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-red-700">
                      {err.statusCode} · {err.path}
                    </span>
                    <span className="text-xs text-slate-500">
                      {err.userEmail ?? 'Anonymous'} · {new Date(err.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-700">{err.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'features' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="divide-y divide-slate-100">
            {flags.map((flag) => (
              <div key={flag.key} className="flex items-center justify-between gap-4 py-4">
                <div>
                  <div className="font-semibold text-[#0F172A]">{flag.label}</div>
                  <div className="font-mono text-xs text-slate-500">{flag.key}</div>
                </div>
                <button
                  type="button"
                  disabled={busyId === flag.key}
                  onClick={() => handleFlagToggle(flag)}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    flag.enabled
                      ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                  }`}
                >
                  {flag.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {auditLogs.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No admin changes recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F172A]">
                      {log.action}{' '}
                      <span className="font-mono text-xs text-slate-500">
                        ({log.targetType}: {log.targetId})
                      </span>
                    </span>
                    <span className="text-xs text-slate-500">
                      {log.adminEmail} · {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {log.details && <p className="mt-1 text-xs text-slate-600">{log.details}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Read-Only View: {preview.institutionName}
                </h2>
                <p className="text-xs text-slate-500">
                  Mirror of what this institution sees (read-only)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
              >
                Close
              </button>
            </div>

            <h3 className="mb-2 text-xs font-bold uppercase text-slate-500">
              Services ({preview.services.length})
            </h3>
            <ul className="mb-5 space-y-1 text-xs text-slate-700">
              {preview.services.map((s) => (
                <li key={s.id}>
                  <strong>{s.name}</strong> — {s.slotDurationMins}m est. / {s.gracePeriodMins}m grace
                </li>
              ))}
            </ul>

            <h3 className="mb-2 text-xs font-bold uppercase text-slate-500">
              Today&apos;s Bookings ({preview.bookings.length})
            </h3>
            <ul className="space-y-1 text-xs text-slate-700">
              {preview.bookings.map((b) => (
                <li key={b.id}>
                  <span className="font-mono font-bold">{b.bookingCode}</span> — {b.customerName} (
                  {b.status})
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}