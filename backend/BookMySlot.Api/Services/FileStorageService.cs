namespace BookMySlot.Api.Services;

public interface IFileStorageService
{
    Task<string> SaveInstitutionLogoAsync(Guid institutionId, IFormFile file, CancellationToken ct);
    Task DeleteByRelativeUrlAsync(string? relativeUrl, CancellationToken ct);
}

public sealed class LocalFileStorageService(IWebHostEnvironment env) : IFileStorageService
{
    private const long MaxBytes = 2 * 1024 * 1024; // 2 MB

    private static readonly Dictionary<string, string> AllowedMimeToExt = new(StringComparer.OrdinalIgnoreCase)
    {
        ["image/png"] = ".png",
        ["image/jpeg"] = ".jpg",
        ["image/webp"] = ".webp"
    };

    public async Task<string> SaveInstitutionLogoAsync(Guid institutionId, IFormFile file, CancellationToken ct)
    {
        if (file.Length <= 0 || file.Length > MaxBytes)
            throw new InvalidOperationException("Logo image must be between 1 byte and 2 MB.");

        if (!AllowedMimeToExt.TryGetValue(file.ContentType, out var ext))
            throw new InvalidOperationException("Unsupported image type. Use PNG, JPG, or WEBP.");

        await using var stream = file.OpenReadStream();
        if (!await HasValidImageSignatureAsync(stream, ext, ct))
            throw new InvalidOperationException("Uploaded file content does not match a valid PNG, JPG, or WEBP image.");

        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        var logosDir = Path.GetFullPath(Path.Combine(webRoot, "uploads", "logos"));
        Directory.CreateDirectory(logosDir);

        // Remove any previous logo with a different extension for this institution
        foreach (var existing in Directory.EnumerateFiles(logosDir, $"{institutionId}.*"))
        {
            File.Delete(existing);
        }

        var fileName = $"{institutionId}{ext}";
        var fullPath = Path.GetFullPath(Path.Combine(logosDir, fileName));
        if (!fullPath.StartsWith(logosDir + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Invalid target path.");

        stream.Position = 0;
        await using var output = new FileStream(fullPath, FileMode.Create, FileAccess.Write, FileShare.None);
        await stream.CopyToAsync(output, ct);

        var version = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        return $"/uploads/logos/{fileName}?v={version}";
    }

    public Task DeleteByRelativeUrlAsync(string? relativeUrl, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(relativeUrl))
            return Task.CompletedTask;

        var cleanPath = relativeUrl.Split('?', 2)[0].TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        var logosRoot = Path.GetFullPath(Path.Combine(webRoot, "uploads", "logos"));
        var target = Path.GetFullPath(Path.Combine(webRoot, cleanPath));

        if (target.StartsWith(logosRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) && File.Exists(target))
        {
            File.Delete(target);
        }

        return Task.CompletedTask;
    }

    private static async Task<bool> HasValidImageSignatureAsync(Stream stream, string ext, CancellationToken ct)
    {
        var header = new byte[12];
        var read = await stream.ReadAsync(header.AsMemory(0, header.Length), ct);

        return ext switch
        {
            ".png" => read >= 8 && header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47,
            ".jpg" => read >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
            ".webp" => read >= 12
                && header[0] == 'R' && header[1] == 'I' && header[2] == 'F' && header[3] == 'F'
                && header[8] == 'W' && header[9] == 'E' && header[10] == 'B' && header[11] == 'P',
            _ => false
        };
    }
}