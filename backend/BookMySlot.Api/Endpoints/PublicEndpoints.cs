using BookMySlot.Api.Contracts;
using BookMySlot.Api.Data;
using BookMySlot.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Endpoints;

// Public minimal API endpoints (no login required for citizens).
public static class PublicEndpoints
{
    public static void MapPublicEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/public").WithTags("Public");

        // GET /api/public/institutions — directory with today's live open slot counts
group.MapGet("/institutions", async (BookMySlotDbContext db, CancellationToken ct) =>
{
    var now = DateTimeOffset.UtcNow;
    var (_, todayEnd) = GetUtcDayBounds(DateOnly.FromDateTime(now.UtcDateTime));

    var institutions = await db.Institutions
        .Where(i => i.IsActive)
        .OrderBy(i => i.Name)
        .Select(i => new InstitutionSummaryDto(
            i.Id,
            i.Name,
            i.Slug,
            i.Location,
            i.CompanyPhone,
            i.Services
                .Where(s => s.IsActive)
                .SelectMany(s => s.TimeSlots.Select(t => new
                {
                    t.IsAvailable,
                    t.StartTime,
                    GraceEnd = t.StartTime.AddMinutes(s.GracePeriodMins)
                }))
                .Count(x => x.IsAvailable && x.StartTime < todayEnd && x.GraceEnd > now)))
        .ToListAsync(ct);

    return Results.Ok(institutions);
});

        // GET /api/public/institutions/{slug}/services — services for one branch
        group.MapGet("/institutions/{slug}/services", async (string slug, BookMySlotDbContext db, CancellationToken ct) =>
        {
            var services = await db.Services
                .Where(s => s.IsActive && s.Institution.Slug == slug && s.Institution.IsActive)
                .OrderBy(s => s.Name)
                .Select(s => new ServiceDto(s.Id, s.Name, s.Description, s.SlotDurationMins, s.GracePeriodMins))
                .ToListAsync(ct);

            return Results.Ok(services);
        });

        // GET /api/public/services/{serviceId}/slots — open slots for a service (optional UTC date)
        group.MapGet("/services/{serviceId:guid}/slots", async (
            Guid serviceId,
            DateOnly? date,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow);
            var (dayStart, dayEnd) = GetUtcDayBounds(targetDate);

            var slots = await db.TimeSlots
                .Where(t => t.ServiceId == serviceId && t.StartTime >= dayStart && t.StartTime < dayEnd)
                .OrderBy(t => t.StartTime)
                .Select(t => new TimeSlotDto(t.Id, t.StartTime, t.EndTime, t.IsAvailable))
                .ToListAsync(ct);

            return Results.Ok(slots);
        });

        // POST /api/public/bookings — reserve a slot with atomic double-booking protection
        group.MapPost("/bookings", async (
            CreateBookingRequest request,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.CustomerName) || string.IsNullOrWhiteSpace(request.CustomerPhone))
            {
                return Results.BadRequest(new { error = "Name and phone number are required." });
            }

            // Transaction ensures slot lock + booking insert succeed or fail together.
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var slot = await db.TimeSlots
                .Include(t => t.Service)
                .ThenInclude(s => s.Institution)
                .FirstOrDefaultAsync(t => t.Id == request.SlotId, ct);

            if (slot is null || !slot.IsAvailable)
            {
                return Results.Conflict(new { error = "This slot is no longer available." });
            }

            var graceExpiresAt = slot.StartTime.AddMinutes(slot.Service.GracePeriodMins).ToUniversalTime();
            if (DateTimeOffset.UtcNow > graceExpiresAt)
            {
                return Results.Conflict(new { error = "This time slot has already passed." });
            }

            var phone = request.CustomerPhone.Trim();
            var institutionId = slot.Service.InstitutionId;

            // Anti-spam guardrail: max 1 active booking per phone per institution.
            var hasActiveBooking = await db.Bookings.AnyAsync(b =>
                b.InstitutionId == institutionId &&
                b.CustomerPhone == phone &&
                (b.Status == BookingStatuses.Booked || b.Status == BookingStatuses.CheckedIn), ct);

            if (hasActiveBooking)
            {
                return Results.Conflict(new { error = "This phone number already has an active booking here." });
            }

            var bookingCode = await GenerateUniqueBookingCodeAsync(db, ct);

            var booking = new Booking
            {
                Id = Guid.NewGuid(),
                SlotId = slot.Id,
                InstitutionId = institutionId,
                BookingCode = bookingCode,
                CustomerName = request.CustomerName.Trim(),
                CustomerPhone = phone,
                Status = BookingStatuses.Booked,
                GraceExpiresAt = graceExpiresAt,
                CreatedAt = DateTimeOffset.UtcNow
            };

            slot.IsAvailable = false;
            db.Bookings.Add(booking);

            try
            {
                await db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
            }
            catch (DbUpdateException)
            {
                // Catches rare simultaneous clicks hitting uq_active_booking_per_slot or booking_code.
                await tx.RollbackAsync(ct);
                return Results.Conflict(new { error = "Slot was just booked by someone else." });
            }

            return Results.Created($"/api/public/bookings/{booking.BookingCode}", new BookingTicketDto(
                booking.Id,
                booking.BookingCode,
                slot.Service.Institution.Name,
                slot.Service.Name,
                booking.CustomerName,
                booking.Status,
                slot.StartTime,
                booking.GraceExpiresAt));
        }).RequireRateLimiting("public-write");

        // GET /api/public/bookings/{code} — lookup ticket & live grace deadline
        group.MapGet("/bookings/{code}", async (string code, BookMySlotDbContext db, CancellationToken ct) =>
        {
            var booking = await db.Bookings
                .Where(b => b.BookingCode == code.Trim().ToUpperInvariant())
                .Select(b => new BookingTicketDto(
                    b.Id,
                    b.BookingCode,
                    b.Institution.Name,
                    b.Slot.Service.Name,
                    b.CustomerName,
                    b.Status,
                    b.Slot.StartTime,
                    b.GraceExpiresAt))
                .FirstOrDefaultAsync(ct);

            return booking is null ? Results.NotFound() : Results.Ok(booking);
        });

        // POST /api/public/reviews — feedback form straight to platform_reviews
        group.MapPost("/reviews", async (
            CreateReviewRequest request,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            if (request.Rating is < 1 or > 5 || string.IsNullOrWhiteSpace(request.Message))
            {
                return Results.BadRequest(new { error = "Rating (1-5) and message are required." });
            }

            var review = new PlatformReview
            {
                Id = Guid.NewGuid(),
                Rating = request.Rating,
                Message = request.Message.Trim(),
                AuthorName = string.IsNullOrWhiteSpace(request.AuthorName) ? null : request.AuthorName.Trim(),
                CreatedAt = DateTimeOffset.UtcNow
            };

            db.PlatformReviews.Add(review);
            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/public/reviews/{review.Id}", new { review.Id });
        }).RequireRateLimiting("public-write");
    }

    // Anchors day boundaries strictly to UTC (+00:00) for Npgsql timestamptz queries.
    private static (DateTimeOffset Start, DateTimeOffset End) GetUtcDayBounds(DateOnly date)
    {
        var start = new DateTimeOffset(date.Year, date.Month, date.Day, 0, 0, 0, TimeSpan.Zero);
        return (start, start.AddDays(1));
    }

    // Retries briefly if a generated BMS-XXXX ticket code already exists.
    private static async Task<string> GenerateUniqueBookingCodeAsync(BookMySlotDbContext db, CancellationToken ct)
    {
        for (var attempt = 0; attempt < 10; attempt++)
        {
            var candidate = $"BMS-{Random.Shared.Next(1000, 9999)}";
            var exists = await db.Bookings.AnyAsync(b => b.BookingCode == candidate, ct);
            if (!exists)
            {
                return candidate;
            }
        }

        return $"BMS-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";
    }
}