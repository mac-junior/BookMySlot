using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using BookMySlot.Api.Contracts;
using BookMySlot.Api.Data;
using BookMySlot.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Endpoints;

// Authenticated routes for seeded institutions to manage services, slots, and check-ins.
public static class InstitutionEndpoints
{
    public static void MapInstitutionEndpoints(this WebApplication app)
    {
        // RequireAuthorization("PasswordResetDone") blocks access if pwd_change_required == "true".
        var group = app.MapGroup("/api/institution")
            .WithTags("Institution")
            .RequireAuthorization("PasswordResetDone");

        // GET /api/institution/services — list this branch's services
        group.MapGet("/services", async (ClaimsPrincipal user, BookMySlotDbContext db, CancellationToken ct) =>
        {
            if (!TryGetInstitutionId(user, out var institutionId))
            {
                return Results.Unauthorized();
            }

            var services = await db.Services
                .Where(s => s.InstitutionId == institutionId && s.IsActive)
                .OrderBy(s => s.Name)
                .Select(s => new ServiceDto(s.Id, s.Name, s.Description, s.SlotDurationMins, s.GracePeriodMins))
                .ToListAsync(ct);

            return Results.Ok(services);
        });

        // POST /api/institution/services — create a service with slot duration & grace rules
        group.MapPost("/services", async (
            CreateServiceRequest request,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            if (!TryGetInstitutionId(user, out var institutionId))
            {
                return Results.Unauthorized();
            }

            if (string.IsNullOrWhiteSpace(request.Name) || request.SlotDurationMins <= 0 || request.GracePeriodMins < 0)
            {
                return Results.BadRequest(new { error = "Valid name, positive duration, and non-negative grace period are required." });
            }

            var service = new Service
            {
                Id = Guid.NewGuid(),
                InstitutionId = institutionId,
                Name = request.Name.Trim(),
                Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
                SlotDurationMins = request.SlotDurationMins,
                GracePeriodMins = request.GracePeriodMins,
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow
            };

            db.Services.Add(service);
            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/institution/services/{service.Id}", new ServiceDto(
                service.Id,
                service.Name,
                service.Description,
                service.SlotDurationMins,
                service.GracePeriodMins));
        });

        // POST /api/institution/slots/generate — generate time slots for a date & window
        group.MapPost("/slots/generate", async (
            GenerateSlotsRequest request,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            if (!TryGetInstitutionId(user, out var institutionId))
            {
                return Results.Unauthorized();
            }

            var service = await db.Services
                .FirstOrDefaultAsync(s => s.Id == request.ServiceId && s.InstitutionId == institutionId, ct);

            if (service is null)
            {
                return Results.NotFound(new { error = "Service not found for this institution." });
            }

            if (request.EndTime <= request.StartTime)
            {
                return Results.BadRequest(new { error = "EndTime must be after StartTime." });
            }

            // Convert local Douala/WAT schedule into UTC before saving timestamptz rows.
            var watZone = TimeZoneInfo.FindSystemTimeZoneById("Africa/Douala");
            var step = TimeSpan.FromMinutes(service.SlotDurationMins);
            var cursor = request.StartTime;
            var created = 0;

            while (cursor.Add(step) <= request.EndTime)
            {
                var nextCursor = cursor.Add(step);
                var slotStartLocal = request.Date.ToDateTime(cursor);
                var slotEndLocal = request.Date.ToDateTime(nextCursor);

                var startUtc = new DateTimeOffset(slotStartLocal, watZone.GetUtcOffset(slotStartLocal)).ToUniversalTime();
                var endUtc = new DateTimeOffset(slotEndLocal, watZone.GetUtcOffset(slotEndLocal)).ToUniversalTime();

                // Skip duplicates if slots were already generated for this exact timestamp.
                var exists = await db.TimeSlots.AnyAsync(t => t.ServiceId == service.Id && t.StartTime == startUtc, ct);
                if (!exists)
                {
                    db.TimeSlots.Add(new TimeSlot
                    {
                        Id = Guid.NewGuid(),
                        ServiceId = service.Id,
                        StartTime = startUtc,
                        EndTime = endUtc,
                        IsAvailable = true,
                        CreatedAt = DateTimeOffset.UtcNow
                    });
                    created++;
                }

                cursor = nextCursor;
            }

            await db.SaveChangesAsync(ct);
            return Results.Ok(new { generated = created });
        });

        // GET /api/institution/bookings — today's bookings for this institution (UTC day bounds)
        group.MapGet("/bookings", async (ClaimsPrincipal user, BookMySlotDbContext db, CancellationToken ct) =>
        {
            if (!TryGetInstitutionId(user, out var institutionId))
            {
                return Results.Unauthorized();
            }

            var (todayStart, todayEnd) = GetUtcDayBounds(DateOnly.FromDateTime(DateTime.UtcNow));

            var bookings = await db.Bookings
                .Where(b => b.InstitutionId == institutionId && b.Slot.StartTime >= todayStart && b.Slot.StartTime < todayEnd)
                .OrderBy(b => b.Slot.StartTime)
                .Select(b => new InstitutionBookingDto(
                    b.Id,
                    b.BookingCode,
                    b.CustomerName,
                    b.CustomerPhone,
                    b.Status,
                    b.Slot.StartTime,
                    b.GraceExpiresAt))
                .ToListAsync(ct);

            return Results.Ok(bookings);
        });

        // POST /api/institution/bookings/{id}/check-in — mark customer arrived before grace expiry
        group.MapPost("/bookings/{id:guid}/check-in", async (
            Guid id,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            if (!TryGetInstitutionId(user, out var institutionId))
            {
                return Results.Unauthorized();
            }

            var booking = await db.Bookings
                .FirstOrDefaultAsync(b => b.Id == id && b.InstitutionId == institutionId, ct);

            if (booking is null)
            {
                return Results.NotFound();
            }

            if (booking.Status != BookingStatuses.Booked)
            {
                return Results.Conflict(new { error = $"Cannot check in a booking in {booking.Status} state." });
            }

            if (DateTimeOffset.UtcNow > booking.GraceExpiresAt)
            {
                return Results.Conflict(new { error = "Grace period has already expired." });
            }

            booking.Status = BookingStatuses.CheckedIn;
            booking.CheckedInAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.Ok(new { booking.Id, booking.Status, booking.CheckedInAt });
        });

        // POST /api/institution/bookings/{id}/complete — finish serving the customer
        group.MapPost("/bookings/{id:guid}/complete", async (
            Guid id,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            if (!TryGetInstitutionId(user, out var institutionId))
            {
                return Results.Unauthorized();
            }

            var booking = await db.Bookings
                .FirstOrDefaultAsync(b => b.Id == id && b.InstitutionId == institutionId, ct);

            if (booking is null)
            {
                return Results.NotFound();
            }

            if (booking.Status != BookingStatuses.CheckedIn)
            {
                return Results.Conflict(new { error = "Customer must be checked in before completing." });
            }

            booking.Status = BookingStatuses.Completed;
            booking.CompletedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.Ok(new { booking.Id, booking.Status, booking.CompletedAt });
        });
    }

    private static bool TryGetInstitutionId(ClaimsPrincipal user, out Guid institutionId)
    {
        var raw = user.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? user.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out institutionId);
    }

    // Anchors day boundaries strictly to UTC (+00:00) for Npgsql timestamptz queries.
    private static (DateTimeOffset Start, DateTimeOffset End) GetUtcDayBounds(DateOnly date)
    {
        var start = new DateTimeOffset(date.Year, date.Month, date.Day, 0, 0, 0, TimeSpan.Zero);
        return (start, start.AddDays(1));
    }
}