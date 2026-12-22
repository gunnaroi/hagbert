import {
  alignedRates,
  between,
  format,
  purchasingPower,
  trend,
} from "./tools.js";
export function init(root) {
  const el = (id) => root.querySelector("#" + id);
  const store = new Map();
  async function load(id) {
    if (!store.has(id))
      store.set(
        id,
        fetch(root.dataset.base + "data/series/" + id + ".json")
          .then(async (res) => {
            if (!res.ok) throw Error();
            return (await res.json()).data;
          })
          .catch((e) => {
            store.delete(id);
            throw e;
          }),
      );
    return store.get(id);
  }
  function display(section, labels = [], text = "") {
    const target = el(section).querySelector(".answer");
    target.replaceChildren();
    if (labels.length) {
      const box = document.createElement("div");
      box.className = "summary";
      for (const [label, value] of labels) {
        const block = document.createElement("div"),
          v = document.createElement("strong"),
          l = document.createElement("span");
        v.textContent = value;
        l.textContent = label;
        block.append(v, l);
        box.append(block);
      }
      target.append(box);
    }
    target.append(text);
  }
  const failed = (section) =>
    display(section, [], "Ekki tókst að sækja frumgögn. Reyndu aftur.");
  const day = (d) => d.split("-").reverse().join(".");
  let request = 0;
  async function rates(reset = false) {
    const version = ++request;
    const suffix = el("term").value === "10" ? "" : "_" + el("term").value;
    const [a, b] = await Promise.all(
      ["nominal", "real"].map((kind) => load("yield_" + kind + suffix)),
    );
    if (version !== request) return;
    const data = alignedRates(a, b),
      dates = Object.keys(data);
    const first = el("start"),
      last = el("end");
    for (const input of [first, last]) {
      input.min = dates[0];
      input.max = dates.at(-1);
    }
    if (reset) {
      last.value = dates.at(-1);
      first.value =
        dates.findLast((d) => d.slice(0, 4) < last.value.slice(0, 4)) ||
        dates[0];
    }
    const result =
      first.value && last.value && between(data, first.value, last.value);
    if (!result)
      return display(
        "sundurlidun",
        [],
        "Veldu tímabil með a.m.k. tveimur sameiginlegum viðskiptadögum.",
      );
    display(
      "sundurlidun",
      ["Nafnvextir", "Raunvextir", "Verðbólguálag"].map((l, i) => [
        l,
        format(result.parts[i], 0, true) + " pkt.",
      ]),
      day(result.first) + " – " + day(result.last),
    );
  }
  const recalc = (reset) => rates(reset).catch(() => failed("sundurlidun"));
  el("sundurlidun").onchange = () => recalc(false);
  el("ytd").onclick = () => recalc(true);
  recalc(true);
  const indexed = async (id) =>
    Object.fromEntries((await load(id)).map((p) => [p.period, p.value]));
  indexed("cpi_headline")
    .then((data) => {
      const power = () => {
        const [first, last] = [
          ...el("kaupmattur").querySelectorAll("select"),
        ].map((s) => s.value);
        const amount = el("amount");
        const result =
          amount.validity.valid &&
          first < last &&
          purchasingPower(amount.valueAsNumber, data[first], data[last]);
        if (!result)
          return display(
            "kaupmattur",
            [],
            "Sláðu inn jákvæða fjárhæð í heilum krónum og veldu lokamánuð eftir upphafsmánuð.",
          );
        display("kaupmattur", [
          [
            "Sama karfa í lok tímabils",
            Math.round(result.equivalent).toLocaleString("de-DE") + " kr.",
          ],
          ["Verðbreyting", format(result.prices, 2, true) + "%"],
          ["Breyting kaupmáttar", format(result.power, 2, true) + "%"],
        ]);
      };
      el("kaupmattur").oninput = power;
      power();
    })
    .catch(() => failed("kaupmattur"));
  let selected;
  async function baseline() {
    const id = el("metric").value;
    selected = id;
    const values = await indexed(id);
    if (selected !== id) return;
    const keys = Object.keys(values),
      latest = keys.pop();
    el("source").href = root.dataset.base + "series/" + id + "/";
    for (const key of ["from", "to"]) {
      const s = el(key),
        old = s.value;
      s.replaceChildren(...keys.map((m) => new Option(m.replace("M", "-"), m)));
      s.value = keys.includes(old)
        ? old
        : key === "from"
          ? "2014M12"
          : "2019M12";
    }
    const update = () => {
      const result = trend(values, el("from").value, el("to").value, latest);
      if (!result)
        return display("leitni", [], "Veldu lokamánuð eftir upphafsmánuð.");
      display(
        "leitni",
        [
          ["Árlegur meðalvöxtur", format(result.annual, 2) + "%"],
          ["Vísitala samkvæmt leitni", format(result.estimate)],
          ["Mæld vísitala", format(values[latest])],
          ["Frávik frá leitni", format(result.gap, 2, true) + "%"],
        ],
        "Samanburðarmánuður: " + latest.replace("M", "-"),
      );
    };
    el("from").onchange = el("to").onchange = update;
    update();
  }
  el("metric").onchange = () => baseline().catch(() => failed("leitni"));
  el("metric").onchange();
}
