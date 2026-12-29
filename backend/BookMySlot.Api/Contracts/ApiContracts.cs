namespace BookMySlot.Api.Contracts;

public sealed record InstitutionSummaryDto(
    Guid Id,
    string Name,
    string Slug,
    string Location,
    string CompanyPhone,
    int AvailableSlotsToday = 0,
    string? LogoUrl = null
);

public sealed record InstitutionProfileDto(
    Guid Id,
    string Name,
    string Slug,
    string Email,
    string Location,
    string CompanyPhone,
    string? LogoUrl,
    bool IsActive,
    DateTimeOffset? FrozenUntil,
    string? FreezeReason,
    DateTimeOffset? DeletedAt
);

public sealed record UpdateInstitutionProfileRequest(
    string Name,
    string Location,
    string CompanyPhone
);

public sealed record FreezeAccountRequest(
    int Days,
    string? Reason = null
);

public sealed record FreezeSlotsResultDto(
    int FrozenCount
);

public sealed record ServiceDto(
    Guid Id,
    string Name,
    string? Description,
    int SlotDurationMins,
    int GracePeriodMins,
    bool IsActive = true
);

public sealed record UpsertServiceRequest(
    string Name,
    string? Description,
    int SlotDurationMins,
    int GracePeriodMins,
    bool IsActive = true
);

public sealed record TimeSlotDto(
    Guid Id,
    Guid ServiceId,
    DateTimeOffset StartTime,
    DateTimeOffset EndTime,
    bool IsAvailable = true
);

public sealed record CreateBookingRequest(
    Guid SlotId,
    string CustomerName,
    string CustomerPhone,
    Guid? ServiceId = null
);

public sealed record BookingTicketDto(
    Guid Id,
    string BookingCode,
    string InstitutionName,
    string ServiceName,
    DateTimeOffset SlotStartTime,
    DateTimeOffset GraceExpiresAt,
    string Status,
    string CustomerName = "",
    string CustomerPhone = ""
);

public sealed record CreateReviewRequest(
    int Rating,
    string Message,
    Guid? InstitutionId = null,
    string? AuthorName = null
);

public sealed record InstitutionLoginRequest(
    string Email,
    string Password
);

public sealed record ChangePasswordRequest(
    string CurrentPassword,
    string NewPassword
);

public sealed record AuthResponse(
    string Token,
    string Name,
    string Slug,
    bool MustChangePassword,
    string SubscriptionStatus = "TRIAL",
    DateTimeOffset? TrialEndsAt = null,
    DateTimeOffset? PaidUntil = null,
    string? LogoUrl = null
);

public sealed record InstitutionBookingDto(
    Guid Id,
    string BookingCode,
    string CustomerName,
    string CustomerPhone,
    DateTimeOffset SlotStartTime,
    DateTimeOffset GraceExpiresAt,
    string Status
);

public sealed record GenerateSlotsRequest(
    Guid ServiceId,
    string Date,
    string StartTime,
    string EndTime
);