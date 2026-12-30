// Small chart kit. Draws one series at a time as SVG text; knows nothing about baseball.
(function () {
  const PAD = { top: 10, right: 12, bottom: 22, left: 40 };

  // Round tick values that cover the range, about four of them.
  function ticks(min, max, whole) {
    const raw = (max - min || 1) / 3;
    const mag = 10 ** Math.floor(Math.log10(raw));
    let step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw - 1e-12);
    if (whole) step = Math.max(1, Math.ceil(step));
    const first = Math.floor(min / step + 1e-9);
    const last = Math.max(first + 1, Math.ceil(max / step - 1e-9));
    return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
  }

  const n = (v) => v.toFixed(1);

  // Label the first game of each month, skipping any that would collide.
  function monthMarks(dates, x) {
    let lastX = -Infinity;
    let month = "";
    return dates.map((d, i) => {
      if (d.slice(0, 7) === month) return "";
      month = d.slice(0, 7);
      if (x(i) - lastX < 34) return "";
      lastX = x(i);
      const name = new Date(`${d}T00:00:00`).toLocaleDateString("en-US", { month: "short" });
      return `<text x="${n(x(i))}" y="100%" dy="-5" text-anchor="${i ? "middle" : "start"}">${name}</text>`;
    }).join("");
  }

  // spec: { type: "line" | "bar", values, dates, format, label, reference }
  function draw(spec, width, height) {
    const { values, dates, format, reference } = spec;
    const bar = spec.type === "bar";
    const known = [...values, reference].filter(Number.isFinite);
    const top = Math.max(...known);
    const marks = ticks(bar ? 0 : Math.min(...known), bar ? Math.max(top, 1) : top, bar);
    const lo = marks[0];
    const hi = marks[marks.length - 1];
    const w = width - PAD.left - PAD.right;
    const h = height - PAD.top - PAD.bottom;
    const slot = w / values.length;
    const x = bar || values.length === 1
      ? (i) => PAD.left + slot * (i + 0.5)
      : (i) => PAD.left + (w * i) / (values.length - 1);
    const y = (v) => PAD.top + h * (1 - (v - lo) / (hi - lo));

    const grid = marks.map((t) => `<line class="grid" x1="${PAD.left}" x2="${width - PAD.right}" y1="${n(y(t))}" y2="${n(y(t))}"/>
      <text x="${PAD.left - 6}" y="${n(y(t))}" dy="4" text-anchor="end">${format(t)}</text>`).join("");

    let shape;
    if (bar) {
      const bw = Math.min(24, slot - Math.min(2, slot * 0.3));
      const r = Math.min(4, bw / 2);
      shape = values.map((v, i) => {
        if (!v) return "";
        const left = x(i) - bw / 2;
        return `<path class="bar-mark" d="M${n(left)} ${n(y(0))}V${n(y(v) + r)}q0 ${-r} ${r} ${-r}h${n(bw - 2 * r)}q${r} 0 ${r} ${r}V${n(y(0))}z"/>`;
      }).join("");
    } else {
      // Lift the pen over missing values instead of drawing through them.
      let pen = "M";
      const d = values.map((v, i) => {
        if (!Number.isFinite(v)) { pen = "M"; return ""; }
        const point = `${pen}${n(x(i))} ${n(y(v))}`;
        pen = "L";
        return point;
      }).join("");
      const end = values.findLastIndex(Number.isFinite);
      shape = `<path class="line-mark" d="${d}"/>
        ${end < 0 ? "" : `<circle class="dot" cx="${n(x(end))}" cy="${n(y(values[end]))}" r="4"/>`}`;
    }
    const ref = Number.isFinite(reference)
      ? `<line class="ref" x1="${PAD.left}" x2="${width - PAD.right}" y1="${n(y(reference))}" y2="${n(y(reference))}"/>` : "";

    return {
      x, y,
      svg: `<svg width="100%" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
        ${grid}${ref}${shape}${monthMarks(dates, x)}
        <g class="cursor" visibility="hidden"><line y1="${PAD.top}" y2="${PAD.top + h}"/>${bar ? "" : '<circle class="dot" r="5"/>'}</g></svg>`,
    };
  }

  // Puts a chart in an element, keeps it sized to its box, and adds the hover and arrow-key readout.
  // spec.tip(i) returns the readout as HTML. Returns a function that stops the resizing.
  function mount(el, spec, height) {
    el.classList.add("plot");
    el.tabIndex = 0;
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", `${spec.label}. Use the left and right arrow keys to read each game.`);
    let chart;
    let at = -1;

    function hide() {
      at = -1;
      el.querySelector(".tip").hidden = true;
      el.querySelector(".cursor").setAttribute("visibility", "hidden");
    }
    function show(i) {
      at = i;
      const px = chart.x(i);
      const cursor = el.querySelector(".cursor");
      const line = cursor.querySelector("line");
      line.setAttribute("x1", px);
      line.setAttribute("x2", px);
      const dot = cursor.querySelector("circle");
      if (dot) {
        const ok = Number.isFinite(spec.values[i]);
        dot.style.display = ok ? "" : "none";
        if (ok) { dot.setAttribute("cx", px); dot.setAttribute("cy", chart.y(spec.values[i])); }
      }
      cursor.setAttribute("visibility", "visible");
      const tip = el.querySelector(".tip");
      tip.innerHTML = spec.tip(i);
      tip.hidden = false;
      const room = el.clientWidth - tip.offsetWidth;
      const side = px + 12 > room ? px - tip.offsetWidth - 12 : px + 12;
      tip.style.left = `${Math.max(0, Math.min(side, room))}px`;
    }
    function render() {
      if (!el.clientWidth) return;
      chart = draw(spec, el.clientWidth, height);
      el.innerHTML = `${chart.svg}<div class="tip" role="status" hidden></div>`;
      at = -1;
    }

    // Assigned, not added, so mounting again replaces the old handlers.
    el.onpointermove = el.onpointerdown = (e) => {
      const px = e.clientX - el.getBoundingClientRect().left;
      let best = 0;
      spec.values.forEach((_, i) => {
        if (Math.abs(chart.x(i) - px) < Math.abs(chart.x(best) - px)) best = i;
      });
      if (best !== at) show(best);
    };
    el.onpointerleave = el.onblur = hide;
    el.onkeydown = (e) => {
      const last = spec.values.length - 1;
      const next = {
        ArrowLeft: at < 0 ? last : Math.max(0, at - 1),
        ArrowRight: at < 0 ? 0 : Math.min(last, at + 1),
        Home: 0, End: last,
      }[e.key];
      if (e.key === "Escape") hide();
      if (next === undefined) return;
      e.preventDefault();
      show(next);
    };

    render();
    let width = el.clientWidth;
    const watcher = new ResizeObserver(() => {
      if (el.clientWidth !== width) { width = el.clientWidth; render(); }
    });
    watcher.observe(el);
    return () => watcher.disconnect();
  }

  Scout.charts = { draw, mount };
})();
