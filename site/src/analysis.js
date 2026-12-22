import { byId, conventions, number, dateLabel } from "./data.js";
export const pct = (v, d = 1) => (v == null ? "—" : number(v, d) + "%");
export const signed = (v, d = 1) => (v > 0 ? "+" : "") + number(v, d);
const value = (id) => byId[id]?.latest?.value;
const row = (id, label) => [label || byId[id].label, byId[id].value, id];
const healthy = (...ids) =>
  ids.every(
    (id) =>
      byId[id]?.status === "ok" &&
      byId[id].latest &&
      byId[id].latest.period === byId[ids[0]].latest.period,
  );
const period = (id) => dateLabel(byId[id].latest.period);
function inflation() {
  if (!healthy("cpi_headline", "cpi_ex_housing")) return;
  const points = byId.cpi_headline.raw;
  const recent = points.at(-1),
    prior = points.at(-4);
  if (!prior) return;
  const start = new Date(recent.date);
  start.setUTCMonth(start.getUTCMonth() - 3);
  if (start.toISOString().slice(0, 10) !== prior.date) return;
  const pace = ((recent.value / prior.value) ** 4 - 1) * 100;
  const target = conventions.inflation_target;
  const gap = value("cpi_headline") - target;
  return {
    period: period("cpi_headline"),
    rows: [
      row("cpi_headline", "Verðbólga síðustu 12 mánuði"),
      ["Síðustu 3 mánuðir á ársgrunni", pct(pace), "cpi_headline"],
      row("cpi_ex_housing"),
    ],
    note:
      "Ársverðbólga er " +
      (Math.abs(gap) < 0.05
        ? "við markmið."
        : number(Math.abs(gap)) +
          " prósentustigum " +
          (gap > 0 ? "yfir" : "undir") +
          " markmiði.") +
      " " +
      (Math.abs(pace - target) < Math.abs(gap)
        ? "Verðhækkun síðustu þriggja mánaða á ársgrunni er nær markmiðinu."
        : "Verðbreyting síðustu þriggja mánaða á ársgrunni er jafn langt frá markmiðinu eða fjær."),
    method:
      "Tólf mánaða verðbólga er borin saman við verðbreytingu síðustu þriggja mánaða, endurtekna fjórum sinnum með vaxtavöxtum. Árstíðarsveiflur og útsölur geta haft mikil áhrif á skammtímatöluna. Hún er ekki spá.",
  };
}
function labor() {
  if (!healthy("unemployment", "participation")) return;
  const x = byId.unemployment.latest;
  const lastYear = byId.unemployment.points.find(
    (p) => p.period === String(+x.period.slice(0, 4) - 1) + x.period.slice(4),
  );
  if (!lastYear) return;
  const gap = x.value - lastYear.value;
  return {
    period: period("unemployment"),
    rows: [
      row("unemployment"),
      ["Atvinnuleysi fyrir ári", pct(lastYear.value), "unemployment"],
      row("participation"),
    ],
    note:
      "Atvinnuleysi er " +
      (gap === 0
        ? "óbreytt"
        : number(Math.abs(gap)) +
          " prósentustigum " +
          (gap > 0 ? "meira" : "minna")) +
      " en fyrir ári. Atvinnuþátttaka sýnir hve stór hluti fólks á vinnualdri er á vinnumarkaði.",
    method:
      "Árstíðaleiðrétt atvinnuleysi miðast við vinnuaflið. Atvinnuþátttaka miðast við íbúa á aldrinum 16–74 ára. Fólk sem hættir að leita sér að vinnu getur fallið utan vinnuaflsins. Þess vegna er gagnlegt að skoða bæði hlutföllin.",
  };
}
function demand() {
  if (!healthy("consumption", "investment", "gdp")) return;
  const growth = (id) =>
    value(id) === 0
      ? "stóð í stað"
      : (value(id) > 0 ? "jókst" : "dróst saman") +
        " um " +
        pct(Math.abs(value(id)));
  return {
    period: period("gdp") + " · milli ára",
    rows: [row("consumption"), row("investment"), row("gdp")],
    note:
      "Einkaneysla " +
      growth("consumption") +
      " og fjárfesting " +
      growth("investment") +
      ". Tölurnar sýna þróun eftirspurnar en segja ekki einar og sér hvort hagkerfið sé við framleiðslugetu.",
    method:
      "Hér er magn borið saman við sama ársfjórðung í fyrra. Fjárfesting nær bæði til einkaaðila og hins opinbera. Hagvöxtur ræðst einnig af samneyslu, birgðabreytingum og utanríkisviðskiptum. Ekki má leggja vaxtarhlutföll einstakra liða saman.",
  };
}
function rates() {
  const n = byId.yield_nominal,
    r = byId.yield_real;
  if (!healthy(n.id, r.id)) return;
  const real = new Map(r.points.map((p) => [p.date, p.value]));
  const current = n.latest;
  const prev = n.points.findLast(
    (p) =>
      p.date.slice(0, 4) === String(+current.date.slice(0, 4) - 1) &&
      real.has(p.date),
  );
  if (!prev) return;
  const dn = Math.round(100 * (current.value - prev.value)),
    dr = Math.round(100 * (real.get(current.date) - real.get(prev.date))),
    premium = dn - dr;
  const bp = (v) => signed(v, 0) + " pkt.";
  return {
    title:
      dn > 0
        ? "Hvers vegna hafa langtímavextir hækkað?"
        : dn < 0
          ? "Hvers vegna hafa langtímavextir lækkað?"
          : "Hvers vegna standa langtímavextir í stað?",
    period: dateLabel(prev.date) + " – " + dateLabel(current.date),
    rows: [
      ["Nafnvextir til 10 ára", bp(dn), n.id],
      ["Verðbólguálag", bp(premium)],
      ["Raunvextir til 10 ára", bp(dr), r.id],
    ],
    note:
      (Math.abs(dr) === Math.abs(premium)
        ? "Báðir þættir breyttust jafn mikið."
        : Math.abs(dr) > Math.abs(premium)
          ? "Breyting raunvaxta vó þyngra en breyting verðbólguálags."
          : "Breyting verðbólguálags vó þyngra en breyting raunvaxta.") +
      " Verðbólguálag er munur nafnvaxta og raunvaxta.",
    method:
      "Breytingar frá síðasta sameiginlega viðskiptadegi fyrra árs eru sýndar í punktum. Hundrað punktar jafngilda einu prósentustigi. Seðlabankinn reiknar tíu ára par-vexti óverðtryggðra og verðtryggðra ríkisskuldabréfa. Munurinn getur endurspeglað bæði verðbólguvæntingar og áhættuálag. Sundurliðunin sýnir ekki hvað olli breytingunum.",
  };
}
export const questions = [
  [
    "verdbolga",
    "Er verðbólgan á leið aftur í " + pct(conventions.inflation_target) + "?",
    inflation,
    ["cpi_headline", "cpi_ex_housing"],
  ],
  [
    "vinna",
    "Er vinnumarkaðurinn að veikjast?",
    labor,
    ["unemployment", "participation"],
  ],
  [
    "eftirspurn",
    "Er eftirspurn of mikil eða of lítil?",
    demand,
    ["consumption", "investment"],
  ],
  [
    "vextir",
    "Hvað skýrir þróun langtímavaxta?",
    rates,
    ["yield_nominal", "yield_real"],
  ],
].map(([id, title, fn, pair]) => ({ id, title, pair, ...fn() }));
