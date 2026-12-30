// The trends page: one player's games as charts and a table.
(function () {
  const { config, stats, charts, report } = Scout;
  const { esc, show } = report;

  const SETUP = {
    hitting: {
      unit: "games",
      windows: [10, 15, 30],
      window: 15,
      played: (s) => s.plateAppearances > 0,
      single: { title: "Total bases by game", key: "totalBases", noun: ["total base", "total bases"] },
      rolling: [
        ["OPS", "ops", "rate"], ["Batting average", "avg", "rate"],
        ["On-base percentage", "obp", "rate"], ["Slugging", "slg", "rate"],
        ["Strikeout rate", "kPct", "pct"], ["Walk rate", "bbPct", "pct"],
      ],
      columns: [
        ["AB", "atBats"], ["R", "runs"], ["H", "hits"], ["2B", "doubles"], ["3B", "triples"], ["HR", "homeRuns"],
        ["RBI", "rbi"], ["BB", "baseOnBalls"], ["SO", "strikeOuts"], ["SB", "stolenBases"],
      ],
    },
    pitching: {
      unit: "outings",
      windows: [3, 5, 10],
      window: 5,
      played: () => true,
      single: { title: "Strikeouts by outing", key: "strikeOuts", noun: ["strikeout", "strikeouts"] },
      rolling: [
        ["ERA", "era", "dec"], ["WHIP", "whip", "dec"],
        ["Strikeout rate", "kPct", "pct"], ["Walk rate", "bbPct", "pct"],
      ],
      columns: [
        ["IP", "inningsPitched"], ["H", "hits"], ["R", "runs"], ["ER", "earnedRuns"], ["HR", "homeRuns"],
        ["BB", "baseOnBalls"], ["SO", "strikeOuts"], ["Pitches", "numberOfPitches"],
      ],
    },
  };

  const day = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const versus = (g) => `${g.home ? "vs" : "at"} ${esc(g.opponent)}`;

  // Each entry covers the `size` games ending at that game.
  function rolling(group, games, size) {
    return games.slice(size - 1).map((game, i) => ({
      game, from: games[i], ...stats.summarize(group, games.slice(i, i + size).map((g) => g.stat), [], null),
    }));
  }

  function logTable(setup, games) {
    return `<div class="scroll" tabindex="0" role="region" aria-label="Game log"><table class="log">
      <thead><tr><th scope="col">Date</th><th scope="col">Opponent</th>${setup.columns.map(([c]) => `<th scope="col">${c}</th>`).join("")}</tr></thead>
      <tbody>${[...games].reverse().map((g) => `<tr><th scope="row">${day(g.date)}</th><td>${versus(g)}</td>${
        setup.columns.map(([, k]) => `<td>${esc(g.stat[k] ?? "–")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function render(player, games) {
    const setup = SETUP[player.group];
    const used = games.filter((g) => setup.played(g.stat));
    const sizes = setup.windows.filter((w) => used.length > w);
    return `<article class="report">
      <header class="title">
        <div><h1 tabindex="-1">${esc(player.name)} trends</h1>
        <p>${esc(player.positionName)}. ${games.length} ${games.length === 1 ? setup.unit.slice(0, -1) : setup.unit} with ${config.teamName} in ${config.season}</p></div>
        <div class="actions"><a class="button" href="#player/${player.id}">Back to report</a></div>
      </header>
      ${used.length ? `<section><h2>${setup.single.title}</h2><div data-single></div></section>` : ""}
      <section><div class="head"><h2>Rolling averages</h2>
        ${sizes.length ? `<label>Average over last <select data-window>${sizes.map((w) =>
          `<option value="${w}">${w} ${setup.unit}</option>`).join("")}</select></label>` : ""}</div>
        ${sizes.length ? `<p class="key"><svg width="24" height="8" aria-hidden="true"><line class="ref" x1="0" x2="24" y1="4" y2="4"/></svg> Dashed line is ${esc(player.name)}'s season average with ${config.teamName}.</p>
          <div class="multiples" data-rolling></div>`
          : `<p class="note">Rolling averages need more than ${setup.windows[0]} ${setup.unit}.</p>`}
      </section>
      ${games.length ? `<section><h2>Game log</h2>${logTable(setup, games)}</section>` : ""}
      <footer>Regular-season games with ${config.teamName} only. Data: MLB Stats API.</footer>
    </article>`;
  }

  // Draws the charts once the page is in place. Returns a clean-up function.
  // size (optional) picks the rolling window, so home page links open on matching numbers.
  function mount(root, player, games, size) {
    const setup = SETUP[player.group];
    if (setup.windows.includes(Number(size))) setup.window = Number(size);
    const used = games.filter((g) => setup.played(g.stat));
    const season = stats.summarize(player.group, used.map((g) => g.stat), [], null);
    let stops = [];

    const single = root.querySelector("[data-single]");
    let stopSingle = () => {};
    if (single) {
      const { key, noun, title } = setup.single;
      const values = used.map((g) => g.stat[key]);
      stopSingle = charts.mount(single, {
        type: "bar", label: title, values, dates: used.map((g) => g.date), format: String,
        tip: (i) => `<strong>${values[i]} ${noun[values[i] === 1 ? 0 : 1]}</strong>${day(used[i].date)} ${versus(used[i])}<br>${esc(used[i].stat.summary)}`,
      }, 150);
    }

    const box = root.querySelector("[data-rolling]");
    const picker = root.querySelector("[data-window]");
    function drawRolling() {
      stops.forEach((stop) => stop());
      const size = Number(picker.value);
      const points = rolling(player.group, used, size);
      box.innerHTML = setup.rolling.map(([title, key, type]) => `<div><h3>${title}</h3>
        <p>Last ${size}: <strong>${show(points.at(-1)[key], type)}</strong> Season: <strong>${show(season[key], type)}</strong></p><div data-plot></div></div>`).join("");
      const plots = box.querySelectorAll("[data-plot]");
      stops = setup.rolling.map(([title, key, type], c) => charts.mount(plots[c], {
        type: "line", label: `${title}, average over ${size} ${setup.unit}`,
        values: points.map((p) => p[key]), dates: points.map((p) => p.game.date),
        reference: season[key], format: (v) => show(v, type),
        tip: (i) => `<strong>${show(points[i][key], type)}</strong>${day(points[i].from.date)} to ${day(points[i].game.date)}`,
      }, 170));
    }
    if (picker) {
      if ([...picker.options].some((o) => Number(o.value) === setup.window)) picker.value = setup.window;
      picker.onchange = () => {
        setup.window = Number(picker.value); // remembered while moving between players
        drawRolling();
      };
      drawRolling();
    }
    return () => { stopSingle(); stops.forEach((stop) => stop()); };
  }

  Scout.trends = { render, mount, rolling, SETUP };
})();
