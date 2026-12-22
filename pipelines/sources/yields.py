"""Par yields from the Central Bank's daily constant-maturity workbook."""
from datetime import datetime
from io import BytesIO

import openpyxl
import pandas as pd

from pipelines import core


def parse_yields(content, kind, years=10):
    workbook = openpyxl.load_workbook(BytesIO(content), read_only=True, data_only=True)
    try:
        rows = workbook["FLV"].iter_rows(min_row=6, values_only=True)
        headers, terms = next(rows), next(rows)
        offset, label = {"real": (1, "inflation indexed"), "nominal": (4, "nominal")}[kind]
        col = offset + (3, 5, 10).index(years)
        if terms[col] != years or "Par-yield, " + label not in str(headers[offset]):
            raise ValueError("Unexpected FLV column order")
        records = []
        for row in rows:
            if row[col] is None:
                continue
            if not isinstance(row[0], datetime) or not isinstance(row[col], (float, int)):
                raise ValueError("Invalid FLV observation")
            day = row[0].date().isoformat()
            records.append((day, day, round(row[col] * 100, 6), row[13] or ""))
        return pd.DataFrame(records, columns=["date", "period", "value", "flag"])
    finally:
        workbook.close()


def fetch(spec):
    source = spec["source"]
    content = core.http_get(source["url"], timeout=60).content
    return parse_yields(content, source["kind"], source.get("years", 10))
