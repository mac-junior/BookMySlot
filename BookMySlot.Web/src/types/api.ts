// --- AUTH & PASSWORD GATE ---
export interface AuthResponse {
  token: string
  institutionId: string
  name: string
  slug: string
  mustChangePassword: boolean
}

// --- PUBLIC DIRECTORY & SLOTS ---
export interface InstitutionSummary {
  id: string
  name: string
  slug: string
  location: string
  companyPhone: string
  availableSlotsToday: number
}

export interface ServiceItem {
  id: string
  name: string
  description: string | null
  slotDurationMins: number
  gracePeriodMins: number
}

export interface TimeSlot {
  id: string
  startTime: string
  endTime: string
  isAvailable: boolean
}

// --- CUSTOMER BOOKING ---
export interface CreateBookingPayload {
  slotId: string
  customerName: string
  customerPhone: string
}

export interface BookingTicket {
  id: string
  bookingCode: string
  institutionName: string
  serviceName: string
  customerName: string
  status: 'BOOKED' | 'CHECKED_IN' | 'COMPLETED' | 'EXPIRED'
  slotStartTime: string
  graceExpiresAt: string
}

// --- INSTITUTION MANAGEMENT ---
export interface InstitutionBooking {
  id: string
  bookingCode: string
  customerName: string
  customerPhone: string
  status: 'BOOKED' | 'CHECKED_IN' | 'COMPLETED' | 'EXPIRED'
  slotStartTime: string
  graceExpiresAt: string
}

export interface CreateReviewPayload {
  rating: number
  message: string
  authorName?: string
}

// --- PRIVACY-SAFE PLATFORM TELEMETRY (NO PII) ---
export interface PlatformAuditEvent {
  id: string
  eventType:
    | 'BOOKING_CREATED'
    | 'BOOKING_CHECKED_IN'
    | 'BOOKING_COMPLETED'
    | 'BOOKING_EXPIRED'
    | 'SLOTS_GENERATED'
    | 'PASSWORD_CHANGED'
    | 'REVIEW_SUBMITTED'
  institutionSlug: string | null
  actorRef: string // Hashed/pseudonymized ID, never phone or email
  occurredAt: string
}

export interface PlatformReviewSummary {
  id: string
  rating: number
  message: string
  authorLabel: string // e.g. "Visitor" or first initial only
  createdAt: string
}

export interface CreatorOverview {
  activeInstitutions: number
  slotsOpenToday: number
  bookingsToday: number
  expiredToday: number
  reviewsCount: number
  recentEvents: PlatformAuditEvent[]
  reviews: PlatformReviewSummary[]
}