
 // --- SUBSCRIPTION ---
export type SubscriptionStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'EXPIRED'

export type BillingPlanId = 'daily' | 'monthly' | 'annual'

// --- PUBLIC DIRECTORY ---
export interface InstitutionSummary {
  id: string
  name: string
  slug: string
  location: string
  companyPhone: string
  availableSlotsToday: number
  logoUrl?: string | null
}

// --- INSTITUTION PROFILE ---
export interface InstitutionProfile {
  id: string
  name: string
  slug: string
  email: string
  location: string
  companyPhone: string
  logoUrl?: string | null
  isActive: boolean
  frozenUntil?: string | null
  freezeReason?: string | null
  deletedAt?: string | null
}

export interface UpdateInstitutionProfilePayload {
  name: string
  location: string
  companyPhone: string
}

export interface FreezeAccountPayload {
  days: number
  reason?: string
}

// --- SERVICES ---
export interface ServiceItem {
  id: string
  name: string
  description?: string | null
  slotDurationMins: number
  gracePeriodMins: number
  isActive?: boolean
}

export interface UpsertServicePayload {
  name: string
  description?: string
  slotDurationMins: number
  gracePeriodMins: number
  isActive: boolean
}

// --- TIME SLOTS ---
export interface TimeSlot {
  id: string
  serviceId: string
  startTime: string
  endTime: string
  isAvailable: boolean
}

// --- CUSTOMER BOOKINGS ---
export interface CreateBookingPayload {
  serviceId?: string
  slotId: string
  customerName: string
  customerPhone: string
}

export interface BookingTicket {
  id: string
  bookingCode: string
  institutionName: string
  serviceName: string
  slotStartTime: string
  graceExpiresAt: string
  status: string
  customerName: string
  customerPhone: string
}

// --- INSTITUTION BOOKINGS ---
export interface InstitutionBooking {
  id: string
  bookingCode: string
  customerName: string
  customerPhone: string
  slotStartTime: string
  graceExpiresAt: string
  status: string
}

export type BookingQueueItem = InstitutionBooking

// --- AUTHENTICATION ---
export interface AuthResponse {
  token: string
  name: string
  slug: string
  mustChangePassword: boolean
  subscriptionStatus?: SubscriptionStatus
  trialEndsAt?: string | null
  paidUntil?: string | null
  logoUrl?: string | null
}

// --- REVIEWS ---
export interface CreateReviewPayload {
  institutionId?: string
  authorName?: string
  rating: number
  message: string
}

// --- ADMIN ---
export interface AdminInstitutionRow {
  id: string
  name: string
  slug: string
  email: string
  location: string
  createdAt: string
  lastLoginAt: string | null
  subscriptionStatus: SubscriptionStatus
  trialEndsAt: string | null
  paidUntil: string | null
  isBlocked: boolean
}

export interface AdminErrorLog {
  id: string
  userEmail: string | null
  path: string
  statusCode: number
  message: string
  createdAt: string
}

export interface FeatureFlag {
  key: string
  label: string
  enabled: boolean
  updatedAt: string
}

export interface AdminAuditLog {
  id: string
  adminEmail: string
  action: string
  targetType: string
  targetId: string
  details: string | null
  createdAt: string
}

export interface AdminBranchPreview {
  institutionName: string
  services: ServiceItem[]
  bookings: InstitutionBooking[]
}
