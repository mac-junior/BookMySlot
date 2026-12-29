using BookMySlot.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Data;

public sealed class BookMySlotDbContext(DbContextOptions<BookMySlotDbContext> options) : DbContext(options)
{
    public DbSet<Institution> Institutions => Set<Institution>();
    public DbSet<Service> Services => Set<Service>();
    public DbSet<TimeSlot> TimeSlots => Set<TimeSlot>();
    public DbSet<Booking> Bookings => Set<Booking>();
    public DbSet<PlatformReview> PlatformReviews => Set<PlatformReview>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Institution>(entity =>
        {
            entity.ToTable("institutions");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.Slug).HasColumnName("slug");
            entity.Property(e => e.Location).HasColumnName("location");
            entity.Property(e => e.CompanyPhone).HasColumnName("company_phone");
            entity.Property(e => e.LogoUrl).HasColumnName("logo_url");
            entity.Property(e => e.Email).HasColumnName("email");
            entity.Property(e => e.PasswordHash).HasColumnName("password_hash");
            entity.Property(e => e.MustChangePassword).HasColumnName("must_change_password");
            entity.Property(e => e.IsActive).HasColumnName("is_active");

            entity.Property(e => e.FrozenUntil).HasColumnName("frozen_until");
            entity.Property(e => e.FreezeReason).HasColumnName("freeze_reason");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");

            // Payment-ready 30-day free trial columns
            entity.Property(e => e.SubscriptionStatus).HasColumnName("subscription_status").HasMaxLength(20);
            entity.Property(e => e.TrialStartedAt).HasColumnName("trial_started_at");
            entity.Property(e => e.TrialEndsAt).HasColumnName("trial_ends_at");
            entity.Property(e => e.PaidUntil).HasColumnName("paid_until");

            entity.Property(e => e.CreatedAt).HasColumnName("created_at");
            entity.Property(e => e.UpdatedAt).HasColumnName("updated_at");
        });

        modelBuilder.Entity<Service>(entity =>
        {
            entity.ToTable("services");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.InstitutionId).HasColumnName("institution_id");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.SlotDurationMins).HasColumnName("slot_duration_mins");
            entity.Property(e => e.GracePeriodMins).HasColumnName("grace_period_mins");
            entity.Property(e => e.IsActive).HasColumnName("is_active");

            entity.HasOne(e => e.Institution)
                .WithMany(i => i.Services)
                .HasForeignKey(e => e.InstitutionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<TimeSlot>(entity =>
        {
            entity.ToTable("time_slots");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.ServiceId).HasColumnName("service_id");
            entity.Property(e => e.StartTime).HasColumnName("start_time");
            entity.Property(e => e.EndTime).HasColumnName("end_time");
            entity.Property(e => e.IsAvailable).HasColumnName("is_available");

            entity.HasOne(e => e.Service)
                .WithMany(s => s.TimeSlots)
                .HasForeignKey(e => e.ServiceId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Booking>(entity =>
        {
            entity.ToTable("bookings");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.BookingCode).HasColumnName("booking_code");
            entity.Property(e => e.InstitutionId).HasColumnName("institution_id");
            entity.Property(e => e.SlotId).HasColumnName("slot_id");
            entity.Property(e => e.CustomerName).HasColumnName("customer_name");
            entity.Property(e => e.CustomerPhone).HasColumnName("customer_phone");
            entity.Property(e => e.Status).HasColumnName("status");
            entity.Property(e => e.GraceExpiresAt).HasColumnName("grace_expires_at");
            entity.Property(e => e.CreatedAt).HasColumnName("created_at");
            entity.Property(e => e.CheckedInAt).HasColumnName("checked_in_at");
            entity.Property(e => e.CompletedAt).HasColumnName("completed_at");

            entity.HasOne(e => e.Institution)
                .WithMany(i => i.Bookings)
                .HasForeignKey(e => e.InstitutionId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(e => e.Slot)
                .WithMany(ts => ts.Bookings)
                .HasForeignKey(e => e.SlotId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PlatformReview>(entity =>
        {
            entity.ToTable("reviews");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.InstitutionId).HasColumnName("institution_id");
            entity.Property(e => e.AuthorName).HasColumnName("author_name");
            entity.Property(e => e.Rating).HasColumnName("rating");
            entity.Property(e => e.Message).HasColumnName("message");
            entity.Property(e => e.CreatedAt).HasColumnName("created_at");

            entity.HasOne(e => e.Institution)
                .WithMany()
                .HasForeignKey(e => e.InstitutionId)
                .OnDelete(DeleteBehavior.SetNull);
        });
    }
}