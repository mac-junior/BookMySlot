namespace BookMySlot.Api.Contracts;

// --- AUTH & PASSWORD GATE ---
public sealed record InstitutionLoginRequest(string Email, string Password);
public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);
public sealed record AuthResponse(
    string Token,
    Guid InstitutionId,
    string Name,
    string Slug,
    bool MustChangePassword);

// --- PUBLIC DIRECTORY & SLOTS ---
public sealed record InstitutionSummaryDto(
    Guid Id,
    string Name,
    string Slug,
    string Location,
    string CompanyPhone,
    int AvailableSlotsToday);

public sealed record ServiceDto(
    Guid Id,
    string Name,
    string? Description,
    int SlotDurationMins,
    int GracePeriodMins);

public sealed record TimeSlotDto(
    Guid Id,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    bool IsAvailable);

// --- CUSTOMER BOOKING (NO AUTH) ---
public sealed record CreateBookingRequest(
    Guid SlotId,
    string CustomerName,
    string CustomerPhone);

public sealed record BookingTicketDto(
    Guid Id,
    string BookingCode,
    string InstitutionName,
    string ServiceName,
    string CustomerName,
    string Status,
    DateTimeOffset SlotStartTime,
    DateTimeOffset GraceExpiresAt);

// --- INSTITUTION MANAGEMENT ---
public sealed record CreateServiceRequest(
    string Name,
    string? Description,
    int SlotDurationMins,
    int GracePeriodMins);

public sealed record GenerateSlotsRequest(
    Guid ServiceId,
    DateOnly Date,
    TimeOnly StartTime,
    TimeOnly EndTime);

public sealed record InstitutionBookingDto(
    Guid Id,
    string BookingCode,
    string CustomerName,
    string CustomerPhone,
    string Status,
    DateTimeOffset SlotStartTime,
    DateTimeOffset GraceExpiresAt);

// --- PUBLIC FEEDBACK ---
public sealed record CreateReviewRequest(int Rating, string Message, string? AuthorName);
