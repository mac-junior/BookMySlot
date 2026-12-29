using System.Text;
using System.Threading.RateLimiting;
using BookMySlot.Api.Data;
using BookMySlot.Api.Endpoints;
using BookMySlot.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

// 1. Database (local pgAdmin 4 now; swap ConnectionStrings__DefaultConnection for Supabase later).
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("ConnectionStrings:DefaultConnection is missing.");

builder.Services.AddDbContext<BookMySlotDbContext>(options =>
    options.UseNpgsql(connectionString));

// 2. App services, storage & background expiry worker.
builder.Services.AddSingleton<JwtTokenService>();
builder.Services.AddSingleton<IFileStorageService, LocalFileStorageService>();
builder.Services.AddHostedService<SlotExpiryBackgroundService>();

// 3. JWT authentication + forced first-login password-change gate.
var jwtKey = builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException("Jwt:Key is missing.");
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "BookMySlot.Api";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "BookMySlot.Web";

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };
    });

builder.Services.AddAuthorization(options =>
{
    // Blocks institution endpoints until pwd_change_required is "false".
    options.AddPolicy("PasswordResetDone", policy =>
        policy.RequireAuthenticatedUser()
              .RequireClaim(JwtTokenService.PasswordChangeRequiredClaim, "false"));
});

// 4. Rate limiting to curb spam on unauthenticated booking & feedback routes.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("public-write", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));
});

// 5. CORS for local Vite frontend.
builder.Services.AddCors(options =>
{
    options.AddPolicy("vite-dev", policy =>
        policy.WithOrigins("http://localhost:5173", "http://127.0.0.1:5173")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

builder.Services.AddOpenApi();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseStaticFiles();
app.UseCors("vite-dev");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

// Health check for quick smoke tests.
app.MapGet("/health", () => Results.Ok(new { status = "ok", utc = DateTimeOffset.UtcNow }));

// Map feature endpoint groups.
app.MapAuthEndpoints();
app.MapPublicEndpoints();
app.MapInstitutionEndpoints();

app.Run();