namespace BookMySlot.Api.Models;

// Admin-seeded bank/institution; forces a password change on first login.
public sealed class Institution
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty; // URL-safe identifier (e.g., nfc-bamenda).
    public string Location { get; set; } = string.Empty;
    public string CompanyPhone { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty; // BCrypt hash, never plain text.
    public bool MustChangePassword { get; set; } = true; // Gates dashboard access until reset.
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    // Navigation properties for EF Core relationships.
    public ICollection<Service> Services { get; set; } = [];
    public ICollection<Booking> Bookings { get; set; } = [];
}

// Service offered by an institution (e.g., Cash Deposit) with slot & grace rules.
public sealed class Service
{
    public Guid Id { get; set; }
    public Guid InstitutionId { get; set; } // FK -> institutions.id.
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int SlotDurationMins { get; set; } // Length of each bookable interval.
    public int GracePeriodMins { get; set; } // Late window before auto-revocation.
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }

    public Institution Institution { get; set; } = null!;
    public ICollection<TimeSlot> TimeSlots { get; set; } = [];
}

// Generated time window for a service; availability updates with bookings/expiry.
public sealed class TimeSlot
{
    public Guid Id { get; set; }
    public Guid ServiceId { get; set; } // FK -> services.id.
    public DateTimeOffset StartTime { get; set; } // Stored in UTC (timestamptz).
    public DateTimeOffset EndTime { get; set; }
    public bool IsAvailable { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }

    public Service Service { get; set; } = null!;
    public ICollection<Booking> Bookings { get; set; } = [];
}

// Unauthenticated customer reservation tied to a slot and grace deadline.
public sealed class Booking
{
    public Guid Id { get; set; }
    public Guid SlotId { get; set; } // FK -> time_slots.id.
    public Guid InstitutionId { get; set; } // FK -> institutions.id (fast branch queries).
    public string BookingCode { get; set; } = string.Empty; // Short ticket code (e.g., BMS-4829).
    public string CustomerName { get; set; } = string.Empty;
    public string CustomerPhone { get; set; } = string.Empty;
    public string Status { get; set; } = BookingStatuses.Booked;
    public DateTimeOffset GraceExpiresAt { get; set; } // Background worker expires past this.
    public DateTimeOffset? CheckedInAt { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; }

    public TimeSlot Slot { get; set; } = null!;
    public Institution Institution { get; set; } = null!;
}

// Public user feedback/reviews submitted without authentication.
public sealed class PlatformReview
{
    public Guid Id { get; set; }
    public int Rating { get; set; } // 1 to 5.
    public string Message { get; set; } = string.Empty;
    public string? AuthorName { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

// Allowed booking states matching the DB CHECK constraint.
public static class BookingStatuses
{
    public const string Booked = "BOOKED";
    public const string CheckedIn = "CHECKED_IN";
    public const string Completed = "COMPLETED";
    public const string Expired = "EXPIRED";
    public const string Cancelled = "CANCELLED";
}