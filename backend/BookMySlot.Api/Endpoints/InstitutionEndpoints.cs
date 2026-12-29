using System.Security.Claims;
using BookMySlot.Api.Contracts;
using BookMySlot.Api.Data;
using BookMySlot.Api.Models;
using BookMySlot.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Endpoints;

public static class InstitutionEndpoints
{
    public static IEndpointRouteBuilder MapInstitutionEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/institution")
            .RequireAuthorization();

        // --- Institution Profile, Logo, Freeze & Soft-Delete ---
        group.MapGet("/profile", async (ClaimsPrincipal user, BookMySlotDbContext db, CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var inst = await db.Institutions
                .AsNoTracking()
                .FirstOrDefaultAsync(i => i.Id == institutionId.Value, ct);

            if (inst is null) return Results.NotFound(new { error = "Institution not found." });

            return Results.Ok(ToProfileDto(inst));
        });

        group.MapPut("/profile", async (
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            UpdateInstitutionProfileRequest request,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            if (string.IsNullOrWhiteSpace(request.Name))
                return Results.BadRequest(new { error = "Institution name is required." });
            if (string.IsNullOrWhiteSpace(request.Location))
                return Results.BadRequest(new { error = "Location is required." });
            if (string.IsNullOrWhiteSpace(request.CompanyPhone))
                return Results.BadRequest(new { error = "Company phone is required." });

            var inst = await db.Institutions
                .FirstOrDefaultAsync(i => i.Id == institutionId.Value, ct);

            if (inst is null) return Results.NotFound(new { error = "Institution not found." });

            inst.Name = request.Name.Trim();
            inst.Location = request.Location.Trim();
            inst.CompanyPhone = request.CompanyPhone.Trim();
            inst.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            return Results.Ok(ToProfileDto(inst));
        });

        group.MapPost("/profile/logo", async (
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            IFileStorageService storage,
            IFormFile file,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var inst = await db.Institutions
                .FirstOrDefaultAsync(i => i.Id == institutionId.Value, ct);

            if (inst is null) return Results.NotFound(new { error = "Institution not found." });

            try
            {
                var logoUrl = await storage.SaveInstitutionLogoAsync(inst.Id, file, ct);
                inst.LogoUrl = logoUrl;
                inst.UpdatedAt = DateTimeOffset.UtcNow;
                await db.SaveChangesAsync(ct);

                return Results.Ok(new { logoUrl = inst.LogoUrl });
            }
            catch (InvalidOperationException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
        }).DisableAntiforgery();

        group.MapDelete("/profile/logo", async (
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            IFileStorageService storage,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var inst = await db.Institutions
                .FirstOrDefaultAsync(i => i.Id == institutionId.Value, ct);

            if (inst is null) return Results.NotFound(new { error = "Institution not found." });

            await storage.DeleteByRelativeUrlAsync(inst.LogoUrl, ct);
            inst.LogoUrl = null;
            inst.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.NoContent();
        });

        group.MapPost("/profile/slots/freeze-unused", async (
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var now = DateTimeOffset.UtcNow;

            var unusedSlots = await db.TimeSlots
                .Include(ts => ts.Service)
                .Where(ts => ts.Service.InstitutionId == institutionId.Value
                    && ts.IsAvailable
                    && ts.StartTime >= now)
                .ToListAsync(ct);

            foreach (var slot in unusedSlots)
            {
                slot.IsAvailable = false;
            }

            if (unusedSlots.Count > 0)
            {
                await db.SaveChangesAsync(ct);
            }

            return Results.Ok(new FreezeSlotsResultDto(unusedSlots.Count));
        });

        group.MapPost("/profile/freeze", async (
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            FreezeAccountRequest request,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            if (request.Days is < 1 or > 365)
                return Results.BadRequest(new { error = "Freeze duration must be between 1 and 365 days." });

            var inst = await db.Institutions
                .FirstOrDefaultAsync(i => i.Id == institutionId.Value, ct);

            if (inst is null) return Results.NotFound(new { error = "Institution not found." });
            if (inst.DeletedAt is not null)
                return Results.BadRequest(new { error = "Deleted accounts cannot be frozen." });

            var now = DateTimeOffset.UtcNow;
            inst.FrozenUntil = now.AddDays(request.Days);
            inst.FreezeReason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim();
            inst.UpdatedAt = now;

            await db.SaveChangesAsync(ct);

            return Results.Ok(ToProfileDto(inst));
        });

        group.MapPost("/profile/unfreeze", async (
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var inst = await db.Institutions
                .FirstOrDefaultAsync(i => i.Id == institutionId.Value, ct);

            if (inst is null) return Results.NotFound(new { error = "Institution not found." });
            if (inst.DeletedAt is not null)
                return Results.BadRequest(new { error = "Deleted accounts cannot be unfrozen." });

            inst.FrozenUntil = null;
            inst.FreezeReason = null;
            inst.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            return Results.Ok(ToProfileDto(inst));
        });

        group.MapDelete("/profile", async (
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var inst = await db.Institutions
                .FirstOrDefaultAsync(i => i.Id == institutionId.Value, ct);

            if (inst is null) return Results.NotFound(new { error = "Institution not found." });

            var now = DateTimeOffset.UtcNow;
            inst.IsActive = false;
            inst.DeletedAt = now;
            inst.FrozenUntil = null;
            inst.UpdatedAt = now;

            // Also freeze future unused slots so public visitors cannot book them.
            var unusedSlots = await db.TimeSlots
                .Include(ts => ts.Service)
                .Where(ts => ts.Service.InstitutionId == institutionId.Value
                    && ts.IsAvailable
                    && ts.StartTime >= now)
                .ToListAsync(ct);

            foreach (var slot in unusedSlots)
            {
                slot.IsAvailable = false;
            }

            await db.SaveChangesAsync(ct);

            return Results.NoContent();
        });

        // --- Services CRUD ---
        group.MapGet("/services", async (ClaimsPrincipal user, BookMySlotDbContext db, CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var services = await db.Services
                .AsNoTracking()
                .Where(s => s.InstitutionId == institutionId.Value)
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

        group.MapPost("/services", async (
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            UpsertServiceRequest request,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var validationError = ValidateServiceRequest(request);
            if (validationError is not null)
                return Results.BadRequest(new { error = validationError });

            var institution = await db.Institutions
                .AsNoTracking()
                .FirstOrDefaultAsync(i => i.Id == institutionId.Value, ct);
            if (institution is null) return Results.NotFound();

            if (!HasActiveAccess(institution))
                return Results.Json(
                    new { error = "Your 30-day free trial has ended. Please select a plan to continue." },
                    statusCode: StatusCodes.Status402PaymentRequired
                );

            var service = new Service
            {
                Id = Guid.NewGuid(),
                InstitutionId = institutionId.Value,
                Name = request.Name.Trim(),
                Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
                SlotDurationMins = request.SlotDurationMins,
                GracePeriodMins = request.GracePeriodMins,
                IsActive = request.IsActive
            };

            db.Services.Add(service);
            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/institution/services/{service.Id}", new ServiceDto(
                service.Id,
                service.Name,
                service.Description,
                service.SlotDurationMins,
                service.GracePeriodMins,
                service.IsActive
            ));
        });

        group.MapPut("/services/{serviceId:guid}", async (
            Guid serviceId,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            UpsertServiceRequest request,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var validationError = ValidateServiceRequest(request);
            if (validationError is not null)
                return Results.BadRequest(new { error = validationError });

            var service = await db.Services
                .FirstOrDefaultAsync(s => s.Id == serviceId && s.InstitutionId == institutionId.Value, ct);

            if (service is null)
                return Results.NotFound(new { error = "Service not found." });

            service.Name = request.Name.Trim();
            service.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
            service.SlotDurationMins = request.SlotDurationMins;
            service.GracePeriodMins = request.GracePeriodMins;
            service.IsActive = request.IsActive;

            await db.SaveChangesAsync(ct);

            return Results.Ok(new ServiceDto(
                service.Id,
                service.Name,
                service.Description,
                service.SlotDurationMins,
                service.GracePeriodMins,
                service.IsActive
            ));
        });

        group.MapDelete("/services/{serviceId:guid}", async (
            Guid serviceId,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var service = await db.Services
                .FirstOrDefaultAsync(s => s.Id == serviceId && s.InstitutionId == institutionId.Value, ct);

            if (service is null)
                return Results.NotFound(new { error = "Service not found." });

            var hasBookings = await db.Bookings
                .AnyAsync(b => b.Slot.ServiceId == serviceId, ct);

            if (hasBookings)
            {
                return Results.Conflict(new
                {
                    error = "This service has existing bookings and cannot be deleted. Pause it instead."
                });
            }

            db.Services.Remove(service);
            await db.SaveChangesAsync(ct);

            return Results.NoContent();
        });

        // --- Queue & Bookings ---
        group.MapGet("/bookings", async (
            string? date,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var targetDate = DateOnly.TryParse(date, out var parsed)
                ? parsed
                : DateOnly.FromDateTime(DateTime.UtcNow);

            var dayStart = targetDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            var dayEnd = dayStart.AddDays(1);

            var bookings = await db.Bookings
                .AsNoTracking()
                .Include(b => b.Slot)
                .ThenInclude(s => s.Service)
                .Where(b => b.Slot.Service.InstitutionId == institutionId.Value
                    && b.Slot.StartTime >= dayStart
                    && b.Slot.StartTime < dayEnd)
                .OrderBy(b => b.Slot.StartTime)
                .Select(b => new InstitutionBookingDto(
                    b.Id,
                    b.BookingCode,
                    b.CustomerName,
                    b.CustomerPhone,
                    b.Slot.StartTime,
                    b.GraceExpiresAt,
                    b.Status
                ))
                .ToListAsync(ct);

            return Results.Ok(bookings);
        });

        group.MapPost("/bookings/{bookingId:guid}/check-in", async (
            Guid bookingId,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var booking = await db.Bookings
                .Include(b => b.Slot)
                .ThenInclude(s => s.Service)
                .FirstOrDefaultAsync(b => b.Id == bookingId && b.Slot.Service.InstitutionId == institutionId.Value, ct);

            if (booking is null) return Results.NotFound(new { error = "Booking not found." });

            booking.Status = BookingStatuses.CheckedIn;
            booking.CheckedInAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.Ok(new
            {
                id = booking.Id,
                status = booking.Status,
                checkedInAt = booking.CheckedInAt
            });
        });

        group.MapPost("/bookings/{bookingId:guid}/complete", async (
            Guid bookingId,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var booking = await db.Bookings
                .Include(b => b.Slot)
                .ThenInclude(s => s.Service)
                .FirstOrDefaultAsync(b => b.Id == bookingId && b.Slot.Service.InstitutionId == institutionId.Value, ct);

            if (booking is null) return Results.NotFound(new { error = "Booking not found." });

            booking.Status = BookingStatuses.Completed;
            booking.CompletedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.Ok(new
            {
                id = booking.Id,
                status = booking.Status,
                completedAt = booking.CompletedAt
            });
        });

        // --- Slot Generation ---
        group.MapPost("/slots/generate", async (
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            GenerateSlotsRequest request,
            CancellationToken ct) =>
        {
            var institutionId = GetInstitutionId(user);
            if (institutionId is null) return Results.Unauthorized();

            var service = await db.Services
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.Id == request.ServiceId && s.InstitutionId == institutionId.Value, ct);

            if (service is null) return Results.NotFound(new { error = "Service not found." });
            if (!service.IsActive)
                return Results.BadRequest(new { error = "Cannot generate slots for a paused service." });

            if (!DateOnly.TryParse(request.Date, out var targetDate)
                || !TimeOnly.TryParse(request.StartTime, out var startTime)
                || !TimeOnly.TryParse(request.EndTime, out var endTime)
                || endTime <= startTime)
            {
                return Results.BadRequest(new { error = "Invalid date or time range." });
            }

            var cursor = new DateTimeOffset(targetDate.ToDateTime(startTime), TimeSpan.Zero);
            var end = new DateTimeOffset(targetDate.ToDateTime(endTime), TimeSpan.Zero);
            var duration = TimeSpan.FromMinutes(service.SlotDurationMins);

            var existingStarts = await db.TimeSlots
                .AsNoTracking()
                .Where(ts => ts.ServiceId == service.Id && ts.StartTime >= cursor && ts.StartTime < end)
                .Select(ts => ts.StartTime)
                .ToListAsync(ct);

            var existingSet = existingStarts.ToHashSet();
            var toAdd = new List<TimeSlot>();

            while (cursor + duration <= end)
            {
                if (!existingSet.Contains(cursor))
                {
                    toAdd.Add(new TimeSlot
                    {
                        Id = Guid.NewGuid(),
                        ServiceId = service.Id,
                        StartTime = cursor,
                        EndTime = cursor + duration,
                        IsAvailable = true
                    });
                }
                cursor += duration;
            }

            if (toAdd.Count > 0)
            {
                db.TimeSlots.AddRange(toAdd);
                await db.SaveChangesAsync(ct);
            }

            return Results.Ok(new { generated = toAdd.Count });
        });

        return app;
    }

    private static InstitutionProfileDto ToProfileDto(Institution inst) =>
        new(
            inst.Id,
            inst.Name,
            inst.Slug,
            inst.Email,
            inst.Location,
            inst.CompanyPhone,
            inst.LogoUrl,
            inst.IsActive,
            inst.FrozenUntil,
            inst.FreezeReason,
            inst.DeletedAt
        );

    private static Guid? GetInstitutionId(ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    private static string? ValidateServiceRequest(UpsertServiceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            return "Service name is required.";
        if (request.SlotDurationMins is < 5 or > 240)
            return "Estimated handling time must be between 5 and 240 minutes.";
        if (request.GracePeriodMins is < 0 or > 60)
            return "Grace period must be between 0 and 60 minutes.";
        return null;
    }

    private static bool HasActiveAccess(Institution inst)
    {
        if (!inst.IsActive || inst.DeletedAt is not null)
            return false;

        var now = DateTimeOffset.UtcNow;
        if (inst.FrozenUntil is not null && inst.FrozenUntil > now)
            return false;

        if (string.Equals(inst.SubscriptionStatus, "ACTIVE", StringComparison.OrdinalIgnoreCase))
            return inst.PaidUntil is null || inst.PaidUntil > now;

        if (string.Equals(inst.SubscriptionStatus, "TRIAL", StringComparison.OrdinalIgnoreCase))
            return inst.TrialEndsAt > now;

        return false;
    }
}