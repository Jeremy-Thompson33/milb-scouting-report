// Data layer: the only file that talks to MLB's Stats API.
// If a backend is added later, change this file and leave the rest alone.
(function () {
  const BASE = "https://statsapi.mlb.com/api/v1";
  const { config } = Scout;

  async function get(path, params) {
    const res = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`);
    if (!res.ok) throw new Error(`MLB Stats API returned ${res.status} for ${path}`);
    return res.json();
  }

  const splits = (data) => data.stats?.[0]?.splits ?? [];

  async function playerStats(stats, group) {
    const data = await get("/stats", {
      stats, group, season: config.season, sportIds: config.sportId,
      teamId: config.teamId, playerPool: "ALL", limit: 500,
    });
    return new Map(splits(data).map((s) => [s.player.id, s.stat]));
  }

  // League averages are a nice-to-have, so a failure here doesn't stop the report.
  async function leagueStats(stats, group) {
    try {
      const data = await get("/teams/stats", {
        stats, group, season: config.season, sportIds: config.sportId, leagueIds: config.leagueId,
      });
      return splits(data).map((s) => s.stat);
    } catch {
      return [];
    }
  }

  function toPlayer({ person: p, position, jerseyNumber, status }) {
    return {
      id: p.id,
      name: p.fullName,
      number: jerseyNumber,
      position: position.abbreviation,
      positionName: position.name,
      group: position.type === "Pitcher" ? "pitching" : "hitting",
      height: p.height,
      weight: p.weight,
      bats: p.batSide?.description,
      throws: p.pitchHand?.description,
      age: p.currentAge,
      birthDate: p.birthDate,
      birthplace: [p.birthCity, p.birthStateProvince, p.birthCountry].filter(Boolean).join(", "),
      rosterStatus: status?.description,
    };
  }

  // Returns { players, league }. Each player carries raw season and advanced counts.
  async function loadTeam() {
    const groups = ["hitting", "pitching"];
    const [roster, ...tables] = await Promise.all([
      get(`/teams/${config.teamId}/roster`, {
        rosterType: "fullSeason", season: config.season, hydrate: "person",
      }),
      ...groups.flatMap((g) => [
        playerStats("season", g), playerStats("seasonAdvanced", g),
        leagueStats("season", g), leagueStats("seasonAdvanced", g),
      ]),
    ]);
    const byGroup = {};
    groups.forEach((g, i) => {
      const [season, advanced, leagueSeason, leagueAdvanced] = tables.slice(i * 4, i * 4 + 4);
      byGroup[g] = { season, advanced, leagueSeason, leagueAdvanced };
    });

    const players = (roster.roster ?? []).map(toPlayer).map((p) => ({
      ...p,
      season: byGroup[p.group].season.get(p.id) ?? null,
      advanced: byGroup[p.group].advanced.get(p.id) ?? null,
    }));
    players.sort((a, b) => a.name.localeCompare(b.name));

    const league = {};
    for (const g of groups) {
      league[g] = { season: byGroup[g].leagueSeason, advanced: byGroup[g].leagueAdvanced };
    }
    return { players, league };
  }

  // One player's games with this team, oldest first. Kept so revisiting is instant.
  const logs = new Map();
  const toGames = (rows) => rows
    .filter((s) => s.team?.id === config.teamId)
    .map((s) => ({
      date: s.date, home: s.isHome, opponent: s.opponent?.name ?? "",
      gameNumber: s.game?.gameNumber ?? 1, stat: s.stat,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.gameNumber - b.gameNumber);

  async function loadGameLog(player) {
    if (!logs.has(player.id)) {
      const data = await get(`/people/${player.id}/stats`, {
        stats: "gameLog", group: player.group, season: config.season, sportId: config.sportId,
      });
      logs.set(player.id, toGames(splits(data)));
    }
    return logs.get(player.id);
  }

  // Everyone's games in two requests, one for hitters and one for pitchers.
  // Returns a Map of player id to games, and fills the same store loadGameLog uses.
  async function loadAllGameLogs(players) {
    await Promise.all(["hitting", "pitching"].map(async (group) => {
      const ids = players.filter((p) => p.group === group && !logs.has(p.id)).map((p) => p.id);
      if (!ids.length) return;
      const data = await get("/people", {
        personIds: ids.join(","),
        hydrate: `stats(group=[${group}],type=[gameLog],season=${config.season},sportId=${config.sportId})`,
      });
      for (const person of data.people ?? []) logs.set(person.id, toGames(splits(person)));
    }));
    return logs;
  }

  Scout.api = { loadTeam, loadGameLog, loadAllGameLogs };
})();
