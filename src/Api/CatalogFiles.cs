using Microsoft.Extensions.Hosting;

namespace RacePace;

internal static class CatalogFiles
{
    public const string RequestKey = "RACEPACE_DATA";

    public static string BundledPath => Path.Combine(AppContext.BaseDirectory, "data", "races.json");

    public static bool IsDevelopment(string? environment) =>
        string.Equals(environment, Environments.Development, StringComparison.OrdinalIgnoreCase);

    public static string Resolve(string? environment, string? requested) =>
        IsDevelopment(environment) && !string.IsNullOrWhiteSpace(requested) ? requested : BundledPath;

    public static RaceCatalog Open(string? environment, string? requested)
    {
        using var stream = File.OpenRead(Resolve(environment, requested));
        var catalog = new RaceCatalog(stream);
        if (!IsDevelopment(environment))
            EnsureSynthetic(catalog);
        return catalog;
    }

    public static void EnsureSynthetic(RaceCatalog catalog)
    {
        var historical = catalog.Summaries
            .Where(race => race.Source != "synthetic")
            .Select(race => race.Id)
            .ToArray();
        if (historical.Length > 0)
            throw new InvalidOperationException(
                $"Only synthetic races can be published: {string.Join(", ", historical)}");
    }
}
