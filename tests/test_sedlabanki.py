import pytest
from pipelines.sources import sedlabanki

XML = """<?xml version="1.0"?>
<Group>
  <TimeSeries ID="17923">
    <TimeSeriesData>
      <Entry><Date>1/15/2026 12:00:00 AM</Date><Value>8.000000</Value></Entry>
      <Entry><Date>3/9/2026 12:00:00 AM</Date><Value>8.000000</Value></Entry>
      <Entry><Date>3/10/2026 12:00:00 AM</Date><Value>7.750000</Value></Entry>
    </TimeSeriesData>
  </TimeSeries>
  <TimeSeries ID="4064">
    <TimeSeriesData>
      <Entry><Date>3/9/2026 12:00:00 AM</Date><Value>171.010000</Value></Entry>
    </TimeSeriesData>
  </TimeSeries>
</Group>
"""


def test_parse_feed_picks_series_and_dates():
    df = sedlabanki.parse_feed(XML, "17923")
    assert df["period"].tolist() == ["2026-01-15", "2026-03-09", "2026-03-10"]
    assert df["value"].tolist() == [8.0, 8.0, 7.75]
    assert df["date"].tolist() == df["period"].tolist()


def test_parse_feed_unknown_series_raises():
    try:
        sedlabanki.parse_feed(XML, "99999")
    except ValueError as exc:
        assert "99999" in str(exc)
    else:
        raise AssertionError("expected ValueError")


@pytest.mark.parametrize("bad_date", ["13/15/2026", "invalid"])
def test_invalid_entry_cannot_silently_shorten_feed(bad_date):
    with pytest.raises(ValueError):
        sedlabanki.parse_feed(XML.replace("1/15/2026", bad_date), "17923")
