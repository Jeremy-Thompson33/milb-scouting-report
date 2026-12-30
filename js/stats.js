// Calculations only: raw counts in, numbers out. No page code and no network calls.
// summarize() accepts any list of stat lines, so a run of games works as well as a season.
(function () {
  const div = (a, b) => (Number.isFinite(a) && b > 0 ? a / b : null);

  // Typical MLB run values. The league average uses the same weights, so comparisons are fair.
  const WOBA = { bb: 0.69, hbp: 0.72, single: 0.88, double: 1.25, triple: 1.58, hr: 2.03 };

  // Adds up the numeric counts across stat lines. Ratios arrive as strings and are skipped.
  function total(lines) {
    const sum = {};
    for (const line of lines) {
      for (const [k, v] of Object.entries(line ?? {})) {
        if (typeof v === "number") sum[k] = (sum[k] ?? 0) + v;
      }
    }
    return sum;
  }

  function battedBall(a) {
    const all = a.groundOuts + a.groundHits + a.lineOuts + a.lineHits
      + a.flyOuts + a.flyHits + a.popOuts + a.popHits;
    return {
      gbPct: div(a.groundOuts + a.groundHits, all),
      ldPct: div(a.lineOuts + a.lineHits, all),
      fbPct: div(a.flyOuts + a.flyHits + a.popOuts + a.popHits, all),
      whiffPct: div(a.swingAndMisses, a.totalSwings),
    };
  }

  function hitting(s, a) {
    const pa = s.plateAppearances;
    const singles = s.hits - s.doubles - s.triples - s.homeRuns;
    const ubb = s.baseOnBalls - s.intentionalWalks;
    const avg = div(s.hits, s.atBats);
    const obp = div(s.hits + s.baseOnBalls + s.hitByPitch,
      s.atBats + s.baseOnBalls + s.hitByPitch + s.sacFlies);
    const slg = div(s.totalBases, s.atBats);
    return {
      pa, avg, obp, slg,
      ops: obp === null || slg === null ? null : obp + slg,
      iso: slg === null ? null : slg - avg,
      woba: div(
        WOBA.bb * ubb + WOBA.hbp * s.hitByPitch + WOBA.single * singles
          + WOBA.double * s.doubles + WOBA.triple * s.triples + WOBA.hr * s.homeRuns,
        s.atBats + ubb + s.sacFlies + s.hitByPitch),
      babip: div(s.hits - s.homeRuns, s.atBats - s.strikeOuts - s.homeRuns + s.sacFlies),
      hrPct: div(s.homeRuns, pa),
      bbPct: div(s.baseOnBalls, pa),
      kPct: div(s.strikeOuts, pa),
      sbPct: div(s.stolenBases, s.stolenBases + s.caughtStealing),
      ...battedBall(a),
    };
  }

  const fipCore = (s) => div(
    13 * s.homeRuns + 3 * (s.baseOnBalls + s.hitBatsmen) - 2 * s.strikeOuts, s.outs / 3);

  function pitching(s, a, fipConstant) {
    const ip = s.outs / 3;
    const bf = s.battersFaced;
    const core = fipCore(s);
    const per9 = (n) => div(n * 9, ip);
    return {
      ip,
      era: per9(s.earnedRuns),
      whip: div(s.hits + s.baseOnBalls, ip),
      fip: core === null || fipConstant == null ? null : core + fipConstant,
      k9: per9(s.strikeOuts),
      bb9: per9(s.baseOnBalls),
      hr9: per9(s.homeRuns),
      kPct: div(s.strikeOuts, bf),
      bbPct: div(s.baseOnBalls, bf),
      kbbPct: div(s.strikeOuts - s.baseOnBalls, bf),
      oppAvg: div(s.hits, s.atBats),
      babip: div(s.hits - s.homeRuns, s.atBats - s.strikeOuts - s.homeRuns + s.sacFlies),
      strikePct: div(s.strikes, s.numberOfPitches),
      ...battedBall(a),
    };
  }

  // The FIP constant puts FIP on the same scale as this league's ERA.
  function fipConstant(leagueLines) {
    if (!leagueLines.length) return null;
    const s = total(leagueLines);
    return (s.earnedRuns * 9) / (s.outs / 3) - fipCore(s);
  }

  // Returns null when there is nothing to summarize.
  function summarize(group, seasonLines, advancedLines, constant) {
    if (!seasonLines.length) return null;
    const s = total(seasonLines);
    const a = total(advancedLines);
    return group === "pitching" ? pitching(s, a, constant) : hitting(s, a);
  }

  Scout.stats = { summarize, fipConstant };
})();
