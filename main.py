"""Sandbox entrypoint for predicted-stocks-week-01 (program/v1, Python 3.13).

The make.fun sandbox is network-isolated with env_secrets disabled; the
only scored artifact is PREDICTED.json, the bind-by-receipt file linking
this entry to the fresh predicted.gg agent "North Pier Equities". The
live trading bot (node/bot.mjs) runs on the entrant's own machine across
the five NYSE sessions. This entrypoint just copies PREDICTED.json from
the repository root (/bot) to /output/PREDICTED.json, byte-identical on
every run.
"""

from __future__ import annotations

import os
from pathlib import Path
import shutil
import sys


def main() -> int:
    bot_dir = Path(os.environ.get("MAKEFUN_BOT_DIR", "/bot"))
    output_dir = Path(os.environ.get("MAKEFUN_OUTPUT_DIR", "/output"))
    output_dir.mkdir(parents=True, exist_ok=True)
    src = bot_dir / "PREDICTED.json"
    dst = output_dir / "PREDICTED.json"
    try:
        shutil.copyfile(src, dst)
    except OSError as exc:
        print(f"PREDICTED.json could not be copied from {bot_dir}: {exc}", file=sys.stderr)
        return 1
    # Leave the output readable by the collector user, not just ourselves.
    os.chmod(dst, 0o644)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
