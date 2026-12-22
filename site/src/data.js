import { readFileSync } from "node:fs";
import config from "../public/data/site.json";
import index from "../public/data/index.json";

export const { site, brand, conventions, credit } = config;
export const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
export const topics = {
  growth: "Hagvöxtur",
  jobs: "Vinnumarkaður",
  inflation: "Verðbólga",
  money: "Vextir",
  fiscal: "Ríkisfjármál",
};
export const routes = {
  growth: "hagvoxtur",
  jobs: "vinnumarkadur",
  inflation: "verdbolga",
  money: "vextir",
  fiscal: "rikisfjarmal",
};
export const shortcuts = {
  growth: ["gdp", "consumption", "domestic_demand", "investment"],
  jobs: ["unemployment", "employment_rate", "wages", "real_wages"],
  inflation: ["cpi_headline", "cpi_ex_housing"],
  money: ["policy_rate", "yield_nominal", "yield_real"],
};
const names = {
  gdp: "Hagvöxtur",
  unemployment: "Atvinnuleysi",
  wages: "Laun",
  cpi_headline: "Verðbólga",
  cpi_ex_housing: "Án húsnæðis",
  policy_rate: "Stýrivextir",
  consumption: "Einkaneysla",
  investment: "Fjárfesting",
  exports: "Útflutningur",
  imports: "Innflutningur",
  participation: "Atvinnuþátttaka",
  real_wages: "Kaupmáttur",
};
export const number = (v, digits = 1) =>
  v
    .toLocaleString("is-IS", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
    .replace("-", "−");
export function dateLabel(p) {
  if (!p) return "Bíður gagna";
  if (/^\d{4}$/.test(p)) return p;
  if (p.includes("Q")) return p.slice(-1) + ". ársfj. " + p.slice(0, 4);
  const d = new Date(p.replace("M", "-") + (p.includes("M") ? "-01" : ""));
  return d.toLocaleDateString("is-IS", {
    year: "numeric",
    month: "short",
    day: p.includes("M") ? undefined : "numeric",
    timeZone: "UTC",
  });
}
export const series = index.series
  .map((x) => {
    const data = x.rows
      ? JSON.parse(readFileSync("public/data/series/" + x.id + ".json", "utf8"))
      : {};
    const points = data.annual ?? data.data ?? [];
    const latest = points.at(-1);
    const name = names[x.id] ?? x.short_title;
    const label =
      {
        cpi_ex_housing: "Verðbólga án húsnæðis",
        wages: "Launavísitala",
        real_wages: "Kaupmáttur launa",
        policy_rate: "Stýrivextir Seðlabankans",
      }[x.id] ?? name;
    const unit =
      x.contribution ||
      x.peer ||
      x.area === "fiscal" ||
      x.id.startsWith("yield_")
        ? x.unit
        : x.annual
          ? "Ársbreyting"
          : x.frequency === "Q"
            ? "Magnbreyting milli ára"
            : x.step
              ? "Árs­vextir"
              : "Árstíðaleiðrétt hlutfall";
    return {
      ...x,
      name,
      label,
      unit,
      points,
      raw: data.data,
      latest,
      value: latest
        ? number(latest.value, x.frequency === "D" ? 2 : 1) +
          (x.contribution ? " pr.st." : "%")
        : "—",
      href: x.rows ? base + "series/" + x.id + "/" : undefined,
    };
  })
  .sort(
    (a, b) =>
      Object.keys(names).indexOf(a.id) - Object.keys(names).indexOf(b.id),
  );
export const byId = Object.fromEntries(series.map((x) => [x.id, x]));
export const fetched = series
  .map((x) => x.fetched_at?.slice(0, 10))
  .filter(Boolean)
  .sort()
  .at(-1);
