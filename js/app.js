// Ties it together: loading, search, and which page is showing.
(function () {
  const { config, api, report, trends, home } = Scout;
  const view = document.getElementById("view");
  const input = document.getElementById("search");
  const list = document.getElementById("results");
  let data = null;
  let matches = [];
  let active = -1;

  // Pages by address: #player/123 is the report, #player/123/trends the trends page
  // (#player/123/trends/10 opens it on a 10-game window). Anything else is the home page.
  // load (optional) fetches what the page needs; mount (optional) runs once it is showing
  // and returns a clean-up function.
  const PAGES = {
    report: {
      title: "scouting report",
      render: (player) => report.render(player, data.league),
    },
    trends: {
      title: "trends",
      load: api.loadGameLog,
      render: trends.render,
      mount: trends.mount,
    },
  };

  let cleanUp = null;
  let visit = 0;

  function showError() {
    view.innerHTML = `<div class="message"><p>Couldn't load data from MLB. Check your internet connection and try again.</p>
      <button type="button" data-retry>Try again</button></div>`;
  }

  async function route() {
    if (!data) return;
    const current = ++visit;
    cleanUp?.();
    cleanUp = null;
    const [, id, name = "report", option] = location.hash.match(/^#player\/(\d+)(?:\/(\w+))?(?:\/(\w+))?$/) ?? [];
    const player = data.players.find((p) => p.id === Number(id));
    const page = Object.hasOwn(PAGES, name) ? PAGES[name] : null;
    scrollTo(0, 0);
    if (!player || !page) {
      view.innerHTML = home.render(data.players);
      cleanUp = home.mount(view, data.players);
      document.title = "Reading Fightin Phils scouting reports";
      return;
    }
    document.title = `${player.name} ${page.title}`;
    let extra;
    if (page.load) {
      view.innerHTML = '<p class="message">Loading games…</p>';
      try {
        extra = await page.load(player);
      } catch (err) {
        console.error(err);
        if (current === visit) showError();
        return;
      }
      if (current !== visit) return; // they moved on while this was loading
    }
    view.innerHTML = page.render(player, extra);
    cleanUp = page.mount?.(view, player, extra, option) ?? null;
    view.querySelector("h1").focus({ preventScroll: true });
  }

  // Ignore accents, case and punctuation so "Jose" finds "José".
  const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f.'’]/g, "").replace(/-/g, " ").toLowerCase();

  function closeList() {
    list.hidden = true;
    active = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function drawList() {
    const words = plain(input.value).split(/\s+/).filter(Boolean);
    if (!words.length) return closeList();
    matches = data.players.filter((p) => {
      const parts = plain(p.name).split(" ");
      return words.every((w) => parts.some((part) => part.startsWith(w)));
    }).slice(0, 8);
    active = matches.length ? 0 : -1;
    list.innerHTML = matches.length
      ? matches.map((p, i) => `<li role="option" id="opt-${i}" data-i="${i}">${report.esc(p.name)} <span>${report.esc(p.position)}</span></li>`).join("")
      : '<li class="none">No player by that name on this roster</li>';
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    highlight();
  }

  function highlight() {
    [...list.querySelectorAll("[role=option]")].forEach((li, i) =>
      li.setAttribute("aria-selected", String(i === active)));
    if (active >= 0) input.setAttribute("aria-activedescendant", `opt-${active}`);
    else input.removeAttribute("aria-activedescendant");
  }

  function choose(player) {
    if (!player) return;
    input.value = "";
    closeList();
    const hash = `#player/${player.id}`;
    if (location.hash === hash) route();
    else location.hash = hash;
  }

  input.addEventListener("input", drawList);
  input.addEventListener("focus", drawList);
  input.addEventListener("blur", closeList);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return closeList();
    if (list.hidden || !matches.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
      highlight();
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(matches[active]);
    }
  });
  list.addEventListener("mousedown", (e) => {
    e.preventDefault(); // keep focus so the list isn't closed before the click lands
    const li = e.target.closest("[data-i]");
    if (li) choose(matches[Number(li.dataset.i)]);
  });
  view.addEventListener("click", (e) => {
    if (e.target.closest("[data-print]")) print();
    if (e.target.closest("[data-retry]")) data ? route() : load();
  });
  addEventListener("hashchange", route);

  async function load() {
    view.innerHTML = '<p class="message">Loading the roster…</p>';
    try {
      data = await api.loadTeam();
    } catch (err) {
      console.error(err);
      showError();
      return;
    }
    input.disabled = false;
    route();
  }

  document.getElementById("season-label").textContent = config.season;
  load();
})();
