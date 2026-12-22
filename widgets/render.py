#!/usr/bin/env python3
"""Fill a widget template with JSON data.

Usage: render.py TEMPLATE DATA.json [--page] [-o OUT]

Without --page the output is an HTML fragment (no <html>/<body>), ready for an inline widget tool.
With --page it is a complete standalone page, for a file or an HTML artifact.
The data is placed in <script type="application/json" id="mvp-data">; "</" is escaped so the
data cannot close the script tag.
"""
import json
import sys
from pathlib import Path

PLACEHOLDER = "__MVP_DATA__"
PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
:root {{ color-scheme: light dark; }}
body {{ margin: 0 auto; max-width: 760px; padding: 24px 16px; font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  background: #ffffff; color: #1a1a1a; }}
@media (prefers-color-scheme: dark) {{ body {{ background: #191919; color: #efefef; }} }}
</style>
</head>
<body>
{body}
</body>
</html>
"""


def main(argv):
    args = [a for a in argv if not a.startswith("-")]
    page = "--page" in argv
    out = None
    if "-o" in argv:
        out = argv[argv.index("-o") + 1]
        args = [a for a in args if a != out]
    if len(args) != 2:
        print(__doc__.strip())
        return 2
    template = Path(args[0]).read_text(encoding="utf-8")
    data = json.loads(Path(args[1]).read_text(encoding="utf-8"))
    payload = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    if PLACEHOLDER not in template:
        print("Template has no __MVP_DATA__ placeholder")
        return 1
    html = template.replace(PLACEHOLDER, payload)
    if page:
        html = PAGE.format(title=data.get("pageTitle", "MVP activities"), body=html)
    if out:
        Path(out).write_text(html, encoding="utf-8")
    else:
        sys.stdout.write(html)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
