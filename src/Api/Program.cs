using System.Text.Json;
using RacePace;

if (args.Contains("--export"))
{
    if (args is not ["--export", var destination] || string.IsNullOrWhiteSpace(destination))
        throw new ArgumentException("Usage: --export <output path>");

    var catalog = CatalogFiles.Open(
        Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT"),
        Environment.GetEnvironmentVariable(CatalogFiles.RequestKey));
    CatalogFiles.EnsureSynthetic(catalog);
    var example = RaceEndpoints.CreateExample(catalog);
    var path = Path.GetFullPath(destination);
    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
    await File.WriteAllBytesAsync(path, JsonSerializer.SerializeToUtf8Bytes(example, JsonSerializerOptions.Web));
    Console.WriteLine($"Wrote {path}");
    return;
}

var builder = WebApplication.CreateBuilder(args);
if (builder.Configuration["PORT"] is { } port)
{
    if (!int.TryParse(port, out var number) || number is < 1 or > 65535)
        throw new InvalidOperationException("PORT must be between 1 and 65535.");
    builder.WebHost.UseUrls($"http://0.0.0.0:{number}");
}
else if (builder.Configuration["urls"] is null)
{
    builder.WebHost.UseUrls("http://localhost:5050");
}

var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:5173", "http://127.0.0.1:5173", "https://race.mateuszkropidlowski.dev"];
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(origins).WithMethods("GET").AllowAnyHeader()));
builder.Services.AddSingleton(_ => CatalogFiles.Open(
    builder.Environment.EnvironmentName,
    builder.Configuration[CatalogFiles.RequestKey]));
builder.Services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = false);
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();

var app = builder.Build();
// Validate the complete snapshot before reporting readiness.
_ = app.Services.GetRequiredService<RaceCatalog>();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseCors();
app.MapHealthChecks("/health");
app.MapOpenApi();
app.MapGroup("/api/races").MapRaces();
app.Run();

public partial class Program;
