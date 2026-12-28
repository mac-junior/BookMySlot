import type {
  AuthResponse,
  BookingTicket,
  CreateBookingPayload,
  CreateReviewPayload,
  InstitutionBooking,
  InstitutionSummary,
  ServiceItem,
  TimeSlot,
} from '../types/api'

// Uses VITE_API_URL in production/staging, defaults to local Kestrel dev port.
const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5299'

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers)
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (body?.error) message = body.error
    } catch {
      if (res.status === 401) message = 'Invalid credentials or expired session.'
      if (res.status === 403) message = 'Password change required before accessing this dashboard.'
      if (res.status === 429) message = 'Too many requests. Please wait a minute and try again.'
    }
    throw new Error(message)
  }

  return res.json() as Promise<T>
}

export const api = {
  // --- Public Citizen Endpoints ---
  getInstitutions: () => request<InstitutionSummary[]>('/api/public/institutions'),

  getInstitutionServices: (slug: string) =>
    request<ServiceItem[]>(`/api/public/institutions/${encodeURIComponent(slug)}/services`),

  getServiceSlots: (serviceId: string, date?: string) => {
    const query = date ? `?date=${encodeURIComponent(date)}` : ''
    return request<TimeSlot[]>(`/api/public/services/${serviceId}/slots${query}`)
  },

  createBooking: (payload: CreateBookingPayload) =>
    request<BookingTicket>('/api/public/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getBookingByCode: (code: string) =>
    request<BookingTicket>(`/api/public/bookings/${encodeURIComponent(code.trim().toUpperCase())}`),

  submitReview: (payload: CreateReviewPayload) =>
    request<{ id: string }>('/api/public/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- Auth & Forced Password Gate ---
  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  changePassword: (token: string, currentPassword: string, newPassword: string) =>
    request<AuthResponse>(
      '/api/auth/change-password',
      {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      },
      token,
    ),

  // --- Protected Institution Desk Endpoints ---
  getMyServices: (token: string) =>
    request<ServiceItem[]>('/api/institution/services', {}, token),

  getTodayBookings: (token: string) =>
    request<InstitutionBooking[]>('/api/institution/bookings', {}, token),

  generateSlots: (
    token: string,
    payload: { serviceId: string; date: string; startTime: string; endTime: string },
  ) =>
    request<{ generated: number }>(
      '/api/institution/slots/generate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  checkInBooking: (token: string, bookingId: string) =>
    request<{ id: string; status: string; checkedInAt: string }>(
      `/api/institution/bookings/${bookingId}/check-in`,
      { method: 'POST' },
      token,
    ),

  completeBooking: (token: string, bookingId: string) =>
    request<{ id: string; status: string; completedAt: string }>(
      `/api/institution/bookings/${bookingId}/complete`,
      { method: 'POST' },
      token,
    ),
}