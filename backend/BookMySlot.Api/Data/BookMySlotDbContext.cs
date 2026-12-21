using BookMySlot.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace BookMySlot.Api.Data;

// EF Core database context bridging C# entities to PostgreSQL tables.
public sealed class BookMySlotDbContext(DbContextOptions<BookMySlotDbContext> options) : DbContext(options)
{
    public DbSet<Institution> Institutions => Set<Institution>();
    public DbSet<Service> Services => Set<Service>();
    public DbSet<TimeSlot> TimeSlots => Set<TimeSlot>();
    public DbSet<Booking> Bookings => Set<Booking>();
    public DbSet<PlatformReview> PlatformReviews => Set<PlatformReview>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // 1. INSTITUTIONS
        modelBuilder.Entity<Institution>(e =>
        {
            e.ToTable("institutions");
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.Name).HasColumnName("name");
            e.Property(x => x.Slug).HasColumnName("slug");
            e.Property(x => x.Location).HasColumnName("location");
            e.Property(x => x.CompanyPhone).HasColumnName("company_phone");
            e.Property(x => x.Email).HasColumnName("email");
            e.Property(x => x.PasswordHash).HasColumnName("password_hash");
            e.Property(x => x.MustChangePassword).HasColumnName("must_change_password");
            e.Property(x => x.IsActive).HasColumnName("is_active");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at");

            e.HasIndex(x => x.Slug).IsUnique();
            e.HasIndex(x => x.Email).IsUnique();
        });

        // 2. SERVICES
        modelBuilder.Entity<Service>(e =>
        {
            e.ToTable("services");
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.InstitutionId).HasColumnName("institution_id");
            e.Property(x => x.Name).HasColumnName("name");
            e.Property(x => x.Description).HasColumnName("description");
            e.Property(x => x.SlotDurationMins).HasColumnName("slot_duration_mins");
            e.Property(x => x.GracePeriodMins).HasColumnName("grace_period_mins");
            e.Property(x => x.IsActive).HasColumnName("is_active");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");

            // Cascade delete clears a bank's services if the institution is removed.
            e.HasOne(x => x.Institution)
                .WithMany(x => x.Services)
                .HasForeignKey(x => x.InstitutionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // 3. TIME SLOTS
        modelBuilder.Entity<TimeSlot>(e =>
        {
            e.ToTable("time_slots");
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.ServiceId).HasColumnName("service_id");
            e.Property(x => x.StartTime).HasColumnName("start_time");
            e.Property(x => x.EndTime).HasColumnName("end_time");
            e.Property(x => x.IsAvailable).HasColumnName("is_available");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");

            e.HasOne(x => x.Service)
                .WithMany(x => x.TimeSlots)
                .HasForeignKey(x => x.ServiceId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // 4. BOOKINGS
        modelBuilder.Entity<Booking>(e =>
        {
            e.ToTable("bookings");
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.SlotId).HasColumnName("slot_id");
            e.Property(x => x.InstitutionId).HasColumnName("institution_id");
            e.Property(x => x.BookingCode).HasColumnName("booking_code");
            e.Property(x => x.CustomerName).HasColumnName("customer_name");
            e.Property(x => x.CustomerPhone).HasColumnName("customer_phone");
            e.Property(x => x.Status).HasColumnName("status");
            e.Property(x => x.GraceExpiresAt).HasColumnName("grace_expires_at");
            e.Property(x => x.CheckedInAt).HasColumnName("checked_in_at");
            e.Property(x => x.CompletedAt).HasColumnName("completed_at");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");

            e.HasIndex(x => x.BookingCode).IsUnique();

            // Mirrors uq_active_booking_per_slot so expired/cancelled slots can rebook.
            e.HasIndex(x => x.SlotId)
                .IsUnique()
                .HasFilter("status IN ('BOOKED', 'CHECKED_IN')");

            // Restrict blocks deleting a slot that still has historical bookings.
            e.HasOne(x => x.Slot)
                .WithMany(x => x.Bookings)
                .HasForeignKey(x => x.SlotId)
                .OnDelete(DeleteBehavior.Restrict);

            e.HasOne(x => x.Institution)
                .WithMany(x => x.Bookings)
                .HasForeignKey(x => x.InstitutionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // 5. PLATFORM REVIEWS
        modelBuilder.Entity<PlatformReview>(e =>
        {
            e.ToTable("platform_reviews");
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.Rating).HasColumnName("rating");
            e.Property(x => x.Message).HasColumnName("message");
            e.Property(x => x.AuthorName).HasColumnName("author_name");
            e.Property(x => x.CreatedAt).HasColumnName("created_at");
        });
    }
}