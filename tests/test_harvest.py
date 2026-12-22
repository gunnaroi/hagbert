import json
from unittest.mock import Mock, call

import pytest
import requests

from pipelines import core
from scripts import report_failures


@pytest.mark.parametrize("existing", [True, False])
def test_report_issues_from_github_array(monkeypatch, existing):
    status = {"series": {"broken": {"status": "stale"}, "fixed": {"status": "ok"}}}
    issues = [{"title": "scraper-broken: broken", "number": 3},
              {"title": "scraper-broken: fixed", "number": 5}]
    gh = Mock(return_value=json.dumps(issues if existing else [], indent=2))
    monkeypatch.setattr(report_failures, "gh", gh)
    monkeypatch.setattr(report_failures.subprocess, "run", Mock())
    monkeypatch.setattr(core, "read_status", lambda: status)
    assert report_failures.main() == 0
    expected = [("issue", "comment", "3"), ("issue", "close", "5")] if existing else [
        ("issue", "create", "--title")]
    assert [c.args[:3] for c in gh.call_args_list[1:]] == expected


def test_rate_limit_and_pxweb_cache(monkeypatch, tmp_path):
    limited = requests.Response()
    limited.status_code = 429
    limited.headers["Retry-After"] = "10"
    ok = requests.Response()
    ok.status_code = 200
    ok._content = b'{"value":[1]}'
    request = Mock(side_effect=[limited, ok, ok])
    sleep = Mock()
    monkeypatch.setattr(core, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(core, "CACHE_HOURS", 6)
    monkeypatch.setattr(core.time, "sleep", sleep)
    monkeypatch.setattr(requests, "request", request)
    for item in ["CPI", "CPI", "CPILH"]:
        assert core.http_post("https://example.org", json_body={"item": item}).json() == {"value": [1]}
    assert sleep.call_args_list == [call(10)]
    assert request.call_count == 3


def test_persistent_rate_limit_stops(monkeypatch):
    limited = requests.Response()
    limited.status_code = 429
    request = Mock(return_value=limited)
    monkeypatch.setattr(core.time, "sleep", Mock())
    monkeypatch.setattr(requests, "request", request)
    with pytest.raises(requests.HTTPError):
        core.http_get("https://example.org", cache=False)
    assert request.call_count == 2
