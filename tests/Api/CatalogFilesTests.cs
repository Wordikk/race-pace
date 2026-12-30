using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using RacePace;

namespace Api.Tests;

public class CatalogFilesTests : IDisposable
{
    private readonly string directory = Directory.CreateTempSubdirectory("race-pace-").FullName;

    [Fact]
    public void DevelopmentCanReadHistoricalDataThatProductionRefuses()
    {
        var historical = Path.Combine(directory, "historical.json");
        File.WriteAllText(historical, Fixture.Data.Replace("synthetic", "openf1"));
        var local = CatalogFiles.Open("Development", historical);
        Assert.Equal("openf1", Assert.Single(local.Summaries).Source);
        Assert.Throws<InvalidOperationException>(() => CatalogFiles.EnsureSynthetic(local));
        Assert.Equal(historical, CatalogFiles.Resolve("Development", historical));
        Assert.Equal(CatalogFiles.BundledPath, CatalogFiles.Resolve("Production", historical));
        Assert.Equal(CatalogFiles.BundledPath, CatalogFiles.Resolve("Development", " "));
    }

    [Fact]
    public void CheckedInPreviewMatchesTheSyntheticCatalog()
    {
        var root = new DirectoryInfo(AppContext.BaseDirectory);
        while (root is not null && !File.Exists(Path.Combine(root.FullName, "RacePace.slnx")))
            root = root.Parent;
        Assert.NotNull(root);
        using var stream = File.OpenRead(Path.Combine(root.FullName, "data", "races.json"));
        var catalog = new RaceCatalog(stream);
        CatalogFiles.EnsureSynthetic(catalog);
        var example = JsonSerializer.SerializeToNode(RaceEndpoints.CreateExample(catalog), JsonSerializerOptions.Web);
        var preview = JsonNode.Parse(File.ReadAllText(Path.Combine(root.FullName, "src", "Web", "public", "demo.json")));
        Assert.True(JsonNode.DeepEquals(example, preview));
        Assert.Equal(46, preview!["comparison"]!["sampleSize"]!.GetValue<int>());
        Assert.Equal(-2.5, preview["comparison"]!["deltaMs"]!.GetValue<double>());
        Assert.Equal("finished", preview["comparison"]!["driverA"]!["finishStatus"]!.GetValue<string>());
        Assert.Equal("finished", preview["comparison"]!["driverB"]!["finishStatus"]!.GetValue<string>());
    }

    public void Dispose() => Directory.Delete(directory, true);
}

public sealed class HistoricalDevelopmentServer : WebApplicationFactory<Program>
{
    private readonly string path = Path.Combine(Path.GetTempPath(), $"race-pace-{Guid.NewGuid():N}.json");

    public HistoricalDevelopmentServer() =>
        File.WriteAllText(path, Fixture.Data.Replace("synthetic", "openf1"));

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting(CatalogFiles.RequestKey, path);
    }

    protected override void Dispose(bool disposing)
    {
        File.Delete(path);
        base.Dispose(disposing);
    }
}

public sealed class ProductionIgnoresLocalFile : WebApplicationFactory<Program>
{
    private readonly string path = Path.Combine(Path.GetTempPath(), $"race-pace-{Guid.NewGuid():N}.json");

    public ProductionIgnoresLocalFile() =>
        File.WriteAllText(path, Fixture.Data.Replace("synthetic", "openf1"));

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Production");
        builder.UseSetting(CatalogFiles.RequestKey, path);
    }

    protected override void Dispose(bool disposing)
    {
        File.Delete(path);
        base.Dispose(disposing);
    }
}

public class CatalogHostTests(HistoricalDevelopmentServer development, ProductionIgnoresLocalFile production)
    : IClassFixture<HistoricalDevelopmentServer>, IClassFixture<ProductionIgnoresLocalFile>
{
    [Fact]
    public async Task SameRequestReturnsHistoricalDataOnlyInDevelopment()
    {
        using var local = development.CreateClient();
        using var live = production.CreateClient();
        using var localJson = JsonDocument.Parse(await local.GetStringAsync("/api/races"));
        using var liveJson = JsonDocument.Parse(await live.GetStringAsync("/api/races"));
        Assert.Equal("openf1", localJson.RootElement[0].GetProperty("source").GetString());
        Assert.All(liveJson.RootElement.EnumerateArray(), race =>
            Assert.Equal("synthetic", race.GetProperty("source").GetString()));
    }
}
