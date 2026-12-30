using System.Text;
using RacePace;

namespace Api.Tests;

internal static class Fixture
{
    public const string Data = """
        {"version":2,"races":[
          {"id":"italy-2024","name":"Example","year":2024,"totalLaps":12,"source":"synthetic",
           "neutralizations":[{"kind":"vsc","from":8,"to":8}],"drivers":[
            {"number":16,"code":"AAA","name":"Alpha","team":"One","color":"#ff0000","finishStatus":"finished",
             "laps":[{"lap":1,"timeMs":110000},{"lap":2,"timeMs":90000},{"lap":3,"timeMs":80000},
                     {"lap":4,"timeMs":100000},{"lap":5,"timeMs":100000},{"lap":6,"timeMs":95000},
                     {"lap":7,"timeMs":91000},{"lap":8,"timeMs":82001},{"lap":9,"timeMs":81000},
                     {"lap":10,"timeMs":80000},{"lap":11,"timeMs":null},{"lap":12,"timeMs":90000}],
             "stints":[{"from":1,"to":4,"compound":"MEDIUM"},{"from":5,"to":12,"compound":"HARD"}],
             "pits":[{"lap":4,"laneMs":23000,"stopMs":null}]},
            {"number":81,"code":"BBB","name":"Beta","team":"Two","color":"#FF9900","finishStatus":"dnf",
             "laps":[{"lap":1,"timeMs":111000},{"lap":3,"timeMs":83000},{"lap":2,"timeMs":84000},
                     {"lap":4,"timeMs":92000},{"lap":5,"timeMs":96000},{"lap":6,"timeMs":110000},
                     {"lap":7,"timeMs":113000},{"lap":8,"timeMs":81000},{"lap":9,"timeMs":82000},
                     {"lap":11,"timeMs":83000}],
             "stints":[{"from":1,"to":6,"compound":null},{"from":7,"to":11,"compound":"SOFT"}],
             "pits":[{"lap":6,"laneMs":22000,"stopMs":2400}]}
          ]}
        ]}
        """;

    public static RaceCatalog Load(string data = Data)
    {
        using var stream = new MemoryStream(Encoding.UTF8.GetBytes(data));
        return new RaceCatalog(stream);
    }
}
