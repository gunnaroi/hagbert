import { shareChart } from "./share.js";
const cache = new Map();
const formatted = (n) =>
  Number(n.toFixed(2)).toString().replace(".", ",").replace("-", "−");
const months = [
  "jan.",
  "feb.",
  "mars",
  "apr.",
  "maí",
  "júní",
  "júlí",
  "ágú.",
  "sep.",
  "okt.",
  "nóv.",
  "des.",
];
const monthYear = (d) => months[d.getUTCMonth()] + " " + d.getUTCFullYear();
function date(r) {
  if (r.period.length === 4) return r.period;
  if (r.period.includes("Q"))
    return r.period.replace(/(\d+)Q(\d)/, "$2. ársfj. $1");
  const d = new Date(r.date);
  return (r.period.includes("M") ? "" : d.getUTCDate() + ". ") + monthYear(d);
}
async function points(url) {
  if (!cache.has(url))
    cache.set(
      url,
      fetch(url)
        .then(async (r) => {
          if (!r.ok) throw Error(r.status);
          const payload = await r.json();
          return (payload.annual ?? payload.data).map((r) => ({
            ...r,
            t: Date.parse(r.date),
          }));
        })
        .catch((e) => {
          cache.delete(url);
          throw e;
        }),
    );
  return cache.get(url);
}
export function startChart(root) {
  const [a, b] = root.querySelectorAll("select"),
    plot = root.querySelector(".plot");
  const svg = plot.querySelector("svg"),
    tip = plot.querySelector("output"),
    units = root.querySelector(".units");
  const fmt = (n) => formatted(n) + root.dataset.suffix;
  const buttons = root.querySelectorAll(".ranges button");
  const png = root.querySelector(".png");
  let years = Number(root.dataset.years),
    version = 0;
  a.value = root.dataset.first;
  if (!a.value) a.selectedIndex = 0;
  b.value = root.dataset.second;
  years = shareChart(root, a, b, buttons, years);
  buttons.forEach((btn) =>
    btn.setAttribute("aria-pressed", String(+btn.dataset.years === years)),
  );
  const draw = async () => {
    png.disabled = true;
    root.querySelector(".exports span").textContent = "";
    const run = ++version;
    tip.hidden = true;
    if (a.value === b.value) b.value = "";
    for (const o of b.options) o.disabled = o.value === a.value;
    const selected = [a, b]
      .filter((s) => s.value)
      .map((s) => s.selectedOptions[0]);
    let all;
    try {
      all = await Promise.all(
        selected.map((o) =>
          points(root.dataset.base + "data/series/" + o.value + ".json"),
        ),
      );
    } catch {
      if (run === version) {
        plot.onpointermove = plot.onkeydown = null;
        svg.replaceChildren();
        units.textContent = "Ekki tókst að sækja gögn.";
      }
      return;
    }
    if (run !== version) return;
    units.textContent = selected
      .map((o) => o.text + " · " + o.dataset.unit.toLowerCase())
      .join("    /    ");
    const end = Math.max(...all.map((d) => d.at(-1).t));
    const from = new Date(end);
    from.setUTCFullYear(from.getUTCFullYear() - years);
    const start = years ? +from : Math.min(...all.map((d) => d[0].t));
    const data = all.map((d) => d.filter((r) => r.t >= start));
    const values = data.flat().map((r) => r.value);
    const low = Math.min(...values),
      high = Math.max(...values);
    const step =
      [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 3, 4, 5, 10, 20, 25, 50, 100, 200].find(
        (n) => n >= (high - low) / 5,
      ) || 500;
    const lo = Math.floor(low / step) * step,
      hi = Math.max(lo + step, Math.ceil(high / step) * step);
    const w = plot.clientWidth - 12,
      axis = root.dataset.suffix === "%" ? 49 : 74,
      x = (t) => axis + ((t - start) / (end - start || 1)) * (w - axis),
      y = (n) => 245 - ((n - lo) / (hi - lo)) * 226;
    let html = "";
    for (let i = lo; i <= hi + 1e-8; i += step) {
      html +=
        '<path stroke="var(--border)" d="M' +
        axis +
        " " +
        y(i) +
        "H" +
        w +
        '"/><text x="' +
        (axis - 7) +
        '" y="' +
        (y(i) + 4) +
        '" text-anchor="end">' +
        fmt(Math.abs(i) < 1e-8 ? 0 : i) +
        "</text>";
    }
    const annual = selected.every((_, j) => all[j][0].period.length === 4);
    const ticks =
      annual && years ? Math.min(years + 1, w < 500 ? 3 : 6) : w < 500 ? 3 : 6;
    for (let i = 0; i < ticks; i++) {
      const t = start + (i / (ticks - 1)) * (end - start),
        d = new Date(t);
      const label = annual
        ? Math.round(
            new Date(start).getUTCFullYear() +
              ((new Date(end).getUTCFullYear() -
                new Date(start).getUTCFullYear()) *
                i) /
                (ticks - 1),
          )
        : years && years < 5
          ? monthYear(d)
          : d.getUTCFullYear();
      html +=
        '<text x="' +
        x(t) +
        '" y="270" text-anchor="' +
        (i === 0 ? "start" : i === ticks - 1 ? "end" : "middle") +
        '">' +
        label +
        "</text>";
    }
    data.forEach((rows, j) => {
      const path = rows
        .map(
          (r, i) =>
            (i &&
            r.t - rows[i - 1].t <
              (r.period.length === 10
                ? 10
                : r.period.length === 4
                  ? 370
                  : r.period.includes("Q")
                    ? 96
                    : 35) *
                86400000
              ? selected[j].dataset.step === "true"
                ? "H" + x(r.t) + "V"
                : "L" + x(r.t) + " "
              : "M" + x(r.t) + " ") + y(r.value),
        )
        .join("");
      html +=
        '<path d="' +
        path +
        '" stroke="var(--' +
        (j ? "accent" : "link") +
        ')" stroke-width="2.3" fill="none" stroke-linejoin="round"/>';
    });
    svg.innerHTML =
      html +
      '<path class="cursor" stroke="var(--muted)" stroke-dasharray="4 3"/>';
    png.disabled = false;
    const dates = [...new Set(data.flat().map((r) => r.t))].sort(
      (a, b) => a - b,
    );
    let pos = dates.length - 1;
    function show(t) {
      const left = x(t);
      svg.querySelector(".cursor").setAttribute("d", "M" + left + " 16V245");
      tip.textContent = data
        .map((rows, j) => {
          const r = rows.findLast((p) => p.t <= t);
          return (
            selected[j].text +
            ": " +
            (r ? fmt(r.value) + " (" + date(r) + ")" : "—")
          );
        })
        .join("\n");
      tip.hidden = false;
      tip.style.left =
        Math.max(0, Math.min(left + 9, w - tip.offsetWidth)) + "px";
    }
    plot.onpointermove = (e) => {
      const px = e.clientX - plot.getBoundingClientRect().left;
      pos = dates.findIndex((t) => x(t) >= px);
      if (pos < 0) pos = dates.length - 1;
      if (pos > 0 && px - x(dates[pos - 1]) < x(dates[pos]) - px) pos--;
      show(dates[pos]);
    };
    plot.onkeydown = (e) => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      pos = Math.min(
        dates.length - 1,
        Math.max(0, pos + (e.key === "ArrowLeft" ? -1 : 1)),
      );
      show(dates[pos]);
    };
    plot.onblur = plot.onpointerleave = () => {
      tip.hidden = true;
      svg.querySelector(".cursor")?.removeAttribute("d");
    };
  };
  a.onchange = b.onchange = draw;

  buttons.forEach(
    (btn) =>
      (btn.onclick = () => {
        years = Number(btn.dataset.years);
        buttons.forEach((el) =>
          el.setAttribute("aria-pressed", String(el === btn)),
        );
        draw();
      }),
  );
  new ResizeObserver(draw).observe(plot);
}
