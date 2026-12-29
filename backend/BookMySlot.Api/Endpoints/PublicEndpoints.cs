using BookMySlot.Api.Contracts;
using BookMySlot.Api.Data;
using BookMySlot.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Endpoints;

public static class PublicEndpoints
{
    public static IEndpointRouteBuilder MapPublicEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/public");

        group.MapGet("/institutions", async (BookMySlotDbContext db, CancellationToken ct) =>
        {
            var todayStart = new DateTimeOffset(DateTime.UtcNow.Date, TimeSpan.Zero);
            var todayEnd = todayStart.AddDays(1);

            var institutions = await db.Institutions
                .AsNoTracking()
                .Where(i => i.IsActive)
                .OrderBy(i => i.Name)
                .Select(i => new InstitutionSummaryDto(
                    i.Id,
                    i.Name,
                    i.Slug,
                    i.Location,
                    i.CompanyPhone,
                    db.TimeSlots.Count(ts =>
                        ts.Service.InstitutionId == i.Id
                        && ts.Service.IsActive
                        && ts.IsAvailable
                        && ts.StartTime >= todayStart
                        && ts.StartTime < todayEnd)
                ))
                .ToListAsync(ct);

            return Results.Ok(institutions);
        });

        group.MapGet("/institutions/{slug}/services", async (
            string slug,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var services = await db.Services
                .AsNoTracking()
                .Where(s => s.Institution.Slug == slug && s.Institution.IsActive && s.IsActive)
                .OrderBy(s => s.Name)
                .Select(s => new ServiceDto(
                    s.Id,
                    s.Name,
                    s.Description,
                    s.SlotDurationMins,
                    s.GracePeriodMins,
                    s.IsActive
                ))
                .ToListAsync(ct);

            return Results.Ok(services);
        });

        group.MapGet("/services/{serviceId:guid}/slots", async (
            Guid serviceId,
            string? date,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var query = db.TimeSlots
                .AsNoTracking()
                .Where(ts => ts.ServiceId == serviceId && ts.Service.IsActive && ts.IsAvailable);

            if (DateOnly.TryParse(date, out var targetDate))
            {
                var dayStart = new DateTimeOffset(targetDate.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
                var dayEnd = dayStart.AddDays(1);
                query = query.Where(ts => ts.StartTime >= dayStart && ts.StartTime < dayEnd);
            }

            var slots = await query
                .OrderBy(ts => ts.StartTime)
                .Select(ts => new TimeSlotDto(
                    ts.Id,
                    ts.ServiceId,
                    ts.StartTime,
                    ts.EndTime,
                    ts.IsAvailable
                ))
                .ToListAsync(ct);

            return Results.Ok(slots);
        });

        group.MapPost("/bookings", async (
            CreateBookingRequest request,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.CustomerName) || string.IsNullOrWhiteSpace(request.CustomerPhone))
                return Results.BadRequest(new { error = "Name and phone number are required." });

            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var slot = await db.TimeSlots
                .Include(ts => ts.Service)
                .ThenInclude(s => s.Institution)
                .FirstOrDefaultAsync(ts => ts.Id == request.SlotId, ct);

            if (slot is null || !slot.IsAvailable || !slot.Service.IsActive)
                return Results.Conflict(new { error = "That slot is no longer available." });

            if (request.ServiceId.HasValue && slot.ServiceId != request.ServiceId.Value)
                return Results.BadRequest(new { error = "Slot does not belong to the selected service." });

            var now = DateTimeOffset.UtcNow;
            var code = $"BMS-{Random.Shared.Next(100000, 999999)}";

            var booking = new Booking
            {
                Id = Guid.NewGuid(),
                BookingCode = code,
                InstitutionId = slot.Service.InstitutionId,
                SlotId = slot.Id,
                CustomerName = request.CustomerName.Trim(),
                CustomerPhone = request.CustomerPhone.Trim(),
                Status = BookingStatuses.Booked,
                GraceExpiresAt = slot.StartTime.AddMinutes(slot.Service.GracePeriodMins),
                CreatedAt = now
            };

            slot.IsAvailable = false;

            db.Bookings.Add(booking);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            return Results.Created($"/api/public/bookings/{booking.BookingCode}", new BookingTicketDto(
                booking.Id,
                booking.BookingCode,
                slot.Service.Institution.Name,
                slot.Service.Name,
                slot.StartTime,
                booking.GraceExpiresAt,
                booking.Status,
                booking.CustomerName,
                booking.CustomerPhone
            ));
        });

        group.MapGet("/bookings/{code}", async (
            string code,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var normalized = code.Trim().ToUpperInvariant();

            var booking = await db.Bookings
                .AsNoTracking()
                .Include(b => b.Institution)
                .Include(b => b.Slot)
                .ThenInclude(ts => ts.Service)
                .FirstOrDefaultAsync(b => b.BookingCode == normalized, ct);

            if (booking is null)
                return Results.NotFound(new { error = "Booking code not found." });

            return Results.Ok(new BookingTicketDto(
                booking.Id,
                booking.BookingCode,
                booking.Institution.Name,
                booking.Slot.Service.Name,
                booking.Slot.StartTime,
                booking.GraceExpiresAt,
                booking.Status,
                booking.CustomerName,
                booking.CustomerPhone
            ));
        });

        group.MapPost("/reviews", async (
            CreateReviewRequest request,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            if (request.Rating is < 1 or > 5)
                return Results.BadRequest(new { error = "Rating must be between 1 and 5." });
            if (string.IsNullOrWhiteSpace(request.Message))
                return Results.BadRequest(new { error = "Please include a review message." });

            var review = new PlatformReview
            {
                Id = Guid.NewGuid(),
                InstitutionId = request.InstitutionId,
                AuthorName = string.IsNullOrWhiteSpace(request.AuthorName) ? null : request.AuthorName.Trim(),
                Rating = request.Rating,
                Message = request.Message.Trim(),
                CreatedAt = DateTimeOffset.UtcNow
            };

            db.PlatformReviews.Add(review);
            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/public/reviews/{review.Id}", new { id = review.Id });
        });

        return app;
    }
}