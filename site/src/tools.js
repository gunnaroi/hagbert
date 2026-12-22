// Calendar matching avoids shifting a comparison when an observation is missing.
export function shifted(period, steps) {
  const match = /^(\d{4})(M|Q)(\d+)$/.exec(period);
  if (!match) throw new Error("Expected a month or quarter");
  const frequency = match[2] === "M" ? 12 : 4;
  const index = Number(match[1]) * frequency + Number(match[3]) - 1 + steps;
  return (
    Math.floor(index / frequency) +
    match[2] +
    String((index % frequency) + 1).padStart(frequency === 12 ? 2 : 1, "0")
  );
}
export function change(index, period, months, annual = false) {
  const before = index[shifted(period, -months)],
    after = index[period];
  if (!(before > 0 && after > 0)) return null;
  return ((after / before) ** (annual ? 12 / months : 1) - 1) * 100;
}
export function decompose(start, end) {
  const nominal = Math.round((end[0] - start[0]) * 100);
  const real = Math.round((end[1] - start[1]) * 100);
  return [nominal, real, nominal - real];
}
export function alignedRates(nominal, real) {
  const paired = new Map(real.map((r) => [r.date, r.value]));
  return Object.fromEntries(
    nominal
      .filter((r) => paired.has(r.date))
      .map((r) => [r.date, [r.value, paired.get(r.date)]]),
  );
}
export function between(data, from, to) {
  if (from >= to) return null;
  const dates = Object.keys(data)
    .filter((d) => d >= from && d <= to)
    .sort();
  if (dates.length < 2) return null;
  const first = dates[0],
    last = dates.at(-1);
  return { first, last, parts: decompose(data[first], data[last]) };
}
export function format(n, places = 1, signed = false) {
  if (n == null || !Number.isFinite(n)) return "—";
  const rounded = Number(n.toFixed(places));
  return (
    (signed && rounded > 0 ? "+" : "") +
    rounded.toFixed(places).replace(".", ",").replace("-", "−")
  );
}

export function purchasingPower(amount, first, last) {
  if (!Number.isFinite(amount) || amount <= 0 || !(first > 0 && last > 0))
    return null;
  return {
    equivalent: (amount * last) / first,
    prices: 100 * (last / first - 1),
    power: 100 * (first / last - 1),
  };
}
export function trend(values, from, to, observed) {
  const months = (p) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5));
  const span = months(to) - months(from);
  if (
    span <= 0 ||
    observed <= to ||
    ![from, to, observed].every((p) => values[p] > 0)
  )
    return null;
  const rate = (values[to] / values[from]) ** (12 / span);
  const estimate = values[to] * rate ** ((months(observed) - months(to)) / 12);
  return {
    annual: 100 * (rate - 1),
    estimate,
    gap: 100 * (values[observed] / estimate - 1),
  };
}

// Arithmetic mean of the three monthly year-on-year rates for a complete quarter.
export function quarters(activity, prices) {
  const byMonth = new Map(prices.map((p) => [p.period, p.value]));
  return activity.flatMap((p) => {
    const [year, q] = p.period.split("Q");
    const months = [2, 1, 0].map((offset) =>
      byMonth.get(year + "M" + String(+q * 3 - offset).padStart(2, "0")),
    );
    if (!months.every(Number.isFinite)) return [];
    return [
      {
        period: p.period,
        x: p.value,
        y: months.reduce((a, b) => a + b, 0) / 3,
      },
    ];
  });
}

// Compare the displayed rates, including annual growth rates, in percentage points.
export function rateDelta(points, ytd = false) {
  const end = points.at(-1);
  if (!end) return null;
  const year = Number(end.period.slice(0, 4)) - 1;
  const daily = end.period[4] === "-";
  const suffix = ytd
    ? daily ? "-12-31" : end.period[4] === "Q" ? "Q4" : "M12"
    : end.period.slice(4);
  const target = year + suffix;
  // A policy rate remains in effect over weekends and holidays.
  const start = points.findLast((p) =>
    daily ? p.period <= target : p.period === target,
  );
  if (!start) return null;
  const places = daily ? 2 : 1;
  const delta = Number((end.value - start.value).toFixed(places)) || 0;
  return { period: start.period, value: delta, text: format(delta, places, true) };
}

// Place the newest label first. Keep the outer bands free for quadrant titles.
export function cycleLabels(points) {
  const labels = [];
  for (const point of points.slice().reverse()) {
    let best, score = Infinity;
    for (let y = 79; y <= 229; y += 3) {
      for (let x = 70; x <= 358; x += 4) {
        // Prefer a label on the same side of both reference lines.
        const across = (x-214)*(point.x-214) < 0 || (y-154)*(point.y-154) < 0;
        const distance = (x-point.x)**2 + (y-point.y)**2 + (across ? 1800 : 0);
        if (distance >= score) continue;
        if (points.some(p => Math.abs(p.x-x) < 38 && Math.abs(p.y-y) < 18)) continue;
        if (labels.some(p => Math.abs(p.x-x) < 59 && Math.abs(p.y-y) < 20)) continue;
        best = { x, y, point };
        score = distance;
      }
    }
    labels.push(best);
  }
  return labels;
}

export function contractions(rows) {
  const runs = [];
  for (const row of rows) {
    if (!(row.value < 0)) continue;
    const prior = runs.at(-1)?.at(-1);
    if (!prior || shifted(prior.period, 1) !== row.period) runs.push([]);
    runs.at(-1).push(row);
  }
  return runs.reverse();
}
