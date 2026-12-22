import json
import pandas as pd
import pytest

from pipelines import core
from pipelines.build import site_data


def test_yoy_matches_month_not_position():
    df = pd.DataFrame([
        ("2023-01-01", "2023M01", 125),
        ("2024-01-01", "2024M01", 130),
        ("2024-02-01", "2024M02", 140),
    ], columns=["date", "period", "value"])
    assert site_data.annual_change(df) == [
        {"date": "2024-01-01", "period": "2024M01", "value": 4.0}]


@pytest.mark.parametrize("downloadable", [True, False])
def test_build_keeps_raw_values_and_obeys_download_flag(tmp_path, monkeypatch, downloadable):
    spec = core.load_registry()["cpi_headline"]
    spec["downloadable"] = downloadable
    monkeypatch.setattr(core, "ROOT", tmp_path)
    monkeypatch.setattr(core, "load_registry", lambda root: {spec["id"]: spec})
    monkeypatch.setattr(core, "site_config", lambda root: {"brand":{"logo_mark":"logo.svg"}})
    (tmp_path/"logo.svg").write_text("<svg/>")
    folder = tmp_path/"data/series"
    folder.mkdir(parents=True)
    csv = folder/"cpi_headline.csv"
    csv.write_text("date,period,value\n2020-01-01,2020M01,200\n2021-01-01,2021M01,210\n")
    out = tmp_path/"site/public/data/series"
    out.mkdir(parents=True)
    (out/csv.name).write_text("previous build")
    site_data.main()
    payload = json.loads((out/"cpi_headline.json").read_text())
    assert payload["data"][-1]["value"] == 210
    assert payload["annual"][-1]["value"] == 5
    assert (out/csv.name).exists() == downloadable
