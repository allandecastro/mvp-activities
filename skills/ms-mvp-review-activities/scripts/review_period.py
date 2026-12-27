#!/usr/bin/env python3
"""Resolve a review period to exact dates (both ends included) and print it as JSON.

An MVP contribution period runs from 1 April to 31 March.
Usage:
  review_period.py                                  rolling 12 months ending today
  review_period.py current | previous               MVP contribution period
  review_period.py 2026-2027                        that MVP contribution period (or 2026-27)
  review_period.py --from YYYY-MM-DD [--to YYYY-MM-DD]   explicit range (default end: today)
Add --today YYYY-MM-DD to replace today's date.
"""
import argparse
import json
import re
import sys
from datetime import date


def parse_day(value: str) -> date:
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError(f"Invalid date: {value} (expected YYYY-MM-DD)")
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValueError(f"Invalid date: {value} is not a calendar day") from None


def mvp_period(start_year: int):
    return date(start_year, 4, 1), date(start_year + 1, 3, 31)


def year_before(day: date) -> date:
    try:
        return day.replace(year=day.year - 1)
    except ValueError:  # 29 February: same result as the dashboard widget
        return date(day.year - 1, 3, 1)


def resolve(period=None, start=None, end=None, today=None):
    today = today or date.today()
    if period and (start or end):
        raise ValueError("Give a period or a date range, not both")
    if end and not start:
        raise ValueError("An end date needs a start date")
    if start:
        kind, first, last = "range", start, end or today
        if first > last:
            raise ValueError(f"The start date {first} is after the end date {last}")
    elif period:
        kind = "mvp-period"
        years = re.fullmatch(r"([0-9]{4})[-/\u2013]([0-9]{4}|[0-9]{2})", period)
        if period in ("current", "previous"):
            year = today.year if today >= date(today.year, 4, 1) else today.year - 1
            year -= period == "previous"
        elif years:
            year = int(years[1])
            if not 2000 <= year <= 2100 or str(year + 1)[-len(years[2]):] != years[2]:
                raise ValueError(f"Invalid period: {period} (expected two consecutive years, such as 2026-2027)")
        else:
            raise ValueError(f"Unknown period: {period} (expected current, previous or 2026-2027)")
        first, last = mvp_period(year)
    else:
        kind, first, last = "rolling", year_before(today), today
    label = f"{first.isoformat()} to {last.isoformat()}"
    if kind == "mvp-period":
        label = f"MVP contribution period {first.year}-{last.year} ({label})"
    elif kind == "rolling":
        label = f"Last 12 months ({label})"
    return {"kind": kind, "from": first.isoformat(), "to": last.isoformat(),
            "today": today.isoformat(), "label": label}


def main(args):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("period", nargs="?")
    parser.add_argument("--from", dest="start")
    parser.add_argument("--to", dest="end")
    parser.add_argument("--today")
    a = parser.parse_args(args)
    try:
        days = [None if v is None else parse_day(v) for v in (a.start, a.end, a.today)]
        print(json.dumps(resolve(a.period, *days)))
    except ValueError as e:
        print(e, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
