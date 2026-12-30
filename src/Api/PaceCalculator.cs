namespace RacePace;

internal static class PaceCalculator
{
    public static Comparison Compare(
        Race race, DriverData driverA, DriverData driverB, int from, int to, bool filtered)
    {
        var timesA = driverA.Laps.ToDictionary(l => l.Lap, l => l.TimeMs);
        var timesB = driverB.Laps.ToDictionary(l => l.Lap, l => l.TimeMs);
        var pitEntries = driverA.Pits.Concat(driverB.Pits).Select(p => p.Lap).ToHashSet();
        var lapsA = new ComparedLap[to - from + 1];
        var lapsB = new ComparedLap[lapsA.Length];
        var sampleSize = 0;

        for (var lap = from; lap <= to; lap++)
        {
            var a = timesA.GetValueOrDefault(lap);
            var b = timesB.GetValueOrDefault(lap);
            var excluded = filtered && (lap == 1 || pitEntries.Contains(lap) || pitEntries.Contains(lap - 1));
            var included = a > 0 && b > 0 && !excluded;
            lapsA[lap - from] = new(lap, a, included);
            lapsB[lap - from] = new(lap, b, included);
            if (included) sampleSize++;
        }

        var seriesA = BuildSeries(driverA, lapsA);
        var seriesB = BuildSeries(driverB, lapsB);
        return new(race, from, to, filtered, sampleSize,
            seriesA.MedianMs - seriesB.MedianMs, seriesA, seriesB);
    }

    private static Series BuildSeries(DriverData driver, ComparedLap[] laps)
    {
        var times = laps.Where(l => l.Included).Select(l => l.TimeMs!.Value).Order().ToArray();
        double? median = times.Length == 0
            ? null
            : ((double)times[(times.Length - 1) / 2] + times[times.Length / 2]) / 2;

        return new(driver.Number, driver.Code, driver.Name, driver.Team, driver.Color, driver.FinishStatus,
            median, laps, driver.Stints, driver.Pits);
    }
}
