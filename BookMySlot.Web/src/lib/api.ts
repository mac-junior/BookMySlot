import type {
  AuthResponse,
  BillingPlanId,
  BookingTicket,
  CreateBookingPayload,
  CreateReviewPayload,
  FreezeAccountPayload,
  InstitutionBooking,
  InstitutionProfile,
  InstitutionSummary,
  ServiceItem,
  TimeSlot,
  UpdateInstitutionProfilePayload,
  UpsertServicePayload,
} from '../types/api'

export const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5299'

export function resolveAssetUrl(url?: string | null): string | null {
  if (!url) return null
  if (url.startsWith('http://') || url.startsWith('https://')) return url
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`
}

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
      if (res.status === 402) message = 'Your 30-day free trial has ended. Select a Daily, Monthly, or Annual plan to continue.'
      if (res.status === 403) message = 'Password change required before accessing this dashboard.'
      if (res.status === 409) message = 'This service has linked bookings and cannot be deleted. Pause it instead.'
      if (res.status === 429) message = 'Too many requests. Please wait a minute and try again.'
    }
    throw new Error(message)
  }

  if (res.status === 204) {
    return undefined as T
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
  getProfile: (token: string) =>
    request<InstitutionProfile>('/api/institution/profile', {}, token),

  updateProfile: (token: string, payload: UpdateInstitutionProfilePayload) =>
    request<InstitutionProfile>(
      '/api/institution/profile',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token,
    ),

  uploadProfileLogo: async (token: string, file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch(`${API_BASE}/api/institution/profile/logo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })
    if (!res.ok) {
      let message = `Upload failed (${res.status})`
      try {
        const body = await res.json()
        if (body?.error) message = body.error
      } catch {
        // keep default message
      }
      throw new Error(message)
    }
    return res.json() as Promise<{ logoUrl: string }>
  },

  deleteProfileLogo: (token: string) =>
    request<void>('/api/institution/profile/logo', { method: 'DELETE' }, token),

  freezeUnusedSlots: (token: string) =>
    request<{ frozenCount: number }>(
      '/api/institution/profile/slots/freeze-unused',
      { method: 'POST' },
      token,
    ),

  freezeAccount: (token: string, payload: FreezeAccountPayload) =>
    request<InstitutionProfile>(
      '/api/institution/profile/freeze',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  unfreezeAccount: (token: string) =>
    request<InstitutionProfile>(
      '/api/institution/profile/unfreeze',
      { method: 'POST' },
      token,
    ),

  deleteAccount: (token: string) =>
    request<void>('/api/institution/profile', { method: 'DELETE' }, token),

  getMyServices: (token: string) =>
    request<ServiceItem[]>('/api/institution/services', {}, token),

  createService: (token: string, payload: UpsertServicePayload) =>
    request<ServiceItem>(
      '/api/institution/services',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  updateService: (token: string, serviceId: string, payload: UpsertServicePayload) =>
    request<ServiceItem>(
      `/api/institution/services/${encodeURIComponent(serviceId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token,
    ),

  deleteService: (token: string, serviceId: string) =>
    request<void>(
      `/api/institution/services/${encodeURIComponent(serviceId)}`,
      { method: 'DELETE' },
      token,
    ),

  selectBillingPlan: (token: string, planId: BillingPlanId) =>
    request<{ status: string; planId: BillingPlanId }>(
      '/api/institution/billing/select-plan',
      {
        method: 'POST',
        body: JSON.stringify({ planId }),
      },
      token,
    ),

  getTodayBookings: (token: string) =>
    request<InstitutionBooking[]>('/api/institution/bookings', {}, token),

  getInstitutionBookings: (token: string, date?: string) => {
    const query = date ? `?date=${encodeURIComponent(date)}` : ''
    return request<InstitutionBooking[]>(`/api/institution/bookings${query}`, {}, token)
  },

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