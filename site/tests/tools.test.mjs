import assert from "node:assert/strict";
import test from "node:test";
import {
  contractions, cycleLabels,
  rateDelta,
  shifted,
  change,
  between,
  alignedRates,
  purchasingPower,
  trend,
  quarters,
} from "../src/tools.js";
test("calendar lags cross year boundaries", () => {
  assert.equal(shifted("2026M02", -3), "2025M11");
  assert.equal(shifted("2026Q1", -4), "2025Q1");
});
test("a missing base is not replaced by another month", () => {
  const values = { 2025: 10, "2025M09": 100, "2025M12": 101 };
  assert.equal(change(values, "2025M12", 1), null);
  assert.ok(Math.abs(change(values, "2025M12", 3, true) - 4.060401) < 1e-6);
});
test("yields use shared dates inside the requested interval", () => {
  const rates = alignedRates(
    [
      { date: "a", value: 3 },
      { date: "b", value: 4 },
      { date: "d", value: 4.5 },
    ],
    [
      { date: "b", value: 2 },
      { date: "d", value: 1.75 },
    ],
  );
  assert.deepEqual(between(rates, "a", "e"), {
    first: "b",
    last: "d",
    parts: [50, -25, 75],
  });
  assert.equal(between(rates, "a", "c"), null);
});
test("price growth and purchasing power are reciprocal", () => {
  assert.deepEqual(purchasingPower(100, 100, 200), {
    equivalent: 200,
    prices: 100,
    power: -50,
  });
  assert.equal(purchasingPower(-1, 100, 200), null);
});
test("trend compounds over whole and partial years", () => {
  const v = { "2020M01": 100, "2021M01": 121, "2021M07": 133.1 };
  assert.ok(Math.abs(trend(v, "2020M01", "2021M01", "2021M07").gap) < 1e-8);
  assert.equal(trend(v, "2021M01", "2021M01", "2021M07"), null);
});
test("quadrant averages exactly three months of annual changes", () => {
  const output = quarters(
    [
      { period: "2026Q1", value: 3 },
      { period: "2026Q2", value: 1 },
    ],
    [1, 2, 3, 4].map((n) => ({ period: "2026M0" + n, value: n })),
  );
  assert.deepEqual(output, [{ period: "2026Q1", x: 3, y: 2 }]);
});

test("rate differences compare calendar periods, including negative growth", () => {
  const rows = [{period:"2025Q3",value:2},{period:"2025Q4",value:-2.5},{period:"2026Q3",value:-4.2}];
  assert.equal(rateDelta(rows).text, "−6,2");
  assert.equal(rateDelta(rows,true).text, "−1,7");
  assert.equal(rateDelta(rows.slice(1)), null);
  assert.equal(rateDelta([{period:"2025M12",value:3.04},{period:"2026M12",value:3}]).text, "0,0");
});
test("policy rates use the last effective date at the cutoff", () => {
  const rows = [{period:"2025-12-19",value:7},{period:"2025-12-30",value:7.25},{period:"2026-12-21",value:8}];
  assert.equal(rateDelta(rows).text, "+1,00");
  assert.equal(rateDelta(rows,true).text, "+0,75");
});

test("contractions end at zero or missing quarters, including across years", () => {
  const rows = ["2023Q4","2024Q1","2024Q2","2024Q3","2025Q1"].map((period,i) =>
    ({period,value: i===2 ? 0 : -1}));
  assert.deepEqual(contractions(rows), [[rows[4]], [rows[3]], rows.slice(0,2)]);
});
test("overlapping quarters receive separate labels outside the point cluster", () => {
  const labels = cycleLabels(Array.from({length:8},()=>({x:214,y:154})));
  for (const [i,a] of labels.entries()) {
    assert(Math.abs(a.x-214)>=38 || Math.abs(a.y-154)>=18);
    for (const b of labels.slice(i+1))
      assert(Math.abs(a.x-b.x)>=59 || Math.abs(a.y-b.y)>=20);
  }
});
