using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using RacePace;

namespace Api.Tests;

public sealed class TestServer : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Production");
        builder.UseSetting("Cors:AllowedOrigins:0", "https://example.org");
        builder.ConfigureServices(services => services.AddSingleton(Fixture.Load()));
    }
}

public class ApiTests(TestServer server) : IClassFixture<TestServer>
{
    private const string RACE = "/api/races/italy-2024";
    private const string COMPARE = RACE + "/compare?driverA=16&driverB=81";

    [Fact]
    public async Task DefaultExampleMatchesAllThreeEndpoints()
    {
        using var client = server.CreateClient();
        var example = JsonSerializer.SerializeToNode(RaceEndpoints.CreateExample(Fixture.Load()), JsonSerializerOptions.Web)!;
        var races = JsonNode.Parse(await client.GetStringAsync("/api/races"))!;
        var drivers = JsonNode.Parse(await client.GetStringAsync(RACE + "/drivers"))!;
        var comparison = JsonNode.Parse(await client.GetStringAsync(COMPARE))!;
        Assert.True(JsonNode.DeepEquals(example["races"], races));
        Assert.True(JsonNode.DeepEquals(example["drivers"], drivers));
        Assert.True(JsonNode.DeepEquals(example["comparison"], comparison));
        Assert.Equal(["id", "name", "source", "totalLaps", "year"], races[0]!.AsObject().Select(p => p.Key).Order());
        Assert.Equal(["code", "color", "finishStatus", "name", "number", "team"], drivers[0]!.AsObject().Select(p => p.Key).Order());
        Assert.Equal("finished", drivers[0]!["finishStatus"]!.GetValue<string>());
        Assert.Equal("dnf", comparison["driverB"]!["finishStatus"]!.GetValue<string>());
        Assert.True(comparison["filtered"]!.GetValue<bool>());
        Assert.Equal(3, comparison["sampleSize"]!.GetValue<int>());
        Assert.Equal(-2000, comparison["deltaMs"]!.GetValue<double>());
        Assert.Equal("vsc", comparison["driverA"]!["laps"]![7]!["neutralized"]!.GetValue<string>());
        Assert.Null(comparison["driverA"]!["laps"]![1]!["neutralized"]);
    }

    [Fact]
    public async Task RangeClipsOnlyLapsAndPreservesNullableMeasurements()
    {
        using var client = server.CreateClient();
        using var json = JsonDocument.Parse(await client.GetStringAsync(COMPARE + "&from=5&to=5&filtered=false"));
        var root = json.RootElement;
        Assert.Equal(4000, root.GetProperty("deltaMs").GetInt32());
        var a = root.GetProperty("driverA");
        var lap = Assert.Single(a.GetProperty("laps").EnumerateArray());
        Assert.Equal(5, lap.GetProperty("lap").GetInt32());
        Assert.True(lap.GetProperty("included").GetBoolean());
        Assert.Equal(JsonValueKind.Null, lap.GetProperty("neutralized").ValueKind);
        Assert.Equal(2, a.GetProperty("stints").GetArrayLength());
        var pit = a.GetProperty("pits")[0];
        Assert.Equal(23000, pit.GetProperty("laneMs").GetInt32());
        Assert.Equal(JsonValueKind.Null, pit.GetProperty("stopMs").ValueKind);
        Assert.Equal(JsonValueKind.Null, root.GetProperty("driverB").GetProperty("stints")[0].GetProperty("compound").ValueKind);
    }

    [Fact]
    public async Task ClassificationRanksLongerRunsAheadOfACompleteShorterRun()
    {
        using var client = server.CreateClient();
        using var json = JsonDocument.Parse(await client.GetStringAsync(RACE + "/classification"));
        var order = json.RootElement.GetProperty("order");
        Assert.Equal(2, order.GetArrayLength());
        var first = order[0];
        Assert.Equal(1, first.GetProperty("position").GetInt32());
        Assert.Equal(16, first.GetProperty("number").GetInt32());
        Assert.Equal(12, first.GetProperty("laps").GetInt32());
        Assert.Equal(JsonValueKind.Null, first.GetProperty("timeMs").ValueKind);
        Assert.Equal(JsonValueKind.Null, first.GetProperty("gapMs").ValueKind);
        var second = order[1];
        Assert.Equal(81, second.GetProperty("number").GetInt32());
        Assert.Equal("finished", first.GetProperty("finishStatus").GetString());
        Assert.Equal("dnf", second.GetProperty("finishStatus").GetString());
        Assert.Equal(10, second.GetProperty("laps").GetInt32());
        Assert.Equal(935000, second.GetProperty("timeMs").GetInt32());
        Assert.Equal(JsonValueKind.Null, second.GetProperty("gapMs").ValueKind);
    }

    [Theory]
    [InlineData("/api/races/missing/drivers", 404)]
    [InlineData("/api/races/missing/classification", 404)]
    [InlineData("/api/races/missing/compare?driverA=16&driverB=81", 404)]
    [InlineData(RACE + "/compare?driverA=16", 400)]
    [InlineData(RACE + "/compare?driverA=16&driverB=16", 400)]
    [InlineData(RACE + "/compare?driverA=16&driverB=99", 400)]
    [InlineData(COMPARE + "&from=0", 400)]
    [InlineData(COMPARE + "&from=5&to=4", 400)]
    [InlineData(COMPARE + "&to=13", 400)]
    [InlineData(COMPARE + "&to=not-a-number", 400)]
    [InlineData(COMPARE + "&filtered=no", 400)]
    public async Task InvalidRequestsReturnProblemDetails(string path, int status)
    {
        using var client = server.CreateClient();
        using var response = await client.GetAsync(path);
        Assert.Equal((HttpStatusCode)status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task ReportsReadinessAndDocumentsComparison()
    {
        using var client = server.CreateClient();
        Assert.Equal("Healthy", await client.GetStringAsync("/health"));
        var schema = JsonNode.Parse(await client.GetStringAsync("/openapi/v1.json"))!;
        var compare = schema["paths"]!["/api/races/{id}/compare"]!["get"]!;
        Assert.NotNull(compare);
        Assert.Contains("safety-car", compare["description"]!.GetValue<string>(), StringComparison.OrdinalIgnoreCase);
        Assert.Contains("virtual-safety-car", compare["description"]!.GetValue<string>(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ItalyExampleKeepsTheControlSampleAndDelta()
    {
        var root = new DirectoryInfo(AppContext.BaseDirectory);
        while (root is not null && !File.Exists(Path.Combine(root.FullName, "RacePace.slnx")))
            root = root.Parent;
        Assert.NotNull(root);
        using var stream = File.OpenRead(Path.Combine(root.FullName, "data", "races.json"));
        var example = RaceEndpoints.CreateExample(new RaceCatalog(stream));
        Assert.Equal(46, example.Comparison.SampleSize);
        Assert.Equal(-2.5, example.Comparison.DeltaMs);
        Assert.All(example.Comparison.DriverA.Laps, lap => Assert.Null(lap.Neutralized));
    }

    [Theory]
    [InlineData("https://example.org", true)]
    [InlineData("https://elsewhere.example", false)]
    public async Task CorsHonorsConfiguredOrigins(string origin, bool allowed)
    {
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("Origin", origin);
        using var response = await client.GetAsync("/api/races");
        Assert.Equal(allowed, response.Headers.Contains("Access-Control-Allow-Origin"));
    }
}
