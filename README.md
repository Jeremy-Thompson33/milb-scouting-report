# Minor league scouting report

A web tool for baseball scouts. Search for a player and get a one-page scouting report, see how
their season has trended, and spot who is heating up or cooling off. This first version covers the
2026 Reading Fightin Phils, the Phillies' Double-A team, using live data from MLB's Stats API.

**[Try the live site](https://jeremy-thompson33.github.io/milb-scouting-report/)**

![Home page showing the hitters and pitchers trending up and down](docs/home.png)

## What it does

**Home page.** Ranks the three hitters and three pitchers trending up and down the most in a stat
you choose, such as OPS or ERA.

**Scouting report.** Basic stats, advanced stats compared with the Eastern League average, and
player info. It prints on one page.

**Trends.** Game-by-game charts, rolling averages against the player's season average, and a full
game log.

| Scouting report | Trends |
|---|---|
| ![One-page report for a hitter](docs/report.png) | ![Trend charts for a hitter](docs/trends.png) |

## Run it

Use the [live site](https://jeremy-thompson33.github.io/milb-scouting-report/), or download the project
and open `index.html` in a browser. There is nothing to install, but you need an internet connection
because the stats load live.

## How trending is decided

Recent games are compared with the player's own season average.

| Player | Recent window | Minimum to qualify |
|---|---|---|
| Hitter | Last 15 games | 30 games |
| Starting pitcher | Last 5 outings | 10 outings |
| Relief pitcher | Last 10 outings | 20 outings |

- Relievers get a longer window because they pitch fewer innings each time out.
- Up always means improving, so a falling ERA counts as up.
- Players must have appeared in the last 21 days of games, so the list reflects current form.

## How the stats are calculated

- **FIP** uses a constant worked out from Eastern League totals, so it sits on the league's ERA scale.
- **wOBA** is an estimate. It uses typical MLB weights, because the data source doesn't supply
  Double-A weights.
- **Whiff rate** is misses per swing. MLB's figure for pitchers also counts failed bunts, so it can
  differ by a fraction of a point.
- Reports flag small samples: under 100 plate appearances or 20 innings.

During development, calculated stats were compared with MLB's published figures for all 62 players,
game logs were added up and matched to season totals, and the trend rankings were recalculated
separately.

## How the code is organized

Plain HTML, CSS and JavaScript, with no frameworks or build step.

| File | Job |
|---|---|
| `js/config.js` | Team, league, season and cutoffs |
| `js/api.js` | The only file that talks to MLB's Stats API |
| `js/stats.js` | Calculations |
| `js/home.js`, `js/report.js`, `js/trends.js` | The three pages |
| `js/charts.js` | Draws the charts |
| `js/app.js` | Search and moving between pages |

Fetching, calculating and displaying are kept apart, so a database or another data source could be
added by changing one file.

## Limits

- One team and one season. Games at other levels aren't included.
- Short windows are noisy, especially for relievers. Treat trends as a prompt to look closer.

## Credits

Built with [Claude Code](https://claude.com/claude-code).

Data comes from the MLB Stats API and is subject to
[MLB Advanced Media's terms](http://gdx.mlb.com/components/copyright.txt). This is a non-commercial
project and is not affiliated with or endorsed by MLB, the Philadelphia Phillies or the Reading
Fightin Phils.
