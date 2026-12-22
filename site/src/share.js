// Serialize only validated series IDs and range presets for the selected chart.
export function shareChart(root, a, b, buttons, years) {
  const message = root.querySelector(".exports span");
  const url = new URL(location.href);
  root.id =
    "rit-" + ([...document.querySelectorAll(".chart")].indexOf(root) + 1);
  if (url.searchParams.get("rit") === root.id) {
    for (const [name, select] of [
      ["a", a],
      ["b", b],
    ]) {
      const v = url.searchParams.get(name);
      if ([...select.options].some((o) => o.value === v)) select.value = v;
    }
    const preset = url.searchParams.get("ar");
    if ([...buttons].some((btn) => btn.dataset.years === preset))
      years = Number(preset);
    requestAnimationFrame(() => root.scrollIntoView({ block: "center" }));
  }
  root.querySelector(".share").onclick = async () => {
    url.searchParams.set("rit", root.id);
    url.searchParams.set("a", a.value);
    url.searchParams.set("b", b.value);
    url.searchParams.set(
      "ar",
      root.querySelector(".ranges [aria-pressed=true]").dataset.years,
    );
    url.hash = root.id;
    try {
      await navigator.clipboard.writeText(url.href);
      message.textContent = "Tengill afritaður";
    } catch {
      message.textContent = url.href;
    }
  };
  root.querySelector(".png").onclick = async () => {
    try {
      await download(root, a, b);
      message.textContent = "Mynd sótt";
    } catch {
      message.textContent = "Ekki tókst að vista mynd.";
    }
  };
  return years;
}
async function download(root, a, b) {
  const selected = [a, b]
    .filter((s) => s.value)
    .map((s) => s.selectedOptions[0]);
  const original = root.querySelector(".plot svg");
  const copy = original.cloneNode(true);
  copy.querySelector(".cursor")?.remove();
  const css = getComputedStyle(root),
    color = (name) => css.getPropertyValue("--" + name).trim();
  const width = original.clientWidth;
  copy.setAttribute("width", width);
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("font-family", "sans-serif");
  copy.setAttribute("font-size", "11");
  copy.setAttribute("fill", color("muted"));
  const xml = copy.outerHTML.replace(/var\(--([a-z]+)\)/g, (_, name) =>
    color(name),
  );
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  await img.decode();
  const canvas = document.createElement("canvas");
  const w = Math.max(580, width + 48);
  canvas.width = w * 2;
  canvas.height = 840;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  ctx.fillStyle = color("paper");
  ctx.fillRect(0, 0, w, 420);
  ctx.fillStyle = color("text");
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(
    root.dataset.brand +
      "   ·   " +
      root.querySelector(".ranges [aria-pressed=true]").textContent.trim(),
    24,
    30,
  );
  ctx.font = "14px sans-serif";
  selected.forEach((o, i) => {
    ctx.fillStyle = color(i ? "accent" : "link");
    ctx.fillRect(24, 48 + i * 22, 18, 3);
    ctx.fillStyle = color("text");
    ctx.fillText(o.text + " · " + o.dataset.unit, 50, 54 + i * 22, w - 74);
  });
  ctx.drawImage(img, (w - width) / 2, 88);
  ctx.font = "12px sans-serif";
  ctx.fillStyle = color("muted");
  ctx.fillText(
    "Heimildir: " +
      [...new Set(selected.map((o) => o.dataset.agency))].join(", ") +
      " · " +
      location.host,
    24,
    398,
    w - 48,
  );
  const link = document.createElement("a");
  link.download = selected.map((o) => o.value).join("-") + ".png";
  link.href = canvas.toDataURL();
  link.click();
}
