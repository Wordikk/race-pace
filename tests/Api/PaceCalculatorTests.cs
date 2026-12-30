using RacePace;

namespace Api.Tests;

public class PaceCalculatorTests
{
    private static Comparison Compare(int from = 1, int to = 12, bool filtered = true)
    {
        var race = Fixture.Load().Find("italy-2024")!;
        return PaceCalculator.Compare(race.Summary, race.Drivers[0], race.Drivers[1], from, to, filtered);
    }

    [Fact]
    public void FilteredMediansUseTheSameLapNumbersDespiteMissingTimesAndRetirement()
    {
        var result = Compare();
        Assert.Equal(4, result.SampleSize);
        // A: (81000 + 82001)/2; B: (82000 + 83000)/2
        Assert.Equal(81500.5, result.DriverA.MedianMs);
        Assert.Equal(82500, result.DriverB.MedianMs);
        Assert.Equal(-999.5, result.DeltaMs);
        foreach (var driver in new[] { result.DriverA, result.DriverB })
        {
            Assert.Equal(Enumerable.Range(1, 12), driver.Laps.Select(l => l.Lap));
            Assert.Equal([2, 3, 8, 9], driver.Laps.Where(l => l.Included).Select(l => l.Lap));
        }
        Assert.Null(result.DriverB.Laps[9].TimeMs);
        Assert.Null(result.DriverA.Laps[10].TimeMs);
        Assert.Null(result.DriverB.Laps[11].TimeMs);
        Assert.Equal(90000, result.DriverA.Laps[11].TimeMs);
        Assert.Equal("finished", result.DriverA.FinishStatus);
        Assert.Equal("dnf", result.DriverB.FinishStatus);
    }

    [Fact]
    public void UnfilteredKeepsOpeningAndPitLapsButStillRequiresBothTimes()
    {
        var result = Compare(filtered: false);
        Assert.Equal(9, result.SampleSize);
        Assert.Equal(91000, result.DriverA.MedianMs);
        Assert.Equal(92000, result.DriverB.MedianMs);
        Assert.Equal(-1000, result.DeltaMs);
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

    [Theory]
    [InlineData("\"version\":2", "\"version\":1")]
    [InlineData("\"finishStatus\":\"dnf\"", "\"finishStatus\":\"retired\"")]
    [InlineData("\"finishStatus\":\"finished\"", "\"finishStatus\":\"\"")]
    [InlineData("\"number\":81", "\"number\":16")]
    [InlineData("\"lap\":12", "\"lap\":11")]
    [InlineData("\"lap\":12", "\"lap\":13")]
    [InlineData("\"to\":4", "\"to\":0")]
    [InlineData("\"laneMs\":22000", "\"laneMs\":-1")]
    public void RejectsInvalidSnapshots(string original, string replacement) =>
        Assert.Throws<InvalidDataException>(() => Fixture.Load(Fixture.Data.Replace(original, replacement)));
}
