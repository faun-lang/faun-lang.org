#!/usr/bin/env python3
"""Give Zola what it reads besides the templates and the text.

    build.py

Writes data.json: the home page's samples, from Faun's examples; the examples,
from the everyday programs of faun-lang/benchmarks; and the history, from
counts. The benchmarks' scripts read their programs and colour the source.
Links static/std to the standard library's pages, which flake.nix builds."""

import json
import os
import re
import sys
from pathlib import Path

from bench import LANGUAGES, PATTERNS, PROGRAMS, folder_of, lines_of_code, origin_of
from bench import ROOT as BENCHMARKS
from highlight import highlighted
from history import ORIGINS
from history_data import history

SITE = Path(__file__).resolve().parent
FAUN = Path(os.environ["FAUN"])
REVISION = os.environ["FAUN_REVISION"]
REPOSITORY = "https://github.com/faun-lang/faun"
BENCHMARKS_SITE = "https://faun-lang.github.io/benchmarks"
BENCHMARKS_REPOSITORY = "https://github.com/faun-lang/benchmarks"
# The examples the home page shows, whole and in this order.
SAMPLES = ("greeting", "fizzbuzz")
LINK = re.compile(r"(\]\()(?!https?:|#|mailto:)([^)\s]+)(\))")


def title_and_body(text):
    """A README's title, and the rest."""
    heading, _, body = text.partition("\n")
    return heading.removeprefix("# ").strip(), body.lstrip("\n")


def examples():
    """The everyday programs, by the pattern each does first: each one's
    summary, specification and Faun source."""
    faun = LANGUAGES["faun"]
    groups = {pattern: [] for pattern in PATTERNS}
    for name, spec in PROGRAMS.items():
        if origin_of(name) != "everyday":
            continue
        folder = folder_of(name)
        title, readme = title_and_body((folder / "README.md").read_text())
        source = (folder / faun["source"]).read_text()
        # The header comment says what the README has said already.
        shown = source.splitlines(keepends=True)
        while shown and shown[0].startswith(faun["comment"]):
            shown.pop(0)
        shown = "".join(shown).lstrip("\n")
        # Links in a README lead to the benchmarks' repository.
        at = folder.relative_to(BENCHMARKS).as_posix()
        readme = LINK.sub(
            lambda m: f"{m[1]}{BENCHMARKS_REPOSITORY}/blob/main/{at}/{m[2]}{m[3]}",
            readme,
        )
        summary, _, specification = readme.partition("\n\n")
        groups[spec["patterns"][0]].append(
            {
                "id": name,
                "title": title,
                "summary": summary,
                "specification": specification,
                "lines": lines_of_code(source, faun["comment"]),
                "html": highlighted(shown, "faun"),
                "source": f"{BENCHMARKS_REPOSITORY}/blob/main/{at}/{faun['source']}",
                "compare": f"{BENCHMARKS_SITE}/programs/{name}/",
            }
        )
    return [
        {"id": pattern, "name": PATTERNS[pattern]["name"], "programs": found}
        for pattern, found in groups.items()
        if found
    ]


def samples():
    """The home page's programs."""
    return [
        {
            "name": f"{name}.fn",
            "html": highlighted((FAUN / "examples" / f"{name}.fn").read_text(), "faun"),
            "source": f"{REPOSITORY}/blob/{REVISION}/examples/{name}.fn",
        }
        for name in SAMPLES
    ]


def main():
    if len(sys.argv) != 1:
        raise SystemExit(__doc__)
    titles = {
        program: title_and_body((folder_of(program) / "README.md").read_text())[0]
        for program in PROGRAMS
        if origin_of(program) in ORIGINS
    }
    data = {
        "repository": REPOSITORY,
        "revision": REVISION,
        "benchmarks": BENCHMARKS_SITE,
        "samples": samples(),
        "examples": examples(),
        "history": history(titles),
    }
    (SITE / "data.json").write_text(json.dumps(data, indent=1) + "\n")
    pages = SITE / "static/std"
    pages.unlink(missing_ok=True)
    pages.symlink_to(os.environ["STD_DOCS"])


if __name__ == "__main__":
    main()
