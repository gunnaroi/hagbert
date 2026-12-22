import pandas as pd

from pipelines.sources import hagstofa


def test_period_to_date():
    assert hagstofa.period_to_date("2026M10") == "2026-10-01"
    assert hagstofa.period_to_date("2026Q3") == "2026-07-01"
    assert hagstofa.period_to_date("2026H2") == "2026-07-01"
    assert hagstofa.period_to_date("2026") == "2026-01-01"


def _payload():
    # dims: Month (2), Index (2); values in row-major order over [Month, Index]
    return {
        "version": "2.0", "class": "dataset",
        "id": ["Month", "Index"], "size": [2, 2],
        "dimension": {
            "Month": {"label": "Month", "category": {
                "index": {"2026M09": 0, "2026M10": 1},
                "label": {"2026M09": "2026M09", "2026M10": "2026M10"}}},
            "Index": {"label": "Index", "category": {
                "index": {"CPI": 0, "CPILH": 1},
                "label": {"CPI": "Consumer price index", "CPILH": "CPI less housing"}}},
        },
        "value": [700.1, 701.2, 710.5, 711.0],
    }


def test_jsonstat2_to_frame():
    df = hagstofa.jsonstat2_to_frame(_payload())
    assert set(df.columns) == {"Month", "Index", "value"}
    assert len(df) == 4
    row = df[(df["Month"] == "2026M10") & (df["Index"] == "CPILH")].iloc[0]
    assert row["value"] == 711.0


def test_fetch_shapes_frame(monkeypatch):
    spec = {
        "id": "cpi_headline",
        "source": {"lang": "en", "table": "T.px", "time_dim": "Month",
                   "item_dim": "Index", "item_code": "CPI",
                   "selection": {"Item": ["index"]}},
        "validation": {"range": [0, 1e9]},
    }

    class FakePx:
        def __init__(self, lang="en"):
            pass

        def table_meta(self, table):
            return {"title": "t", "variables": [
                {"code": "Month", "text": "Month", "values": ["2026M09", "2026M10"], "time": True},
                {"code": "Index", "text": "Index", "values": ["CPI", "CPILH"]},
                {"code": "Item", "text": "Item", "values": ["index"]},
            ]}

        def query(self, table, selection):
            # emulate the server: keep only the selected Index code, single Item
            return {
                "version": "2.0", "class": "dataset",
                "id": ["Month", "Index"], "size": [2, 1],
                "dimension": {
                    "Month": {"label": "Month", "category": {
                        "index": {"2026M09": 0, "2026M10": 1},
                        "label": {"2026M09": "2026M09", "2026M10": "2026M10"}}},
                    "Index": {"label": "Index", "category": {
                        "index": {"CPI": 0},
                        "label": {"CPI": "Consumer price index"}}},
                },
                "value": [700.1, 710.5],
            }

    monkeypatch.setattr(hagstofa, "PxWeb", FakePx)
    df = hagstofa.fetch(spec)
    assert list(df.columns) == ["date", "period", "value"]
    assert df["period"].tolist() == ["2026M09", "2026M10"]
    assert df["date"].tolist() == ["2026-09-01", "2026-10-01"]
    assert pd.to_numeric(df["value"]).tolist() == [700.1, 710.5]


def test_home_selections_offline(monkeypatch):
    from pipelines import core

    registry = core.load_registry()
    cases = [
        (name, "THJ01601", {"Mælikvarði": ["2"], "Skipting": [code]})
        for name, code in [("gdp", "14"), ("consumption", "0"), ("investment", "2"),
                           ("exports", "8"), ("imports", "11")]
    ] + [
        ("unemployment", "VIN00002", {"Kyn/aldur": ["0"], "Eining": ["7"]}),
        ("participation", "VIN00002", {"Kyn/aldur": ["0"], "Eining": ["6"]}),
        ("wages", "LAU04000", {"Eining": ["index"]}),
        ("real_wages", "LAU04800", {}),
    ]
    for name, table, filters in cases:
        quarterly = table == "THJ01601"
        time = "Ársfjórðungur" if quarterly else "Mánuður"
        periods = ["2025Q4", "2026Q1"] if quarterly else ["2025M10", "2026M01"]
        dims = {time: periods, **filters}

        def metadata(self, path):
            assert path.endswith("/" + table + ".px")
            return {"variables": [{"code": k, "values": v} for k, v in dims.items()]}

        def query(self, path, selection):
            assert selection == dims
            return {
                "class": "dataset", "version": "2.0", "id": list(dims),
                "size": [len(v) for v in dims.values()],
                "dimension": {k: {"label": k, "category": {
                    "index": {code: i for i, code in enumerate(v)},
                    "label": {code: code for code in v}}} for k, v in dims.items()},
                "value": [3.25, 4.5],
            }

        monkeypatch.setattr(hagstofa.PxWeb, "table_meta", metadata)
        monkeypatch.setattr(hagstofa.PxWeb, "query", query)
        frame = hagstofa.fetch(registry[name])
        assert frame.period.tolist() == periods
        assert frame.date.tolist() == ["2025-10-01", "2026-01-01"]
        assert frame.value.tolist() == [3.25, 4.5]
