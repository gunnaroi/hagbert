"""Annual Eurostat peer indicators. Cache a single multi-country request per measure."""
import pandas as pd

from pipelines import core

BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
PEERS = ["IS", "NO", "SE", "FI", "DK", "EU27_2020"]


def _query(dataset, filters):
    params = {"geo": PEERS, "freq": "A", "sinceTimePeriod": "2010", **filters}
    return core.http_get(BASE + dataset, params=params, min_interval=0.5, timeout=60).json()


def parse(payload, country, filters):
    """Map JSON-stat positions by dimension code, preserving sparse values and flags."""
    ids = payload["id"]
    required = {**filters, "freq": "A", "geo": country}
    if set(ids) != set(required) | {"time"} or len(ids) != len(payload["size"]):
        raise ValueError("Unexpected Eurostat dimensions")
    categories = {key: payload["dimension"][key]["category"]["index"] for key in ids}
    rows = []
    for year in categories["time"]:
        pos = 0
        for key, size in zip(ids, payload["size"]):
            code = year if key == "time" else required[key]
            pos = pos * size + categories[key][code]
        value = payload["value"].get(str(pos))
        if value is None:
            continue
        rows.append({"date": year + "-01-01", "period": year, "value": float(value),
                     "flag": payload.get("status", {}).get(str(pos), "")})
    if not rows:
        raise ValueError(f"No observations for {country}")
    return pd.DataFrame(rows).sort_values("period").reset_index(drop=True)


def fetch(spec):
    source = spec["source"]
    filters = source["filters"]
    data = _query(source["dataset"], filters)
    return parse(data, source["geo"], filters)
