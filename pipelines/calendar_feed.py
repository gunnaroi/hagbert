"""Fetch the published release schedule, preserving confirmed and tentative dates."""
import json
from datetime import datetime, timezone
from html.parser import HTMLParser

import yaml

from pipelines import core


class Schedule(HTMLParser):
    def __init__(self):
        super().__init__()
        self.active = False
        self.cell = None
        self.rows = []

    def handle_starttag(self, tag, attrs):
        if tag == "tbody":
            self.active = dict(attrs).get("id") == "release-table-body"
        elif self.active and tag == "tr":
            self.row = []
        elif self.active and tag == "td":
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if not self.active:
            return
        if tag == "td":
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr":
            date, title, topic, form, confirmed = self.row
            if confirmed not in {"Já", "Nei"} or not title or not topic:
                raise ValueError(f"Unknown schedule row: {self.row}")
            self.rows.append(dict(date=datetime.strptime(date, "%d.%m.%Y").date().isoformat(),
                                  title=title, topic=topic, form=form, confirmed=confirmed == "Já",
                                  source="hagstofa"))
        elif tag == "tbody":
            self.active = False


def refresh():
    sources = {name: yaml.safe_load((core.ROOT / "registry/calendar" / f"{name}.yaml").read_text())
               for name in ["hagstofa", "sedlabanki"]}
    urls = {key: spec["schedule_url"] for key, spec in sources.items()}
    parser = Schedule()
    parser.feed(core.http_get(urls["hagstofa"]).content.decode("utf-8"))
    now = datetime.now(timezone.utc)
    if not parser.rows or max(r["date"] for r in parser.rows) < now.date().isoformat():
        raise ValueError("No upcoming Hagstofa releases found")
    events = parser.rows + [
        dict(date=d.isoformat(), title="Vaxtaákvörðun Seðlabankans", topic="Peningastefna",
             form="Yfirlýsing peningastefnunefndar", confirmed=True, source="sedlabanki")
        for d in sources["sedlabanki"]["decisions"]]
    result = dict(events=sorted(events, key=lambda e: e["date"]), urls=urls,
                  fetched_at=now.date().isoformat())
    core._atomic_write(core.ROOT / "data/calendar.json",
                       json.dumps(result, ensure_ascii=False, indent=1))
    status = core.read_status()
    status["series"]["release_calendar"] = dict(status="ok", fetched_at=now.isoformat())
    core._atomic_write(core.ROOT / "data/status.json", json.dumps(status, ensure_ascii=False, indent=1))
    print(f"Calendar: {len(events)} events")
