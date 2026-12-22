#!/usr/bin/env python3
"""Print the creation date encoded in LinkedIn post, activity or event ids.

LinkedIn ids are 64-bit numbers whose first 41 bits are a Unix time in milliseconds.
Usage: linkedin_date.py <url-or-id> [<url-or-id> ...]
"""
import re
import sys
from datetime import datetime, timezone


def decode(value: str):
    ids = re.findall(r"\d{18,20}", value)
    if not ids:
        return None, None
    num = int(ids[-1])
    ms = num >> 22
    return ids[-1], datetime.fromtimestamp(ms / 1000, timezone.utc)


def main(args):
    if not args:
        print(__doc__.strip())
        return 1
    for arg in args:
        ident, when = decode(arg)
        if when is None:
            print(f"{arg}\tno LinkedIn id found")
        else:
            print(f"{arg}\t{ident}\t{when:%Y-%m-%d %H:%M} UTC")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
