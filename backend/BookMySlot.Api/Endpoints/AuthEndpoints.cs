using System.Security.Claims;
using BookMySlot.Api.Contracts;
using BookMySlot.Api.Data;
using BookMySlot.Api.Models;
using BookMySlot.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Endpoints;

public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth");

        group.MapPost("/login", async (
            InstitutionLoginRequest request,
            BookMySlotDbContext db,
            JwtTokenService jwt,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
                return Results.BadRequest(new { error = "Email and password are required." });

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var institution = await db.Institutions
                .FirstOrDefaultAsync(i => i.Email.ToLower() == normalizedEmail, ct);

            if (institution is null || !institution.IsActive)
                return Results.Unauthorized();

            if (!BCrypt.Net.BCrypt.Verify(request.Password, institution.PasswordHash))
                return Results.Unauthorized();

            var token = jwt.CreateToken(institution);
            var effectiveStatus = ComputeSubscriptionStatus(institution, DateTimeOffset.UtcNow);

            return Results.Ok(new AuthResponse(
                Token: token,
                Name: institution.Name,
                Slug: institution.Slug,
                MustChangePassword: institution.MustChangePassword,
                SubscriptionStatus: effectiveStatus,
                TrialEndsAt: institution.TrialEndsAt,
                PaidUntil: institution.PaidUntil
            ));
        });

        group.MapPost("/change-password", async (
            ChangePasswordRequest request,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            JwtTokenService jwt,
            CancellationToken ct) =>
        {
            var rawId = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.FindFirstValue("sub");
            if (!Guid.TryParse(rawId, out var institutionId))
                return Results.Unauthorized();

            if (string.IsNullOrWhiteSpace(request.NewPassword) || request.NewPassword.Length < 8)
                return Results.BadRequest(new { error = "New password must be at least 8 characters." });

            var institution = await db.Institutions
                .FirstOrDefaultAsync(i => i.Id == institutionId, ct);

            if (institution is null || !institution.IsActive)
                return Results.Unauthorized();

            if (!BCrypt.Net.BCrypt.Verify(request.CurrentPassword, institution.PasswordHash))
                return Results.BadRequest(new { error = "Current password is incorrect." });

            institution.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
            institution.MustChangePassword = false;
            institution.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            var token = jwt.CreateToken(institution);
            var effectiveStatus = ComputeSubscriptionStatus(institution, DateTimeOffset.UtcNow);

            return Results.Ok(new AuthResponse(
                Token: token,
                Name: institution.Name,
                Slug: institution.Slug,
                MustChangePassword: institution.MustChangePassword,
                SubscriptionStatus: effectiveStatus,
                TrialEndsAt: institution.TrialEndsAt,
                PaidUntil: institution.PaidUntil
            ));
        }).RequireAuthorization();

        return app;
    }

    private static string ComputeSubscriptionStatus(Institution institution, DateTimeOffset now)
    {
        if (string.Equals(institution.SubscriptionStatus, "ACTIVE", StringComparison.OrdinalIgnoreCase))
            return institution.PaidUntil is null || institution.PaidUntil > now ? "ACTIVE" : "EXPIRED";

        if (string.Equals(institution.SubscriptionStatus, "TRIAL", StringComparison.OrdinalIgnoreCase))
            return institution.TrialEndsAt > now ? "TRIAL" : "EXPIRED";

        return institution.SubscriptionStatus;
    }
}