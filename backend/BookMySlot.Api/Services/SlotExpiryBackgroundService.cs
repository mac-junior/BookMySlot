using BookMySlot.Api.Data;
using BookMySlot.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Services;

public sealed class SlotExpiryBackgroundService(
    IServiceScopeFactory scopeFactory,
    ILogger<SlotExpiryBackgroundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));

        while (!stoppingToken.IsCancellationRequested)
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
                logger.LogError(ex, "Failed to expire overdue bookings.");
            }

            await timer.WaitForNextTickAsync(stoppingToken);
        }
    }

    private async Task ExpireOverdueBookingsAsync(CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<BookMySlotDbContext>();

        var now = DateTimeOffset.UtcNow;

        var overdueBookings = await db.Bookings
            .Include(b => b.Slot)
            .Where(b => b.Status == BookingStatuses.Booked && b.GraceExpiresAt <= now)
            .ToListAsync(ct);

        if (overdueBookings.Count == 0)
            return;

        foreach (var booking in overdueBookings)
        {
            booking.Status = BookingStatuses.Expired;
            booking.Slot.IsAvailable = true;
        }

        await db.SaveChangesAsync(ct);
    }
}