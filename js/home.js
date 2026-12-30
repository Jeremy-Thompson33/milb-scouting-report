// The home page: who is trending up or down in one major stat, then the full roster.
(function () {
  const { config, api, stats, report } = Scout;
  const { esc, show } = report;
  const TOP = 3;

  // [label, key, format, which direction is better]
  const GROUPS = {
    hitting: {
      title: "Hitters",
      choice: "ops",
      options: [
        ["OPS", "ops", "rate", "high"], ["Batting average", "avg", "rate", "high"],
        ["On-base percentage", "obp", "rate", "high"], ["Slugging", "slg", "rate", "high"],
      ],
      window: () => 15,
      played: (s) => s.plateAppearances > 0,
      unit: "games",
    },
    pitching: {
      title: "Pitchers",
      choice: "era",
      options: [
        ["ERA", "era", "dec", "low"], ["WHIP", "whip", "dec", "low"],
        ["Strikeout rate", "kPct", "pct", "high"], ["Walk rate", "bbPct", "pct", "low"],
      ],
      // Relievers throw far fewer innings each time out, so look further back.
      window: (player) => (player.season.gamesStarted * 2 >= player.season.gamesPitched ? 5 : 10),
      played: () => true,
      unit: "outings",
    },
  };

  const daysBetween = (a, b) => (new Date(b) - new Date(a)) / 86400000;

  // Players with enough games, still playing lately, and how their recent form compares.
  function candidates(group, players, logs) {
    const setup = GROUPS[group];
    const latest = [...logs.values()].flat().reduce((max, g) => (g.date > max ? g.date : max), "");
    return players.filter((p) => p.group === group && p.season).flatMap((player) => {
      const games = (logs.get(player.id) ?? []).filter((g) => setup.played(g.stat));
      const size = setup.window(player);
      if (games.length < size * 2) return [];
      if (daysBetween(games.at(-1).date, latest) > config.trendActiveDays) return [];
      const line = (list) => stats.summarize(group, list.map((g) => g.stat), [], null);
      return [{ player, size, season: line(games), recent: line(games.slice(-size)) }];
    });
  }

  // Up always means improving, so a falling ERA counts as up.
  function rank(pool, key, better) {
    const sign = better === "high" ? 1 : -1;
    const scored = pool
      .map((c) => ({ ...c, gain: sign * (c.recent[key] - c.season[key]) }))
      .filter((c) => Number.isFinite(c.gain))
      .sort((a, b) => b.gain - a.gain);
    return {
      up: scored.filter((c) => c.gain > 0).slice(0, TOP),
      down: scored.filter((c) => c.gain < 0).reverse().slice(0, TOP),
    };
  }

  // Subtract the printed numbers so the change always agrees with the two beside it.
  function change(recent, season, type) {
    const diff = parseFloat(show(recent, type)) - parseFloat(show(season, type));
    const size = { rate: (v) => v.toFixed(3).replace(/^0/, ""), dec: (v) => v.toFixed(2), pct: (v) => `${v.toFixed(1)} pts` }[type];
    return `${diff < 0 ? "−" : "+"}${size(Math.abs(diff))}`;
  }

  function table(title, tone, rows, key, type, unit) {
    return `<table><thead><tr><th scope="col" class="${tone}">${tone === "good" ? "▲" : "▼"} ${title}</th>
      <th scope="col">Season</th><th scope="col">Recent</th><th scope="col">Change</th></tr></thead>
      <tbody>${rows.map(({ player, size, season, recent }) => `
        <tr><th scope="row"><a href="#player/${player.id}/trends/${size}">${esc(player.name)}</a><small>${esc(player.position)}, last ${size} ${unit}</small></th>
        <td>${show(season[key], type)}</td><td class="own">${show(recent[key], type)}</td>
        <td class="${tone}">${change(recent[key], season[key], type)}</td></tr>`).join("")
        || '<tr><td colspan="4" class="none">No one right now</td></tr>'}</tbody></table>`;
  }

  function render(players) {
    const section = ([group, g]) => `<section><div class="head"><h2>${g.title}</h2>
      <label>Stat <select data-stat="${group}">${g.options.map(([label, key]) =>
        `<option value="${key}"${key === g.choice ? " selected" : ""}>${label}</option>`).join("")}</select></label></div>
      <div class="movers" data-movers="${group}"><p>Loading games…</p></div></section>`;
    return `<div class="report"><h1 tabindex="-1">Who's trending</h1>
      <p class="intro">Recent games compared with each player's ${config.season} season average. Up means improving, so a falling ERA counts as up.</p>
      ${Object.entries(GROUPS).map(section).join("")}
      <footer>Covers games with ${config.teamName} only. Includes players who appeared in the last ${config.trendActiveDays} days of games
        and have at least 30 games (hitters), 10 outings (starters) or 20 outings (relievers). Data: MLB Stats API.</footer>
    </div>${report.renderRoster(players)}`;
  }

  // Fills in the rankings after the page is up, so the roster never waits on them.
  function mount(root, players) {
    let left = false;
    const box = (group) => root.querySelector(`[data-movers="${group}"]`);

    async function fill() {
      let logs;
      try {
        logs = await api.loadAllGameLogs(players);
      } catch (err) {
        console.error(err);
        if (left) return;
        for (const group of Object.keys(GROUPS)) {
          box(group).innerHTML = '<p>Couldn\'t load games from MLB. <button type="button" data-again>Try again</button></p>';
          box(group).querySelector("[data-again]").onclick = fill;
        }
        return;
      }
      if (left) return;
      for (const [group, setup] of Object.entries(GROUPS)) {
        const pool = candidates(group, players, logs);
        const draw = () => {
          const [, key, type, better] = setup.options.find((o) => o[1] === setup.choice);
          const { up, down } = rank(pool, key, better);
          box(group).innerHTML = table("Trending up", "good", up, key, type, setup.unit)
            + table("Trending down", "bad", down, key, type, setup.unit);
        };
        root.querySelector(`[data-stat="${group}"]`).onchange = (e) => {
          setup.choice = e.target.value; // remembered when they come back to this page
          draw();
        };
        draw();
      }
    }
    fill();
    return () => { left = true; };
  }

  Scout.home = { render, mount, candidates, rank, GROUPS };
})();
