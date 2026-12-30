namespace RacePace;

public record Race(string Id, string Name, int Year, int TotalLaps, string Source);
public record Driver(int Number, string Code, string Name, string Team, string Color, string FinishStatus);
public record Stint(int From, int To, string? Compound);
public record Pit(int Lap, int? LaneMs, int? StopMs);
public record LapTime(int Lap, int? TimeMs);
public record Neutralization(string Kind, int From, int To);
public record ComparedLap(int Lap, int? TimeMs, bool Included, string? Neutralized);

public record Series(
    int Number, string Code, string Name, string Team, string Color, string FinishStatus,
    double? MedianMs, ComparedLap[] Laps, Stint[] Stints, Pit[] Pits)
    : Driver(Number, Code, Name, Team, Color, FinishStatus);

public record Comparison(
    Race Race, int From, int To, bool Filtered, int SampleSize, double? DeltaMs,
    Series DriverA, Series DriverB);

public record ClassifiedDriver(
    int Position, int Number, string Code, string Name, string Team, string Color, string FinishStatus,
    int Laps, int? TimeMs, int? GapMs);

public record Classification(Race Race, ClassifiedDriver[] Order);

public record Example(Race[] Races, Driver[] Drivers, Comparison Comparison, Classification Classification);

internal record RaceFile(int Version, RaceData[] Races);

internal record RaceData(
    string Id, string Name, int Year, int TotalLaps, string Source,
    Neutralization[] Neutralizations, DriverData[] Drivers)
{
    public Race Summary => new(Id, Name, Year, TotalLaps, Source);
}

internal record DriverData(
    int Number, string Code, string Name, string Team, string Color, string FinishStatus,
    LapTime[] Laps, Stint[] Stints, Pit[] Pits)
{
    public Driver Summary => new(Number, Code, Name, Team, Color, FinishStatus);
}
