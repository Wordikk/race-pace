namespace RacePace;

internal static class RaceEndpoints
{
    public static void MapRaces(this RouteGroupBuilder group)
    {
        group.MapGet("/", (RaceCatalog catalog) => catalog.Summaries);
        group.MapGet("/{id}/drivers", (string id, RaceCatalog catalog) =>
                catalog.Find(id) is { } race
                    ? Results.Ok(Drivers(race))
                    : UnknownRace())
            .Produces<Driver[]>()
            .ProducesProblem(404);
        group.MapGet("/{id}/classification", (string id, RaceCatalog catalog) =>
                catalog.Find(id) is { } race
                    ? Results.Ok(RaceOrder.Build(race))
                    : UnknownRace())
            .WithSummary("Order the field by laps completed, then total time.")
            .WithDescription("A missing lap time leaves the total unset. Drivers with fewer laps rank lower. Each driver carries finishStatus finished, dnf, dns or dsq. Finish status does not change the order. This is not an official result.")
            .Produces<Classification>()
            .ProducesProblem(404);
        group.MapGet("/{id}/compare", Compare)
            .WithSummary("Compare medians on common timed laps (filtered by default).")
            .WithDescription("Filtering excludes lap 1, both drivers' pit entry and exit laps, and safety-car and virtual-safety-car laps. Each lap is marked sc, vsc, or neither. Delta is A minus B in milliseconds.")
            .Produces<Comparison>()
            .ProducesProblem(400)
            .ProducesProblem(404);
    }

    public static Example CreateExample(RaceCatalog catalog)
    {
        var race = catalog.Find("italy-2024") ?? throw new InvalidDataException("Missing italy-2024.");
        var a = race.Drivers.Single(d => d.Number == 16);
        var b = race.Drivers.Single(d => d.Number == 81);
        return new(catalog.Summaries, Drivers(race),
            PaceCalculator.Compare(race, a, b, 1, race.TotalLaps, true),
            RaceOrder.Build(race));
    }

    private static Driver[] Drivers(RaceData race) => race.Drivers.Select(d => d.Summary).ToArray();

    private static IResult UnknownRace() => Results.Problem(statusCode: 404, detail: "Race not found.");

    private static IResult Compare(
        string id, RaceCatalog catalog, int driverA, int driverB,
        int from = 1, int? to = null, bool filtered = true)
    {
        if (catalog.Find(id) is not { } race) return UnknownRace();
        var end = to ?? race.TotalLaps;
        if (from < 1 || end > race.TotalLaps || from > end)
            return Results.Problem(statusCode: 400, detail: $"Expected 1 ≤ from ≤ to ≤ {race.TotalLaps}.");

        if (driverA == driverB)
            return Results.Problem(statusCode: 400, detail: "Choose two different drivers.");

        var a = race.Drivers.SingleOrDefault(d => d.Number == driverA);
        var b = race.Drivers.SingleOrDefault(d => d.Number == driverB);
        if (a is null || b is null)
            return Results.Problem(statusCode: 400, detail: "Both drivers must belong to this race.");

        return Results.Ok(PaceCalculator.Compare(race, a, b, from, end, filtered));
    }
}
