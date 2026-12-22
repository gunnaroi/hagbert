"""Central Bank of Iceland (Seðlabanki Íslands) — XML time-series feed.

Feed: https://sedlabanki.is/xmltimeseries/Default.aspx
  ?DagsFra=YYYY-MM-DD&DagsTil=YYYY-MM-DD&TimeSeriesID=<id>&Type=xml   (one series)
  ?...&GroupID=<n>&Type=xml                                          (a whole group)
Plain HTTP, no key. XML shape: Group/TimeSeries[@ID]/TimeSeriesData/Entry(Date, Value),
dates formatted "M/D/YYYY 12:00:00 AM".

Series IDs (verified against apis.is /x/rates, which reads GroupID=1):
  17923 policy rate (7-day term deposits)   55  7-day collateralised lending
  24    overnight lending                    28  current accounts
  22    penalty (dráttar) interest           4064 official EUR mid rate (ISK/EUR)
Note: gagnabanki.is (Power BI embed) holds more rates but needs a browser;
the XML feed is what we harvest nightly.

A series spec carries (under source.):
  series_id: the TimeSeriesID, e.g. "17923"
  start:     first day to request (default 2007-01-01)
"""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from datetime import date

import pandas as pd

from pipelines import core

FEED = "https://sedlabanki.is/xmltimeseries/Default.aspx"


def parse_feed(xml_text: str, series_id: str) -> pd.DataFrame:
    """Parse the XML feed, picking the TimeSeries with the given ID."""
    root = ET.fromstring(xml_text)
    chosen = None
    for ts in root.iter("TimeSeries"):
        if ts.get("ID") == series_id:
            chosen = ts
            break
    if chosen is None:
        ids = [ts.get("ID") for ts in root.iter("TimeSeries")]
        raise ValueError(f"series {series_id!r} not in feed (have IDs {ids[:20]})")
    records = []
    for entry in chosen.iter("Entry"):
        raw_date = (entry.findtext("Date") or "").strip()
        raw_value = (entry.findtext("Value") or "").strip()
        m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4}).*", raw_date)
        if not m or not raw_value:
            raise ValueError(f"series {series_id!r}: invalid entry at {raw_date!r}")
        period = date(int(m.group(3)), int(m.group(1)), int(m.group(2))).isoformat()
        records.append({"period": period, "value": float(raw_value)})
    if not records:
        raise ValueError(f"series {series_id!r}: no entries parsed")
    df = pd.DataFrame(records)
    df["date"] = df["period"]  # daily series: period is the date
    return df.sort_values("period").reset_index(drop=True)[["date", "period", "value"]]


def fetch(spec: dict) -> pd.DataFrame:
    src = spec["source"]
    sid = str(src["series_id"])
    start = src.get("start", "2007-01-01")
    today = date.today().isoformat()
    url = f"{FEED}?DagsFra={start}&DagsTil={today}&TimeSeriesID={sid}&Type=xml"
    xml_text = core.http_get(url, min_interval=0.5).text
    return parse_feed(xml_text, sid)
