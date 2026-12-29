import { useState } from 'react'
import { api } from '../lib/api'
import type { AuthResponse } from '../types/api'
import { Spinner } from './Spinner'

interface StaffLoginPageProps {
    onLoginSuccess: (auth: AuthResponse) => void
    onBackToPublic: () => void
}

export function StaffLoginPage({ onLoginSuccess, onBackToPublic }: StaffLoginPageProps) {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [showResetHelp, setShowResetHelp] = useState(false)
    const [resetEmail, setResetEmail] = useState('')
    const [resetStatus, setResetStatus] = useState<'idle' | 'sending' | 'sent' | 'unavailable'>('idle')

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        if (!email.trim() || !password) return

        setError('')
        setLoading(true)

        try {
            const auth = await api.login(email.trim(), password)
            setPassword('')
            setShowPassword(false)
            onLoginSuccess(auth)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Invalid credentials. Please check your email and password.'
            )
        } finally {
            setLoading(false)
        }
    }

    async function handleForgotPasswordRequest(e: React.FormEvent) {
        e.preventDefault()
        const targetEmail = resetEmail.trim()
        if (!targetEmail) return

        setResetStatus('sending')
        try {
            const apiBase = import.meta.env.VITE_API_URL ?? 'http://localhost:5299'
            const res = await fetch(`${apiBase}/api/auth/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: targetEmail }),
            })

            if (res.status === 404 || res.status === 405) {
                setResetStatus('unavailable')
                return
            }

            setResetStatus('sent')
        } catch {
            setResetStatus('unavailable')
        }
    }

    return (
        <div className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 py-12">
            <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
                <div className="mb-6 flex items-center gap-3">
                    <img
                        src="/favicon.svg"
                        alt="BookMySlot Logo"
                        className="h-10 w-10 rounded-lg shadow-sm"
                    />
                    <div>
                        <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                            Authorized Staff Only
                        </span>
                        <h1 className="mt-1 text-xl font-extrabold text-[#0F172A]">
                            Institution Desk Sign In
                        </h1>
                    </div>
                </div>

                {showResetHelp ? (
                    <div className="space-y-4">
                        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
                            <h2 className="font-bold text-[#0F172A]">Recover Branch Access</h2>
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                                Enter your branch email below to request a password reset, or contact your
                                <strong> Branch Manager</strong> or <strong>BookMySlot Support</strong> to
                                receive a one-time temporary password.
                            </p>

                            <form onSubmit={handleForgotPasswordRequest} className="mt-3 space-y-2.5">
                                <input
                                    type="email"
                                    required
                                    value={resetEmail}
                                    onChange={(e) => {
                                        setResetEmail(e.target.value)
                                        if (resetStatus !== 'idle') setResetStatus('idle')
                                    }}
                                    placeholder="branch@institution.org"
                                    className="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                                />
                                <button
                                    type="submit"
                                    disabled={resetStatus === 'sending'}
                                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-70"
                                >
                                    {resetStatus === 'sending' && <Spinner className="h-3.5 w-3.5" />}
                                    {resetStatus === 'sending' ? 'Submitting...' : 'Request Reset'}
                                </button>
                            </form>


                            {resetStatus === 'sent' && (
                                <p className="mt-2.5 text-xs font-medium text-emerald-800">
                                    If that account exists, a reset request has been sent. Please check your
                                    branch inbox for further instructions.
                                </p>
                            )}

                            {resetStatus === 'unavailable' && (
                                <p className="mt-2.5 text-xs font-medium text-amber-900">
                                    Automated email resets are currently unavailable. Please contact your
                                    <strong> Branch Manager</strong> or <strong>BookMySlot Support</strong>{' '}
                                    to have a temporary password issued for your account.
                                </p>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setShowResetHelp(false)
                                setResetStatus('idle')
                            }}
                            className="w-full rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
                        >
                            Back to Sign In
                        </button>
                    </div>
                ) : (
                    <>
                        <p className="text-sm text-slate-600">
                            Sign in with your branch credentials to manage today&apos;s slots and customer
                            check-ins.
                        </p>

                        {error && (
                            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                                    Staff Email
                                </label>
                                <input
                                    type="email"
                                    required
                                    autoComplete="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="branch@institution.org"
                                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                                />
                            </div>

                            <div>
                                <div className="mb-1.5 flex items-center justify-between">
                                    <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                                        Password
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setError('')
                                            setResetEmail(email.trim())
                                            setShowResetHelp(true)
                                        }}
                                        className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                                    >
                                        Forgot password?
                                    </button>
                                </div>

                                <div className="relative">
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        autoComplete="current-password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="••••••••"
                                        className="w-full rounded-lg border border-slate-300 py-2.5 pl-3.5 pr-11 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        title={showPassword ? 'Hide password' : 'Show password'}
                                        className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 transition hover:text-[#0F172A]"
                                    >
                                        {showPassword ? (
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
                                        )}
                                    </button>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-75"
                            >
                                {loading && <Spinner />}
                                {loading ? 'Signing in...' : 'Sign In to Desk'}
                            </button>
                        </form>
                    </>
                )}

                <div className="mt-6 border-t border-slate-100 pt-4 text-center">
                    <button
                        type="button"
                        onClick={onBackToPublic}
                        className="text-xs font-medium text-slate-500 transition hover:text-[#0F172A]"
                    >
                        ← Return to public booking site
                    </button>
                </div>
            </div>
        </div>
    )
}