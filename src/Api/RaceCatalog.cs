using System.Text.Json;
using System.Text.RegularExpressions;

namespace RacePace;

internal sealed class RaceCatalog
{
    private readonly Dictionary<string, RaceData> races = [];

    public Race[] Summaries { get; }

    public RaceCatalog(Stream stream)
    {
        var file = JsonSerializer.Deserialize<RaceFile>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web)
        {
            RespectNullableAnnotations = true,
            RespectRequiredConstructorParameters = true
        });

        if (file is not { Version: 2, Races.Length: > 0 })
            throw new InvalidDataException("Expected a non-empty version 2 race dataset.");

        foreach (var race in file.Races)
        {
            if (race is null || string.IsNullOrWhiteSpace(race.Id) || string.IsNullOrWhiteSpace(race.Name)
                || race.Year < 1950 || race.TotalLaps is < 1 or > 1000
                || race.Source is not ("openf1" or "synthetic") || !races.TryAdd(race.Id, race))
                throw new InvalidDataException($"Invalid or duplicate race: {race?.Id}.");

            var numbers = new HashSet<int>();
            foreach (var driver in race.Drivers)
            {
                if (driver is null || driver.Number <= 0 || !numbers.Add(driver.Number)
                    || string.IsNullOrWhiteSpace(driver.Code) || string.IsNullOrWhiteSpace(driver.Name)
                    || string.IsNullOrWhiteSpace(driver.Team)
                    || driver.FinishStatus is not ("finished" or "dnf" or "dns" or "dsq")
                    || !Regex.IsMatch(driver.Color, @"\A#[0-9a-fA-F]{6}\z"))
                    throw new InvalidDataException($"Invalid or duplicate driver in {race.Id}.");

                ValidateTiming(race, driver);
            }
        }

        Summaries = file.Races.Select(race => race.Summary).ToArray();
    }

    public RaceData? Find(string id) => races.GetValueOrDefault(id);

    private static void ValidateTiming(RaceData race, DriverData driver)
    {
        var laps = new HashSet<int>();
        if (driver.Laps.Any(l => l is null || l.Lap < 1 || l.Lap > race.TotalLaps
                                || !laps.Add(l.Lap) || l.TimeMs <= 0)
            || driver.Pits.Any(p => p is null || p.Lap < 1 || p.Lap > race.TotalLaps
                                    || p.LaneMs < 0 || p.StopMs < 0)
            || driver.Stints.Any(s => s is null || s.From < 1 || s.From > s.To || s.To > race.TotalLaps))
            throw new InvalidDataException($"Invalid timing in {race.Id} for driver {driver.Number}.");
    }
}
