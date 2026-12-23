#!/usr/bin/env python3
"""Give Zola what it reads besides the templates and the text.

    build.py

Writes data.json: the home page's samples, from Faun's examples, and the
examples, from the everyday programs of faun-lang/benchmarks. The benchmarks'
scripts read their programs and colour the source.
Links static to the look the site shares with the benchmarks' and to what
flake.nix builds: the standard library's pages, as std, and the playground's
compiler."""

import io
import json
import os
import re
import sys
import zlib
from base64 import urlsafe_b64encode
from pathlib import Path

from bench import LANGUAGES, PATTERNS, PROGRAMS, folder_of, lines_of_code, origin_of
from bench import ROOT as BENCHMARKS
from highlight import highlighted
from inputs import GENERATORS

SITE = Path(__file__).resolve().parent
FAUN = Path(os.environ["FAUN"])
REVISION = os.environ["FAUN_REVISION"]
REPOSITORY = "https://github.com/faun-lang/faun"
BENCHMARKS_SITE = "https://faun-lang.github.io/benchmarks"
BENCHMARKS_REPOSITORY = "https://github.com/faun-lang/benchmarks"
# The examples the home page shows, whole and in this order, with the arguments
# the playground gives each.
SAMPLES = {"greeting": "", "fizzbuzz": "15"}
# The programs in the playground's menu, after the home page's.
MENU = ("word-frequency", "access-log", "shortest-path", "game-of-life", "sudoku")
# How large an input the playground makes for a program.
INPUT_SIZE = 20
LINK = re.compile(r"(\]\()(?!https?:|#|mailto:)([^)\s]+)(\))")


def title_and_body(text):
    """A README's title, and the rest."""
    heading, _, body = text.partition("\n")
    return heading.removeprefix("# ").strip(), body.lstrip("\n")


def playground_link(source, args="", input=""):
    """The playground's address fragment for a program, as play.js reads it."""
    fields = {"source": source, "args": args, "input": input}
    compressor = zlib.compressobj(9, wbits=-15)
    text = json.dumps(fields, separators=(",", ":"), ensure_ascii=False).encode()
    packed = compressor.compress(text) + compressor.flush()
    return urlsafe_b64encode(packed).decode().rstrip("=")


def example_link(name, source):
    """The link to a benchmark's program with a small input, or nothing where
    the program opens a file."""
    spec = PROGRAMS[name]
    if spec.get("by_name"):
        return ""
    if "input" in spec:
        made = io.BytesIO()
        GENERATORS[spec["input"]](min(INPUT_SIZE, spec["check"]), made)
        return playground_link(source, input=made.getvalue().decode())
    given = (folder_of(name) / spec["file"]).read_text() if "file" in spec else ""
    return playground_link(source, str(spec["check"]), given)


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
                "play": example_link(name, source),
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
    found = []
    for name, args in SAMPLES.items():
        source = (FAUN / "examples" / f"{name}.fn").read_text()
        found.append(
            {
                "name": f"{name}.fn",
                "html": highlighted(source, "faun"),
                "source": f"{REPOSITORY}/blob/{REVISION}/examples/{name}.fn",
                "play": playground_link(source, args),
            }
        )
    return found


def playground(samples, examples):
    """The program the playground opens with, and the others in its menu."""
    orders = SITE / "samples/orders"
    source, input = (orders.with_suffix(end).read_text() for end in (".fn", ".txt"))
    links = {
        program["id"]: program["play"]
        for topic in examples
        for program in topic["programs"]
    }
    menu = {
        "orders": playground_link(source, input=input),
        **{sample["name"].removesuffix(".fn"): sample["play"] for sample in samples},
        **{name: links[name] for name in MENU},
    }
    return {
        "source": source,
        "input": input,
        "menu": [{"name": name, "link": link} for name, link in menu.items()],
    }


def main():
    if len(sys.argv) != 1:
        raise SystemExit(__doc__)
    shown = {"samples": samples(), "examples": examples()}
    data = {
        "repository": REPOSITORY,
        "revision": REVISION,
        "benchmarks": BENCHMARKS_SITE,
        **shown,
        "playground": playground(**shown),
    }
    (SITE / "data.json").write_text(json.dumps(data, indent=1) + "\n")
    shared = BENCHMARKS / "site/static"
    links = {name: shared / name for name in ("base.css", "theme.js", "fonts")}
    links["std"] = os.environ["STD_DOCS"]
    links["faun.wasm.gz"] = os.environ["PLAYGROUND"]
    for name, target in links.items():
        link = SITE / "static" / name
        link.unlink(missing_ok=True)
        link.symlink_to(target)


if __name__ == "__main__":
    main()
