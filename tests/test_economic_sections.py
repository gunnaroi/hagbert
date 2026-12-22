from datetime import datetime
from io import BytesIO

import openpyxl
import pytest

from pipelines.calendar_feed import Schedule
from pipelines.sources.eurostat import parse
from pipelines.sources.yields import parse_yields


def test_eurostat_uses_positions_and_preserves_missing_values():
    data = {"id": ["time", "geo", "unit", "freq"], "size": [3, 2, 1, 1],
            "value": {"0": 3, "1": 0, "2": 2, "5": 1.5}, "status": {"5": "b"},
            "dimension": {key: {"category": {"index": index}} for key, index in {
                "time": {"2022": 0, "2023": 1, "2024": 2},
                "geo": {"IS": 1, "SE": 0}, "unit": {"PC_ACT": 0}, "freq": {"A": 0}
            }.items()}}
    frame = parse(data, "IS", {"unit": "PC_ACT"})
    assert frame.period.tolist() == ["2022", "2024"]
    assert frame.value.tolist() == [0, 1.5]
    assert frame.flag.tolist() == ["", "b"]
    with pytest.raises(KeyError):
        parse(data, "IS", {"unit": "wrong"})


def workbook(term=10):
    doc = openpyxl.Workbook()
    sheet = doc.active
    sheet.title = "FLV"
    sheet["B6"] = "Par-yield, inflation indexed"
    sheet["E6"] = "Par-yield, nominal"
    sheet["D7"] = sheet["G7"] = term
    sheet["A8"] = datetime(2025, 12, 30)
    sheet["D8"], sheet["G8"], sheet["N8"] = 0.023, 0.065, "N"
    sheet["A9"], sheet["G9"] = datetime(2026, 1, 2), 0.066
    data = BytesIO()
    doc.save(data)
    return data.getvalue()


def test_yields_scale_and_missing_tenor():
    assert parse_yields(workbook(), "real").value.tolist() == [2.3]
    assert parse_yields(workbook(), "nominal").value.tolist() == [6.5, 6.6]


def test_changed_column_rejected():
    with pytest.raises(ValueError):
        parse_yields(workbook(5), "nominal")


@pytest.mark.parametrize("label,confirmed", [("Já", True), ("Nei", False)])
def test_calendar_preserves_status_and_nested_text(label, confirmed):
    parser = Schedule()
    parser.feed(f"""<table><tbody id="release-table-body"><tr>
        <td>2.1.2027</td><td>Vísitala</td><td><a> Verðlag </a></td>
        <td>Talnaefni</td><td>{label}</td></tr></tbody></table>""")
    assert parser.rows == [dict(date="2027-01-02", title="Vísitala", topic="Verðlag",
                                form="Talnaefni", confirmed=confirmed, source="hagstofa")]


def test_calendar_layout_change_fails():
    with pytest.raises(ValueError):
        Schedule().feed('<tbody id="release-table-body"><tr><td>broken</td></tr>')


def test_par_yields_select_shorter_terms():
    doc = openpyxl.load_workbook(BytesIO(workbook()))
    sheet = doc.active
    sheet["B7"], sheet["F7"] = 3, 5
    sheet["B8"], sheet["F8"] = 0.027, 0.068
    raw = BytesIO()
    doc.save(raw)
    assert parse_yields(raw.getvalue(), "real", 3).value.tolist() == [2.7]
    assert parse_yields(raw.getvalue(), "nominal", 5).value.tolist() == [6.8]
