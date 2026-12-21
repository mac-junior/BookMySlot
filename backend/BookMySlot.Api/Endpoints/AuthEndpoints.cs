using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using BookMySlot.Api.Contracts;
using BookMySlot.Api.Data;
using BookMySlot.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Endpoints;

// Minimal API endpoints for institution login and forced first-login password changes.
public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/auth").WithTags("Auth");

        // POST /api/auth/login
        group.MapPost("/login", async (
            InstitutionLoginRequest request,
            BookMySlotDbContext db,
            JwtTokenService jwtService,
            CancellationToken ct) =>
        {
            var email = request.Email.Trim().ToLowerInvariant();
            var institution = await db.Institutions
                .FirstOrDefaultAsync(x => x.Email.ToLower() == email && x.IsActive, ct);

            // Verify BCrypt hash; allow temporary seed placeholder only until first reset.
            var passwordValid = institution is not null &&
                (institution.PasswordHash.StartsWith("$2")
                    ? BCrypt.Net.BCrypt.Verify(request.Password, institution.PasswordHash)
                    : institution.PasswordHash == request.Password);

            if (institution is null || !passwordValid)
            {
                return Results.Unauthorized();
            }

            var token = jwtService.GenerateToken(institution);
            return Results.Ok(new AuthResponse(
                token,
                institution.Id,
                institution.Name,
                institution.Slug,
                institution.MustChangePassword));
        });

        // POST /api/auth/change-password (allowed even when pwd_change_required=true)
        group.MapPost("/change-password", async (
            ChangePasswordRequest request,
            ClaimsPrincipal user,
            BookMySlotDbContext db,
            JwtTokenService jwtService,
            CancellationToken ct) =>
        {
            if (request.NewPassword.Length < 8)
            {
                return Results.BadRequest(new { error = "New password must be at least 8 characters." });
            }

            var sub = user.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? user.FindFirstValue(JwtRegisteredClaimNames.Sub);

            if (!Guid.TryParse(sub, out var institutionId))
            {
                return Results.Unauthorized();
            }

            var institution = await db.Institutions.FirstOrDefaultAsync(x => x.Id == institutionId, ct);
            if (institution is null)
            {
                return Results.NotFound();
            }

            var currentValid = institution.PasswordHash.StartsWith("$2")
                ? BCrypt.Net.BCrypt.Verify(request.CurrentPassword, institution.PasswordHash)
                : institution.PasswordHash == request.CurrentPassword;

            if (!currentValid)
            {
                return Results.BadRequest(new { error = "Current password is incorrect." });
            }

            // Hash new password, unlock dashboard access, and reissue a clean JWT.
            institution.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
            institution.MustChangePassword = false;
            institution.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            var freshToken = jwtService.GenerateToken(institution);
            return Results.Ok(new AuthResponse(
                freshToken,
                institution.Id,
                institution.Name,
                institution.Slug,
                institution.MustChangePassword));
        }).RequireAuthorization();
    }
}
