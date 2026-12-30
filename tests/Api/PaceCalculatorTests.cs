using RacePace;

namespace Api.Tests;

public class PaceCalculatorTests
{
    private static Comparison Compare(int from = 1, int to = 12, bool filtered = true, string data = Fixture.Data)
    {
        var race = Fixture.Load(data).Find("italy-2024")!;
        return PaceCalculator.Compare(race, race.Drivers[0], race.Drivers[1], from, to, filtered);
    }

    [Fact]
    public void FilteredMediansUseTheSameLapNumbersDespiteMissingTimesAndRetirement()
    {
        var result = Compare();
        Assert.Equal(3, result.SampleSize);
        // A: 80000, 81000, 90000; B: 82000, 83000, 84000
        Assert.Equal(81000, result.DriverA.MedianMs);
        Assert.Equal(83000, result.DriverB.MedianMs);
        Assert.Equal(-2000, result.DeltaMs);
        foreach (var driver in new[] { result.DriverA, result.DriverB })
        {
            Assert.Equal(Enumerable.Range(1, 12), driver.Laps.Select(l => l.Lap));
            Assert.Equal([2, 3, 9], driver.Laps.Where(l => l.Included).Select(l => l.Lap));
            Assert.Equal("vsc", driver.Laps[7].Neutralized);
            Assert.False(driver.Laps[7].Included);
        }
        Assert.Null(result.DriverB.Laps[9].TimeMs);
        Assert.Null(result.DriverA.Laps[10].TimeMs);
        Assert.Null(result.DriverB.Laps[11].TimeMs);
        Assert.Equal(90000, result.DriverA.Laps[11].TimeMs);
        Assert.Equal("finished", result.DriverA.FinishStatus);
        Assert.Equal("dnf", result.DriverB.FinishStatus);
    }

    [Fact]
    public void UnfilteredKeepsOpeningPitAndNeutralizedLapsButStillRequiresBothTimes()
    {
        var result = Compare(filtered: false);
        Assert.Equal(9, result.SampleSize);
        Assert.Equal(91000, result.DriverA.MedianMs);
        Assert.Equal(92000, result.DriverB.MedianMs);
        Assert.Equal(-1000, result.DeltaMs);
        Assert.True(result.DriverA.Laps[7].Included);
        Assert.Equal("vsc", result.DriverA.Laps[7].Neutralized);
        Assert.Equal("vsc", result.DriverB.Laps[7].Neutralized);
    }

    [Fact]
    public void SafetyCarWinsWhenNeutralizationsShareABoundaryLap()
    {
        var data = Fixture.Data.Replace(
            """{"kind":"vsc","from":8,"to":8}""",
            """{"kind":"vsc","from":8,"to":8},{"kind":"sc","from":8,"to":9}""");
        var result = Compare(data: data);
        Assert.Equal("sc", result.DriverA.Laps[7].Neutralized);
        Assert.Equal("sc", result.DriverA.Laps[8].Neutralized);
        Assert.Equal([2, 3], result.DriverA.Laps.Where(l => l.Included).Select(l => l.Lap));
    }

    [Fact]
    public void NeutralizedOnlyRangeHasNoSample()
    {
        var result = Compare(8, 8);
        Assert.Equal(0, result.SampleSize);
        Assert.Null(result.DriverA.MedianMs);
        Assert.Null(result.DriverB.MedianMs);
        Assert.Null(result.DeltaMs);
        Assert.Equal("vsc", result.DriverA.Laps[0].Neutralized);
        Assert.False(result.DriverA.Laps[0].Included);
    }

    [Theory]
    [InlineData(1, 1)]
    [InlineData(5, 7)]
    [InlineData(10, 12)]
    public void NoSampleHasNullMediansAndDelta(int from, int to)
    {
        var result = Compare(from, to);
        Assert.Equal(0, result.SampleSize);
        Assert.Null(result.DriverA.MedianMs);
        Assert.Null(result.DriverB.MedianMs);
        Assert.Null(result.DeltaMs);
    }

    [Fact]
    public void ItalyControlKeepsFortySixLapsAndTheRecordedDelta()
    {
        var root = new DirectoryInfo(AppContext.BaseDirectory);
        while (root is not null && !File.Exists(Path.Combine(root.FullName, "RacePace.slnx")))
            root = root.Parent;
        Assert.NotNull(root);
        using var stream = File.OpenRead(Path.Combine(root.FullName, "data", "races.json"));
        var catalog = new RaceCatalog(stream);
        var race = catalog.Find("italy-2024")!;
        var result = PaceCalculator.Compare(
            race,
            race.Drivers.Single(d => d.Number == 16),
            race.Drivers.Single(d => d.Number == 81),
            1, 53, true);
        Assert.Equal(46, result.SampleSize);
        Assert.Equal(-2.5, result.DeltaMs);
        Assert.All(result.DriverA.Laps, lap => Assert.Null(lap.Neutralized));
        Assert.All(result.DriverB.Laps, lap => Assert.Null(lap.Neutralized));
        Assert.Empty(race.Neutralizations);
    }

    [Theory]
    [InlineData("\"version\":2", "\"version\":1")]
    [InlineData("\"finishStatus\":\"dnf\"", "\"finishStatus\":\"retired\"")]
    [InlineData("\"finishStatus\":\"finished\"", "\"finishStatus\":\"\"")]
    [InlineData("\"number\":81", "\"number\":16")]
    [InlineData("\"lap\":12", "\"lap\":11")]
    [InlineData("\"lap\":12", "\"lap\":13")]
    [InlineData("\"to\":4", "\"to\":0")]
    [InlineData("\"laneMs\":22000", "\"laneMs\":-1")]
    [InlineData("\"kind\":\"vsc\"", "\"kind\":\"yellow\"")]
    [InlineData("\"from\":8,\"to\":8", "\"from\":8,\"to\":7")]
    [InlineData("\"from\":8,\"to\":8", "\"from\":8,\"to\":13")]
    [InlineData("\"neutralizations\":[{\"kind\":\"vsc\",\"from\":8,\"to\":8}]",
        "\"neutralizations\":[{\"kind\":\"vsc\",\"from\":8,\"to\":8},{\"kind\":\"vsc\",\"from\":8,\"to\":9}]")]
    public void RejectsInvalidSnapshots(string original, string replacement) =>
        Assert.Throws<InvalidDataException>(() => Fixture.Load(Fixture.Data.Replace(original, replacement)));
}
