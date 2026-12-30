// Settings. Change the season here once the new roster and stats are posted.
globalThis.Scout = {
  config: {
    season: 2026,
    teamId: 522,          // Reading Fightin Phils
    teamName: "Reading",
    sportId: 12,          // Double-A
    leagueId: 113,        // Eastern League
    leagueName: "Eastern League",
    // The home page only ranks players who appeared this close to the latest game.
    trendActiveDays: 21,
    // Below these, the report warns that the sample is small.
    smallSample: { hitting: 100 /* PA */, pitching: 20 /* IP */ },
  },
};
