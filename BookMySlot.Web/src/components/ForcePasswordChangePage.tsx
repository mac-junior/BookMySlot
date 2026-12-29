import { useState } from 'react'
import { api } from '../lib/api'
import type { AuthResponse } from '../types/api'
import { Spinner } from './Spinner'

interface ForcePasswordChangePageProps {
  auth: AuthResponse
  onPasswordChanged: (updatedAuth: AuthResponse) => void
  onSignOut: () => void
}

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.8}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"
      />
    </svg>
  ) : (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.8}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
      />
    </svg>
  )
}

export function ForcePasswordChangePage({
  auth,
  onPasswordChanged,
  onSignOut,
}: ForcePasswordChangePageProps) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (newPassword.length < 8) {
      setError('Your new password must be at least 8 characters long.')
      return
    }
    if (newPassword === currentPassword) {
      setError('Choose a new password that is different from your temporary password.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.')
      return
    }

    setLoading(true)
    try {
      const updated = await api.changePassword(auth.token, currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      onPasswordChanged(updated)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not update your password. Double-check your temporary password.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-2xl border border-amber-200 bg-white p-8 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt="BookMySlot Logo"
            className="h-10 w-10 rounded-lg shadow-sm"
          />
          <div>
            <span className="inline-block rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
              Action Required
            </span>
            <h1 className="mt-1 text-xl font-extrabold text-[#0F172A]">
              Set Your Permanent Password
            </h1>
          </div>
        </div>

        <p className="text-sm text-slate-600">
          Signed in as <strong className="text-[#0F172A]">{auth.name}</strong>. Before accessing the
          desk console, replace your temporary password with a private one.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Temporary Password
            </label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-3.5 pr-11 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((p) => !p)}
                aria-label={showCurrent ? 'Hide temporary password' : 'Show temporary password'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 transition hover:text-[#0F172A]"
              >
                <EyeIcon visible={showCurrent} />
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              New Password
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-3.5 pr-11 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNew((p) => !p)}
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 transition hover:text-[#0F172A]"
              >
                <EyeIcon visible={showNew} />
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Confirm New Password
            </label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-3.5 pr-11 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((p) => !p)}
                aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 transition hover:text-[#0F172A]"
              >
                <EyeIcon visible={showConfirm} />
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-75"
          >
            {loading && <Spinner />}
            {loading ? 'Updating Password...' : 'Save & Continue to Desk'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-4 text-center">
          <button
            type="button"
            onClick={onSignOut}
            className="text-xs font-medium text-slate-500 transition hover:text-[#0F172A]"
          >
            Sign out instead
          </button>
        </div>
      </div>
    </div>
  )
}