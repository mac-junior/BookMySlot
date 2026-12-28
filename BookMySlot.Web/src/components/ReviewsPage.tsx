import { useState } from 'react'
import { api } from '../lib/api'

export function ReviewsPage() {
  const [rating, setRating] = useState(5)
  const [authorName, setAuthorName] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submittedId, setSubmittedId] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSubmittedId('')
    setSubmitting(true)
    try {
      const res = await api.submitReview({
        rating,
        message: message.trim(),
        authorName: authorName.trim() || undefined,
      })
      setSubmittedId(res.id)
      setMessage('')
      setAuthorName('')
      setRating(5)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit review.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <div className="text-center">
        <span className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
          Platform Feedback
        </span>
        <h1 className="mt-2 text-3xl font-extrabold text-[#0F172A]">Share Your Experience</h1>
        <p className="mt-2 text-sm text-slate-600">
          Reviews submitted here go directly into the BookMySlot database for admin review.
        </p>
      </div>

      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        {submittedId && (
          <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Thank you! Your review has been recorded (ID:{' '}
            <code className="text-xs font-semibold">{submittedId.slice(0, 8)}</code>).
          </div>
        )}

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Rating
            </label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border text-base font-bold transition ${
                    rating >= star
                      ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                      : 'border-slate-300 bg-white text-slate-500 hover:border-slate-400'
                  }`}
                >
                  {star}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Your Name (Optional)
            </label>
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Anonymous if left blank"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Message
            </label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="How was booking your slot? Any ideas to make it faster?"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:bg-slate-400"
          >
            {submitting ? 'Submitting...' : 'Submit Review'}
          </button>
        </form>
      </div>
    </div>
  )
}