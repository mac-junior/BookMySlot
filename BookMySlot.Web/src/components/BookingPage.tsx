import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../lib/api'
import type {
    BookingTicket,
    InstitutionSummary,
    ServiceItem,
    TimeSlot,
} from '../types/api'
import { Spinner } from './Spinner'

interface BookingPageProps {
    initialSlug?: string
}

function formatTime(iso: string) {
    return new Date(iso).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
    })
}

function isSlotInPast(startTimeIso: string, gracePeriodMins: number) {
    const startMs = new Date(startTimeIso).getTime()
    const graceEndMs = startMs + gracePeriodMins * 60_000
    return Date.now() > graceEndMs
}

function downloadQrPng(container: HTMLDivElement | null, code: string) {
    const svg = container?.querySelector('svg')
    if (!svg) return

    const serializer = new XMLSerializer()
    const svgString = serializer.serializeToString(svg)
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)

    const img = new Image()
    img.onload = () => {
        const size = 360
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size

        const ctx = canvas.getContext('2d')
        if (!ctx) {
            URL.revokeObjectURL(url)
            return
        }

        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, size, size)
        ctx.drawImage(img, 24, 24, size - 48, size - 48)

        const pngUrl = canvas.toDataURL('image/png')
        const link = document.createElement('a')
        link.href = pngUrl
        link.download = `${code}.png`
        link.click()

        URL.revokeObjectURL(url)
    }
    img.src = url
}

export function BookingPage({ initialSlug }: BookingPageProps) {
    const [institutions, setInstitutions] = useState<InstitutionSummary[]>([])
    const [selectedSlug, setSelectedSlug] = useState(initialSlug ?? '')

    const [services, setServices] = useState<ServiceItem[]>([])
    const [selectedServiceId, setSelectedServiceId] = useState('')

    const [date, setDate] = useState(() =>
        new Date().toISOString().slice(0, 10)
    )

    const [slots, setSlots] = useState<TimeSlot[]>([])
    const [selectedSlotId, setSelectedSlotId] = useState('')

    const [customerName, setCustomerName] = useState('')
    const [customerPhone, setCustomerPhone] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const [error, setError] = useState('')
    const [ticket, setTicket] = useState<BookingTicket | null>(null)

    const [lookupCode, setLookupCode] = useState('')
    const [lookupLoading, setLookupLoading] = useState(false)
    const [lookupResult, setLookupResult] = useState<BookingTicket | null>(null)
    const [lookupError, setLookupError] = useState('')

    const ticketQrRef = useRef<HTMLDivElement | null>(null)
    const lookupQrRef = useRef<HTMLDivElement | null>(null)

    // Load institutions
    useEffect(() => {
        let cancelled = false

        api
            .getInstitutions()
            .then((list) => {
                if (cancelled) return

                setInstitutions(list)

                setSelectedSlug((current) => {
                    if (current) return current
                    if (initialSlug) return initialSlug
                    return list[0]?.slug ?? ''
                })
            })
            .catch((err: Error) => {
                if (!cancelled) setError(err.message)
            })

        return () => {
            cancelled = true
        }
    }, [initialSlug])

    // Load services whenever institution changes
    useEffect(() => {
        if (!selectedSlug) return

        let cancelled = false

        api
            .getInstitutionServices(selectedSlug)
            .then((list) => {
                if (cancelled) return

                setServices(list)
                setSelectedServiceId(list[0]?.id ?? '')
            })
            .catch((err: Error) => {
                if (!cancelled) {
                    setError(err.message)
                }
            })

        return () => {
            cancelled = true
        }
    }, [selectedSlug])

    // Load available slots whenever service or date changes
    useEffect(() => {
        if (!selectedServiceId || !date) return

        let cancelled = false

        api
            .getServiceSlots(selectedServiceId, date)
            .then((list) => {
                if (!cancelled) {
                    setSlots(list)
                }
            })
            .catch((err: Error) => {
                if (!cancelled) {
                    setSlots([])
                    setError(err.message)
                }
            })

        return () => {
            cancelled = true
        }
    }, [selectedServiceId, date])

    // Handle institution changes
    function handleInstitutionChange(slug: string) {
        setSelectedSlug(slug)

        setServices([])
        setSelectedServiceId('')

        setSlots([])
        setSelectedSlotId('')

        setError('')
        setTicket(null)
    }

    // Handle service changes
    function handleServiceChange(serviceId: string) {
        setSelectedServiceId(serviceId)

        setSlots([])
        setSelectedSlotId('')

        setError('')
    }

    // Handle date changes
    function handleDateChange(newDate: string) {
        setDate(newDate)

        setSlots([])
        setSelectedSlotId('')

        setError('')
    }

    // Create booking
    async function handleBook(e: React.FormEvent) {
        e.preventDefault()

        if (!selectedSlotId) {
            setError('Please select an available time slot.')
            return
        }

        setError('')
        setSubmitting(true)

        try {
            const created = await api.createBooking({
                slotId: selectedSlotId,
                customerName: customerName.trim(),
                customerPhone: customerPhone.trim(),
            })

            setTicket(created)
            setLookupCode(created.bookingCode)
            setLookupResult(created)
            setLookupError('')
            setCustomerName('')
            setCustomerPhone('')

            const refreshed = await api.getServiceSlots(selectedServiceId, date)

            setSlots(refreshed)
            setSelectedSlotId('')
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Booking failed.'
            )
        } finally {
            setSubmitting(false)
        }
    }

    // Look up booking ticket
    async function handleLookup(e: React.FormEvent) {
        e.preventDefault()

        const code = lookupCode.trim().toUpperCase()
        if (!code) {
            setLookupError('Enter your BMS ticket code first (e.g. BMS-5478).')
            setLookupResult(null)
            return
        }

        setLookupError('')
        setLookupResult(null)
        setLookupLoading(true)

        try {
            const found = await api.getBookingByCode(code)
            setLookupResult(found)
        } catch (err) {
            setLookupError(
                err instanceof Error && err.message.includes('404')
                    ? `No ticket found for "${code}".`
                    : 'Ticket code not found. Double-check and try again.'
            )
        } finally {
            setLookupLoading(false)
        }
    }

    const selectedService = services.find(
        (s) => s.id === selectedServiceId
    )

    return (
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <div className="mb-8">
                <h1 className="text-3xl font-extrabold text-[#0F172A]">
                    Book a Counter Slot
                </h1>

                <p className="mt-2 text-sm text-slate-600">
                    Select a location, service, and live time slot. No account required.
                </p>
            </div>

            <div className="grid gap-8 lg:grid-cols-3">
                {/* Left: Booking Workflow */}
                <div className="space-y-6 lg:col-span-2">
                    {ticket && (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
                            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="text-lg font-bold text-emerald-900">
                                            Booking Confirmed!
                                        </h2>

                                        <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
                                            {ticket.bookingCode}
                                        </span>
                                    </div>

                                    <p className="mt-2 text-sm text-emerald-800">
                                        {ticket.institutionName} — {ticket.serviceName} for{' '}
                                        <strong>{ticket.customerName}</strong>
                                    </p>

                                    <div className="mt-3 grid gap-2 text-xs text-emerald-900 sm:grid-cols-2">
                                        <div>
                                            <strong>Slot Time:</strong>{' '}
                                            {formatTime(ticket.slotStartTime)}
                                        </div>

                                        <div>
                                            <strong>Grace Deadline:</strong>{' '}
                                            {formatTime(ticket.graceExpiresAt)}
                                        </div>
                                    </div>

                                    <p className="mt-3 text-xs text-emerald-700">
                                        Show this QR pass or share your code at check-in.
                                    </p>
                                </div>

                                <div
                                    ref={ticketQrRef}
                                    className="flex shrink-0 flex-col items-center rounded-xl border border-emerald-200 bg-white p-3 shadow-sm"
                                >
                                    <QRCodeSVG value={ticket.bookingCode} size={116} level="M" />
                                    <span className="mt-2 font-mono text-[11px] font-bold text-[#0F172A]">
                                        {ticket.bookingCode}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => downloadQrPng(ticketQrRef.current, ticket.bookingCode)}
                                        className="mt-2 rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] transition hover:bg-slate-50"
                                    >
                                        Save QR
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                            {error}
                        </div>
                    )}

                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="grid gap-4 sm:grid-cols-3">
                            {/* Institution */}
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                                    Location
                                </label>

                                <select
                                    value={selectedSlug}
                                    onChange={(e) =>
                                        handleInstitutionChange(e.target.value)
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                                >
                                    {institutions.map((i) => (
                                        <option key={i.id} value={i.slug}>
                                            {i.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Service */}
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                                    Service
                                </label>

                                <select
                                    value={selectedServiceId}
                                    onChange={(e) =>
                                        handleServiceChange(e.target.value)
                                    }
                                    disabled={!services.length}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none disabled:bg-slate-100"
                                >
                                    {services.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name} ({s.slotDurationMins}m)
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Date */}
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                                    Date
                                </label>

                                <input
                                    type="date"
                                    value={date}
                                    onChange={(e) =>
                                        handleDateChange(e.target.value)
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                                />
                            </div>
                        </div>

                        {selectedService && (
                            <p className="mt-3 text-xs text-slate-500">
                                {selectedService.description ??
                                    'Counter service appointment.'}{' '}
                                Grace period:{' '}
                                <strong>
                                    {selectedService.gracePeriodMins} mins
                                </strong>{' '}
                                after start time.
                            </p>
                        )}

                        {/* Available Slots */}
                        <div className="mt-6">
                            <h3 className="mb-3 text-sm font-bold text-[#0F172A]">
                                Select a Time Slot
                            </h3>

                            {slots.length === 0 ? (
                                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                                    No slots available for this service and date.
                                </div>
                            ) : (
                                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
                                    {slots.map((slot) => {
                                        const isPast = isSlotInPast(
                                            slot.startTime,
                                            selectedService?.gracePeriodMins ?? 0
                                        )
                                        const disabled = !slot.isAvailable || isPast
                                        const selected = selectedSlotId === slot.id

                                        return (
                                            <button
                                                key={slot.id}
                                                type="button"
                                                disabled={disabled}
                                                title={
                                                    isPast
                                                        ? 'Time slot has passed'
                                                        : !slot.isAvailable
                                                            ? 'Already booked'
                                                            : undefined
                                                }
                                                onClick={() => setSelectedSlotId(slot.id)}
                                                className={`rounded-lg border px-2 py-2.5 text-xs font-semibold transition ${
                                                    disabled
                                                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                                                        : selected
                                                            ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-sm'
                                                            : 'border-slate-300 bg-white text-[#0F172A] hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                                                }`}
                                            >
                                                {formatTime(slot.startTime)}
                                            </button>
                                        )
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Booking Form */}
                        <form
                            onSubmit={handleBook}
                            className="mt-6 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2"
                        >
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                                    Full Name
                                </label>

                                <input
                                    type="text"
                                    required
                                    value={customerName}
                                    onChange={(e) => setCustomerName(e.target.value)}
                                    placeholder="e.g. Ndongo Paul"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                                    Phone Number
                                </label>

                                <input
                                    type="tel"
                                    required
                                    value={customerPhone}
                                    onChange={(e) => setCustomerPhone(e.target.value)}
                                    placeholder="e.g. +237 670 123 456"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
                                />
                            </div>

                            <div className="sm:col-span-2">
                                <button
                                    type="submit"
                                    disabled={submitting || !selectedSlotId}
                                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                                >
                                    {submitting && <Spinner />}
                                    {submitting
                                        ? 'Reserving Slot...'
                                        : 'Confirm Booking'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>

                {/* Right: Ticket Lookup */}
                <div className="space-y-6">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <h2 className="text-lg font-bold text-[#0F172A]">
                            Check Ticket Status
                        </h2>

                        <p className="mt-1 text-xs text-slate-500">
                            Already booked? Enter your BMS code to view your live
                            status, grace deadline, and QR pass.
                        </p>

                        <form
                            onSubmit={handleLookup}
                            className="mt-4 space-y-3"
                        >
                            <input
                                type="text"
                                value={lookupCode}
                                onChange={(e) => setLookupCode(e.target.value)}
                                placeholder="BMS-4829"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-[#1D4ED8] focus:outline-none"
                            />

                            <button
                                type="submit"
                                disabled={lookupLoading}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-80"
                            >
                                {lookupLoading && <Spinner className="h-3.5 w-3.5" />}
                                {lookupLoading ? 'Checking...' : 'Lookup Ticket'}
                            </button>
                        </form>

                        {lookupError && (
                            <p className="mt-3 text-xs text-red-600">
                                {lookupError}
                            </p>
                        )}

                        {lookupResult && (
                            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-[#0F172A]">
                                        {lookupResult.bookingCode}
                                    </span>

                                    <span className="rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-[#1D4ED8]">
                                        {lookupResult.status}
                                    </span>
                                </div>

                                <p className="mt-2 text-slate-700">
                                    {lookupResult.institutionName}
                                </p>

                                <p className="text-slate-600">
                                    {lookupResult.serviceName}
                                </p>

                                <p className="mt-2 text-slate-500">
                                    Start: {formatTime(lookupResult.slotStartTime)} ·
                                    Grace ends:{' '}
                                    {formatTime(lookupResult.graceExpiresAt)}
                                </p>

                                <div
                                    ref={lookupQrRef}
                                    className="mt-3 flex flex-col items-center rounded-lg border border-slate-200 bg-white p-2.5"
                                >
                                    <QRCodeSVG value={lookupResult.bookingCode} size={96} level="M" />
                                    <button
                                        type="button"
                                        onClick={() => downloadQrPng(lookupQrRef.current, lookupResult.bookingCode)}
                                        className="mt-2 rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] transition hover:bg-slate-50"
                                    >
                                        Save QR
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}