using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using BookMySlot.Api.Models;
using Microsoft.IdentityModel.Tokens;

namespace BookMySlot.Api.Services;

public sealed class JwtTokenService(IConfiguration configuration)
{
    public const string PasswordChangeRequiredClaim = "must_change_password";

    public string CreateToken(Institution institution)
    {
        var keyValue = configuration["Jwt:Key"]
            ?? configuration["Jwt:Secret"]
            ?? throw new InvalidOperationException("JWT signing key is missing from configuration.");

        var issuer = configuration["Jwt:Issuer"] ?? "BookMySlot.Api";
        var audience = configuration["Jwt:Audience"] ?? "BookMySlot.Web";
        var expiryMinutes = int.TryParse(configuration["Jwt:ExpiryMinutes"], out var mins) ? mins : 480;

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, institution.Id.ToString()),
            new(ClaimTypes.NameIdentifier, institution.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, institution.Email),
            new("slug", institution.Slug),
            new("name", institution.Name),
            new(PasswordChangeRequiredClaim, institution.MustChangePassword ? "true" : "false")
        };

        var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(keyValue));
        var credentials = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(expiryMinutes),
            signingCredentials: credentials
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}