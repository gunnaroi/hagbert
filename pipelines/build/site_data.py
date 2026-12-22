"""Build the JSON the site reads.

Writes into site/public/data/ (git-ignored build output):
  site.json            site.config.yaml, verbatim
  index.json           every registered series with its latest value and health
  series/<id>.json     full history of one series

Run before every astro build (make build / make dev / deploy.yml do this).
"""
from __future__ import annotations

import json
from shutil import copyfile

import pandas as pd

from pipelines import core


def annual_change(df: pd.DataFrame) -> list[dict]:
    """Match the same calendar month last year, including when observations are missing."""
    values = dict(zip(df.period, df.value))
    result = []
    for row in df.itertuples():
        base = values.get(f"{int(row.period[:4]) - 1}{row.period[4:]}")
        if base:
            result.append({"date": row.date, "period": row.period,
                           "value": round((row.value / base - 1) * 100, 6)})
    return result


def main() -> None:
    root = core.ROOT
    out = root / "site" / "public" / "data"
    (out / "series").mkdir(parents=True, exist_ok=True)
    # A rebuild may revoke downloads or remove a series. Clear generated CSVs first.
    for previous in (out / "series").glob("*.csv"):
        previous.unlink()
    copyfile(root / core.site_config(root)["brand"]["logo_mark"], out / "mark.svg")
    (out / "site.json").write_text(
        json.dumps(core.site_config(root), ensure_ascii=False, indent=1), encoding="utf-8")

    registry = core.load_registry(root)
    status = core.read_status(root).get("series", {})
    path = root / "data/calendar.json"
    calendar = json.loads(path.read_text()) if path.exists() else {"events": [], "urls": {}}
    calendar["stale"] = status.get("release_calendar", {}).get("status") != "ok"
    (out / "calendar.json").write_text(json.dumps(calendar, ensure_ascii=False), encoding="utf8")
    index = []
    for sid, spec in sorted(registry.items()):
        entry = {
            "id": sid,
            "contribution": bool(spec.get("contribution")),
            "peer": spec.get("peer"),
            "country": spec.get("country"),
            "home": any(p["page"] == "home" for p in spec["pages"]) or sid == "cpi_ex_housing",
            "url": spec["source"]["url"],
            "dataset": spec["source"].get("dataset"),
            "notes": spec.get("notes"),
            "fetched_at": status.get(sid, {}).get("fetched_at"),
            "annual": "yoy" in spec.get("transforms", []),
            "title": spec["title"],
            "short_title": spec.get("short_title"),
            "area": spec.get("area"),
            "unit": spec.get("unit"),
            "frequency": spec.get("frequency"),
            "agency": spec.get("source", {}).get("agency"),
            "licence": spec.get("licence"),
            "downloadable": spec.get("downloadable"),
            "step": bool(spec.get("step")),
            "status": status.get(sid, {}).get("status", "pending"),
        }
        csv = root / "data" / "series" / f"{sid}.csv"
        if csv.exists():
            df = pd.read_csv(csv, dtype={"period": str}, keep_default_na=False)
            entry["rows"] = int(len(df))
            entry["last_period"] = str(df.iloc[-1]["period"])
            entry["last_value"] = float(df.iloc[-1]["value"])
            payload = {"id": sid, "title": spec["title"], "unit": spec.get("unit"),
                       "frequency": spec.get("frequency"),
                       "data": df.to_dict("records")}
            if entry["annual"]:
                payload["annual"] = annual_change(df)
            if entry["downloadable"] and entry["licence"] not in core.SHOW_ONLY_LICENCES:
                copyfile(csv, out / "series" / f"{sid}.csv")
            (out / "series" / f"{sid}.json").write_text(
                json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        else:
            entry["rows"] = 0
        index.append(entry)
    (out / "index.json").write_text(
        json.dumps({"series": index}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"site data: {len(index)} series -> {out}")


if __name__ == "__main__":
    main()
