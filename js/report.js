// Builds the one-page report. Returns HTML text and knows nothing about where data came from.
(function () {
  const { config, stats } = Scout;
  const DASH = "–";

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const FORMAT = {
    rate: (v) => v.toFixed(3).replace(/^(-?)0\./, "$1."),   // .273
    pct: (v) => `${(v * 100).toFixed(1)}%`,                 // 21.4%
    dec: (v) => v.toFixed(2),                               // 3.41
  };
  const show = (v, type) => (Number.isFinite(v) ? FORMAT[type](v) : DASH);

  // [label, key in the season stat line, key for the league average, format]
  const BASIC = {
    hitting: [
      ["Games", "gamesPlayed"], ["AB", "atBats"],
      ["AVG", "avg", "avg", "rate"], ["OBP", "obp", "obp", "rate"], ["SLG", "slg", "slg", "rate"],
    ],
    pitching: [
      ["ERA", "era", "era", "dec"], ["IP", "inningsPitched"],
      ["SO", "strikeOuts"], ["BB", "baseOnBalls"], ["WHIP", "whip", "whip", "dec"],
    ],
  };

  // [label, plain-English meaning, key, format, which direction is better]
  const ADVANCED = {
    hitting: {
      "Production": [
        ["OPS", "On-base plus slugging", "ops", "rate", "high"],
        ["wOBA", "Overall value per trip (estimate)", "woba", "rate", "high"],
        ["ISO", "Raw power: SLG minus AVG", "iso", "rate", "high"],
        ["HR%", "Home runs per plate appearance", "hrPct", "pct", "high"],
        ["SB%", "Steal success rate", "sbPct", "pct", "high"],
      ],
      "Plate discipline": [
        ["BB%", "Walks per plate appearance", "bbPct", "pct", "high"],
        ["K%", "Strikeouts per plate appearance", "kPct", "pct", "low"],
        ["Whiff%", "Misses per swing", "whiffPct", "pct", "low"],
      ],
      "Batted balls": [
        ["BABIP", "Average on balls in play", "babip", "rate"],
        ["GB%", "Ground balls", "gbPct", "pct"],
        ["LD%", "Line drives", "ldPct", "pct"],
        ["FB%", "Fly balls and pop-ups", "fbPct", "pct"],
      ],
    },
    pitching: {
      "Run prevention": [
        ["FIP", "ERA from SO, BB, HBP, HR", "fip", "dec", "low"],
        ["HR/9", "Home runs per 9 innings", "hr9", "dec", "low"],
        ["Opp. AVG", "Batting average allowed", "oppAvg", "rate", "low"],
      ],
      "Batted balls": [
        ["BABIP", "Average on balls in play", "babip", "rate"],
        ["GB%", "Ground balls", "gbPct", "pct"],
        ["LD%", "Line drives", "ldPct", "pct"],
        ["FB%", "Fly balls and pop-ups", "fbPct", "pct"],
      ],
      "Strikeouts and control": [
        ["K/9", "Strikeouts per 9 innings", "k9", "dec", "high"],
        ["BB/9", "Walks per 9 innings", "bb9", "dec", "low"],
        ["K%", "Strikeouts per batter faced", "kPct", "pct", "high"],
        ["BB%", "Walks per batter faced", "bbPct", "pct", "low"],
        ["K-BB%", "Strikeout rate minus walk rate", "kbbPct", "pct", "high"],
        ["Whiff%", "Misses per swing", "whiffPct", "pct", "high"],
        ["Strike%", "Strikes per pitch", "strikePct", "pct", "high"],
      ],
    },
  };

  function basicSection(player, league) {
    const cells = BASIC[player.group].map(([label, key, leagueKey, type]) => `
      <div><dt>${label}</dt><dd>${esc(player.season[key] ?? DASH)}</dd>
      ${leagueKey && league ? `<dd class="avg">Lg ${show(league[leagueKey], type)}</dd>` : ""}</div>`);
    return `<section><h2>Basic stats</h2><dl class="tiles">${cells.join("")}</dl></section>`;
  }

  function verdict(value, avg, type, better) {
    if (!better || !Number.isFinite(value) || !Number.isFinite(avg)) return "";
    // Compare what is printed, so equal-looking numbers never read as better or worse.
    if (show(value, type) === show(avg, type)) return "Even";
    return (value > avg) === (better === "high")
      ? '<span class="good">Better</span>' : '<span class="bad">Worse</span>';
  }

  function advancedSection(player, own, league) {
    const tables = Object.entries(ADVANCED[player.group]).map(([title, rows]) => `
      <table><thead><tr><th scope="col">${title}</th><th scope="col">Player</th>
        <th scope="col">League</th><th scope="col"><span class="sr-only">Compared with league</span></th></tr></thead>
      <tbody>${rows.map(([label, help, key, type, better]) => `
        <tr><th scope="row">${label}<small>${help}</small></th>
        <td class="own">${show(own[key], type)}</td><td>${show(league?.[key], type)}</td>
        <td class="verdict">${verdict(own[key], league?.[key], type, better)}</td></tr>`).join("")}
      </tbody></table>`);
    return `<section><h2>Advanced stats</h2><div class="tables">${tables.join("")}</div></section>`;
  }

  function infoSection(p) {
    const born = p.birthDate
      ? new Date(`${p.birthDate}T00:00:00`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
      : "";
    const rows = [
      ["Height", p.height], ["Weight", p.weight ? `${p.weight} lb` : ""],
      ["Bats", p.bats], ["Throws", p.throws], ["Age", p.age],
      ["Born", born], ["Birthplace", p.birthplace], ["Roster status", p.rosterStatus],
    ];
    return `<section><h2>Player info</h2><dl class="info">${rows.map(([k, v]) =>
      `<div><dt>${k}</dt><dd>${esc(v || DASH)}</dd></div>`).join("")}</dl></section>`;
  }

  function sampleNote(player, own) {
    const pitcher = player.group === "pitching";
    const small = (pitcher ? own.ip : own.pa) < config.smallSample[player.group];
    if (!small) return "";
    const size = pitcher ? `${player.season.inningsPitched} innings` : `${own.pa} plate appearances`;
    return `<p class="note">Small sample: ${size}. Rates can swing a lot on a few games.</p>`;
  }

  function render(player, leagueRaw) {
    const raw = leagueRaw[player.group];
    const constant = player.group === "pitching" ? stats.fipConstant(raw.season) : null;
    const league = stats.summarize(player.group, raw.season, raw.advanced, constant);
    const own = player.season
      && stats.summarize(player.group, [player.season], [player.advanced], constant);
    const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

    return `<article class="report">
      <header class="title">
        <div><h1 tabindex="-1">${esc(player.name)}</h1>
        <p>${player.number ? `#${esc(player.number)}, ` : ""}${esc(player.positionName)}. ${config.season} season with ${config.teamName} (Double-A)</p></div>
        <div class="actions"><a class="button" href="#player/${player.id}/trends">View trends</a>
          <button type="button" data-print>Print report</button></div>
      </header>
      ${own ? sampleNote(player, own) + basicSection(player, league) + advancedSection(player, own, league)
        : `<p class="note">No ${config.season} stats with ${config.teamName}.</p>`}
      ${infoSection(player)}
      <footer>Stats cover games with ${config.teamName} only. League is the ${config.leagueName} average.
        ${player.group === "hitting" ? "wOBA uses typical MLB weights." : "FIP is scaled to the league ERA."} Data: MLB Stats API, ${today}.</footer>
    </article>`;
  }

  function renderRoster(players) {
    const list = (title, group) => `<section><h3>${title}</h3><ul class="roster">${players
      .filter((p) => p.group === group)
      .map((p) => `<li><a href="#player/${p.id}">${esc(p.name)}</a> <span>${esc(p.position)}</span></li>`)
      .join("")}</ul></section>`;
    return `<div class="directory"><h2>All players</h2><p>Pick a player to open their report.</p>
      ${list("Hitters", "hitting")}${list("Pitchers", "pitching")}</div>`;
  }

  Scout.report = { render, renderRoster, esc, show };
})();
