import pandas as pd
import pytest

from pipelines.sources import hagstofa
from pipelines import core


def test_batch_selects_matching_code(monkeypatch):
    monkeypatch.setattr(hagstofa.PxWeb, "table_meta", lambda self, table: {
        "variables": [{"code": "Month", "values": ["2025M12"]}, {"code": "Subindex"}]})

    def query(self, table, selection):
        assert selection["Subindex"] == ["CP01", "CP02"]
        return {}

    monkeypatch.setattr(hagstofa.PxWeb, "query", query)
    monkeypatch.setattr(hagstofa, "jsonstat2_to_frame", lambda payload: pd.DataFrame({
        "Month": ["2025M12", "2025M12"], "Subindex": ["CP02", "CP01"], "value": [20, 10]}))
    src = {"table": "test", "selection": {"Subindex": ["CP01"]},
           "batch": {"Subindex": ["CP01", "CP02"]}}
    assert hagstofa.fetch({"source": src}).value.tolist() == [10]
    src["selection"]["Subindex"] = ["CP03"]
    with pytest.raises(ValueError, match="missing"):
        hagstofa.fetch({"source": src})


def test_topic_batch_specs_are_complete():
    for spec in core.load_registry().values():
        source = spec["source"]
        for key, members in source.get("batch", {}).items():
            assert len(members) == len(set(members))
            assert source["selection"][key][0] in members


def test_contributions_have_distinct_units():
    registry = core.load_registry()
    rows = [s for s in registry.values() if s.get("contribution")]
    assert len(rows) == 6
    assert all(s["source"]["selection"]["Mælikvarði"] == ["8"] for s in rows)
    assert all("prósentustig" in s["unit"] for s in rows)
