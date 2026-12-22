#!/usr/bin/env python3
"""Record contribution metrics in ~/.mvp-activities/metrics/snapshots.csv.

Usage:
  snapshot.py                                  collect GitHub, NuGet and npm sources
  snapshot.py --add SOURCE ITEM METRIC VALUE   record one value read elsewhere (video, article...)

Sources come from ~/.mvp-activities/metrics-sources.json (or MVP_CONFIG_DIR).
A row is unique per (date, source, item, metric); recording again the same day replaces it.
GitHub daily traffic is stored as metric "views_day:YYYY-MM-DD" / "clones_day:YYYY-MM-DD", so
totals can be summed over unique days across snapshots.
"""
import csv
import json
import os
import shutil
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

CONFIG_DIR = Path(os.environ.get("MVP_CONFIG_DIR") or Path.home() / ".mvp-activities")
SOURCES = CONFIG_DIR / "metrics-sources.json"
OUT = CONFIG_DIR / "metrics" / "snapshots.csv"
FIELDS = ["date", "source", "item", "metric", "value"]
TODAY = date.today().isoformat()


def load_rows():
    if not OUT.exists():
        return []
    with OUT.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def save_rows(rows):
    OUT.parent.mkdir(parents=True, exist_ok=True)
    rows.sort(key=lambda r: (r["date"], r["source"], r["item"], r["metric"]))
    with OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)


def upsert(rows, source, item, metric, value):
    key = (TODAY, source, item, metric)
    rows[:] = [r for r in rows if (r["date"], r["source"], r["item"], r["metric"]) != key]
    rows.append({"date": TODAY, "source": source, "item": item, "metric": metric, "value": str(value)})


def get_json(url, token=None):
    req = urllib.request.Request(url, headers={"User-Agent": "mvp-activities-snapshot", "Accept": "application/json"})
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def github_token():
    tok = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if tok:
        return tok
    if shutil.which("gh"):
        try:
            out = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True, timeout=10)
            if out.returncode == 0 and out.stdout.strip():
                return out.stdout.strip()
        except Exception:
            pass
    return None


def collect(rows, sources, report):
    token = github_token()
    for repo in sources.get("github", []):
        try:
            data = get_json(f"https://api.github.com/repos/{repo}", token)
            upsert(rows, "github", repo, "stars", data.get("stargazers_count", 0))
            upsert(rows, "github", repo, "forks", data.get("forks_count", 0))
            report.append(f"github {repo}: stars and forks")
        except Exception as e:
            report.append(f"github {repo}: FAILED ({e})")
            continue
        if not token:
            report.append(f"github {repo}: traffic skipped (no GITHUB_TOKEN and gh not signed in)")
            continue
        for kind in ("views", "clones"):
            try:
                t = get_json(f"https://api.github.com/repos/{repo}/traffic/{kind}", token)
                upsert(rows, "github", repo, f"{kind}_14d", t.get("count", 0))
                upsert(rows, "github", repo, f"{kind}_uniques_14d", t.get("uniques", 0))
                for d in t.get(kind, []):
                    upsert(rows, "github", repo, f"{kind}_day:{d['timestamp'][:10]}", d.get("count", 0))
                report.append(f"github {repo}: {kind} traffic")
            except urllib.error.HTTPError as e:
                report.append(f"github {repo}: {kind} traffic FAILED (HTTP {e.code}, push access needed)")
            except Exception as e:
                report.append(f"github {repo}: {kind} traffic FAILED ({e})")

    for pkg in sources.get("nuget", []):
        try:
            q = urllib.parse.quote(f"packageid:{pkg}")
            data = get_json(f"https://azuresearch-usnc.nuget.org/query?q={q}&prerelease=true")
            hit = next((d for d in data.get("data", []) if d.get("id", "").lower() == pkg.lower()), None)
            if hit is None:
                report.append(f"nuget {pkg}: not found")
                continue
            upsert(rows, "nuget", pkg, "total_downloads", hit.get("totalDownloads", 0))
            report.append(f"nuget {pkg}: total downloads")
        except Exception as e:
            report.append(f"nuget {pkg}: FAILED ({e})")

    for pkg in sources.get("npm", []):
        try:
            data = get_json(f"https://api.npmjs.org/downloads/point/last-month/{urllib.parse.quote(pkg, safe='@/')}")
            upsert(rows, "npm", pkg, "downloads_last_month", data.get("downloads", 0))
            report.append(f"npm {pkg}: downloads last month")
        except Exception as e:
            report.append(f"npm {pkg}: FAILED ({e})")


def main(argv):
    rows = load_rows()
    if argv[:1] == ["--add"]:
        if len(argv) != 5:
            print(__doc__.strip())
            return 2
        _, source, item, metric, value = argv
        try:
            float(value)
        except ValueError:
            print("VALUE must be a number")
            return 2
        upsert(rows, source, item, metric, value)
        save_rows(rows)
        print(f"recorded {source} {item} {metric}={value} in {OUT}")
        return 0
    if argv:
        print(__doc__.strip())
        return 2
    if not SOURCES.exists():
        print(f"No sources file at {SOURCES}. Create it first (see the skill).")
        return 1
    sources = json.loads(SOURCES.read_text(encoding="utf-8"))
    report = []
    collect(rows, sources, report)
    save_rows(rows)
    print("\n".join(report) or "nothing to collect")
    print(f"saved to {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
