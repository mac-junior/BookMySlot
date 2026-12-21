using BookMySlot.Api.Data;
using BookMySlot.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Services;

// Runs on a timer to auto-revoke bookings past their grace period and reopen slots.
public sealed class SlotExpiryBackgroundService(
    IServiceScopeFactory scopeFactory,
    ILogger<SlotExpiryBackgroundService> logger) : BackgroundService
{
    private static readonly TimeSpan SweepInterval = TimeSpan.FromSeconds(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // PeriodicTimer avoids drift and exits cleanly on app shutdown.
        using var timer = new PeriodicTimer(SweepInterval);

        while (!stoppingToken.IsCancellationRequested && await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await ExpireOverdueBookingsAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                // Log and keep looping so one transient DB hiccup doesn't kill the worker.
                logger.LogError(ex, "Error while sweeping expired BookMySlot bookings.");
            }
        }
    }

    private async Task ExpireOverdueBookingsAsync(CancellationToken ct)
    {
        // BackgroundService is a singleton, so create a scope per tick for scoped DbContext.
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<BookMySlotDbContext>();

        var now = DateTimeOffset.UtcNow;

        // Only sweep un-checked-in bookings whose grace window has passed.
        var overdueBookings = await db.Bookings
            .Include(b => b.Slot)
            .Where(b => b.Status == BookingStatuses.Booked && b.GraceExpiresAt <= now)
            .ToListAsync(ct);

        if (overdueBookings.Count == 0)
        {
            return;
        }

        foreach (var booking in overdueBookings)
        {
            booking.Status = BookingStatuses.Expired;
            // Reopen the slot so another customer can grab it immediately.
            booking.Slot.IsAvailable = true;
        }

        await db.SaveChangesAsync(ct);
        logger.LogInformation("Expired {Count} overdue booking(s) and reopened slots.", overdueBookings.Count);
    }
}