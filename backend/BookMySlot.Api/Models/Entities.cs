namespace BookMySlot.Api.Models;

public static class BookingStatuses
{
    public const string Booked = "BOOKED";
    public const string CheckedIn = "CHECKED_IN";
    public const string Completed = "COMPLETED";
    public const string Expired = "EXPIRED";
    public const string Cancelled = "CANCELLED";
}

public sealed class Institution
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public string CompanyPhone { get; set; } = string.Empty;
    public string? LogoUrl { get; set; }
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public bool MustChangePassword { get; set; }
    public bool IsActive { get; set; } = true;

    // Account freeze & soft-delete lifecycle
    public DateTimeOffset? FrozenUntil { get; set; }
    public string? FreezeReason { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }

    // Payment-ready 30-day free trial fields
    public string SubscriptionStatus { get; set; } = "TRIAL"; // TRIAL | ACTIVE | PAST_DUE | EXPIRED
    public DateTimeOffset TrialStartedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset TrialEndsAt { get; set; } = DateTimeOffset.UtcNow.AddDays(30);
    public DateTimeOffset? PaidUntil { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public ICollection<Service> Services { get; set; } = new List<Service>();
    public ICollection<Booking> Bookings { get; set; } = new List<Booking>();
}

public sealed class Service
{
    public Guid Id { get; set; }
    public Guid InstitutionId { get; set; }
    public Institution Institution { get; set; } = null!;

    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int SlotDurationMins { get; set; } = 15;
    public int GracePeriodMins { get; set; } = 10;
    public bool IsActive { get; set; } = true;

    public ICollection<TimeSlot> TimeSlots { get; set; } = new List<TimeSlot>();
}

public sealed class TimeSlot
{
    public Guid Id { get; set; }
    public Guid ServiceId { get; set; }
    public Service Service { get; set; } = null!;

    public DateTimeOffset StartTime { get; set; }
    public DateTimeOffset EndTime { get; set; }
    public bool IsAvailable { get; set; } = true;

    public ICollection<Booking> Bookings { get; set; } = new List<Booking>();
}

public sealed class Booking
{
    public Guid Id { get; set; }
    public string BookingCode { get; set; } = string.Empty;

    public Guid InstitutionId { get; set; }
    public Institution Institution { get; set; } = null!;

    public Guid SlotId { get; set; }
    public TimeSlot Slot { get; set; } = null!;

    public string CustomerName { get; set; } = string.Empty;
    public string CustomerPhone { get; set; } = string.Empty;
    public string Status { get; set; } = BookingStatuses.Booked;
    public DateTimeOffset GraceExpiresAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? CheckedInAt { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
}

public sealed class PlatformReview
{
    public Guid Id { get; set; }
    public Guid? InstitutionId { get; set; }
    public Institution? Institution { get; set; }

    public string? AuthorName { get; set; }
    public int Rating { get; set; }
    public string Message { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}