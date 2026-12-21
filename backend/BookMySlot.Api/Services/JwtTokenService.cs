using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using BookMySlot.Api.Models;
using Microsoft.IdentityModel.Tokens;

namespace BookMySlot.Api.Services;

// Issues signed JWTs for institutions and marks forced first-login password resets.
public sealed class JwtTokenService(IConfiguration configuration)
{
    public const string PasswordChangeRequiredClaim = "pwd_change_required";

    public string GenerateToken(Institution institution)
    {
        var key = configuration["Jwt:Key"]
            ?? throw new InvalidOperationException("Jwt:Key is missing from configuration.");
        var issuer = configuration["Jwt:Issuer"] ?? "BookMySlot.Api";
        var audience = configuration["Jwt:Audience"] ?? "BookMySlot.Web";

        // Claims carry identity plus the gate flag checked by auth policies/middleware.
        List<Claim> claims =
        [
            new(JwtRegisteredClaimNames.Sub, institution.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, institution.Email),
            new("institution_name", institution.Name),
            new(PasswordChangeRequiredClaim, institution.MustChangePassword ? "true" : "false")
        ];

        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),
            SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: DateTime.UtcNow.AddHours(12),
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}