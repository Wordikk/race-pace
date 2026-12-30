namespace RacePace;

internal static class RaceOrder
{
    public static Classification Build(RaceData race)
    {
        var rows = race.Drivers
            .Select(driver =>
            {
                var complete = driver.Laps.Length > 0 && driver.Laps.All(lap => lap.TimeMs is > 0);
                int? total = complete ? driver.Laps.Sum(lap => lap.TimeMs!.Value) : null;
                return (driver, laps: driver.Laps.Length, total);
            })
            .OrderByDescending(row => row.laps)
            .ThenBy(row => row.total ?? int.MaxValue)
            .ThenBy(row => row.driver.Number)
            .ToArray();

        var leaderLaps = rows.Length == 0 ? 0 : rows[0].laps;
        var leaderTime = rows.Length == 0 ? null : rows[0].total;
        var order = rows.Select((row, index) =>
        {
            int? gap = row.laps == leaderLaps && row.total is int time && leaderTime is int lead
                ? time - lead
                : null;
            return new ClassifiedDriver(
                index + 1, row.driver.Number, row.driver.Code, row.driver.Name,
                row.driver.Team, row.driver.Color, row.driver.FinishStatus, row.laps, row.total, gap);
        }).ToArray();

        return new Classification(race.Summary, order);
    }
}
