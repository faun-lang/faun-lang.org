#!/usr/bin/env python3
"""Give Zola what it reads besides the templates and the text.

    build.py

Writes data.json: the examples, from the everyday programs of
faun-lang/benchmarks, and how the languages did on them, the code in the home
page, the tutorial and the specification, which it compiles and tests, and the
grammar. The benchmarks' scripts read their programs and results and colour the
source.
Links static to the look the site shares with the benchmarks' and to what
flake.nix builds: the pages of the standard library, as library, and of the
targets' hosts, as host, those that lead to the library's from their old
addresses, as std, and the playground's compiler."""

import io
import json
import os
import re
import subprocess
import sys
import zlib
from base64 import urlsafe_b64encode
from concurrent.futures import ThreadPoolExecutor
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

from bench import BASELINE, LANGUAGES, PATTERNS, PROGRAMS, folder_of, kept, latest
from bench import lines_of_code, middle, origin_of, programs_mean, published
from bench import ROOT as BENCHMARKS
from highlight import highlighted
from inputs import GENERATORS

SITE = Path(__file__).resolve().parent
FAUN = Path(os.environ["FAUN"])
REVISION = os.environ["FAUN_REVISION"]
REPOSITORY = "https://github.com/faun-lang/faun"
BENCHMARKS_SITE = "https://faun-lang.github.io/benchmarks"
BENCHMARKS_REPOSITORY = "https://github.com/faun-lang/benchmarks"
# The languages the home page compares, and by what: a heading, and where a
# program's measures keep it.
COMPARED = ("c", "faun", "rust", "zig", "cpp", "go")
MEASURES = {
    "Run time": lambda entry: middle(entry["run"], "wall_ns"),
    "Lines of code": lambda entry: entry["source_lines"],
    "Compile time": lambda entry: middle(entry["compile"], "wall_ns"),
    "Binary size": lambda entry: entry["binary_bytes"],
}
# The programs above the playground's editor, from this site's samples, Faun's
# examples or the benchmarks' programs, with the arguments and input of each.
PLAYGROUND = {
    "hello": {},
    "fizzbuzz": {"args": "15"},
    "fibonacci": {"args": "20"},
    "shapes": {},
    "words": {},
    "greeting": {"args": "Ada"},
    "orders": {"input": "3 apples\n2 bananas"},
    "guess": {},
}
# The pages whose code is compiled, and the fences they put it in:
#   faun            a module, which passes `faun test` without a warning
#   faun,more       lines that follow those of the module above
#   faun,name.fn    a module that those after it can import, checked with them
#   faun,rejected   a module, or with `more` lines after one, that the compiler
#                   rejects; the page shows the message
#   faun,fails      the same, with an expectation that fails
#   console         commands, which find the module above as main.fn; the page
#                   shows what they print
GUIDES = ("_index", "tutorial", "spec")
FENCE = re.compile(r"^```(faun|console)([a-z,.]*)\n(.*?)^```$", re.MULTILINE | re.DOTALL)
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


def performance():
    """For each measure, the languages' means as multiples of the baseline's,
    and how long a bar each has, in hundredths of the longest."""
    entries = {}
    for entry in latest(published())["programs"]:
        entries.setdefault(entry["program"], {})[entry["language"]] = entry
    found = []
    for name, measure in MEASURES.items():
        ratios = {
            language: {
                program: measure(measured[language]) / measure(measured[BASELINE])
                for program, measured in entries.items()
                if language in measured and BASELINE in measured
            }
            for language in COMPARED
        }
        means = {
            language: programs_mean(by_program)
            for language, by_program in kept(ratios, entries).items()
        }
        most = max(means.values())
        found.append(
            {
                "name": name,
                "languages": [
                    {
                        "name": LANGUAGES[language]["name"],
                        "faun": language == "faun",
                        "mean": f"{mean:.2f}" if mean < 9.95 else f"{mean:.0f}",
                        "bar": round(100 * mean / most, 1),
                    }
                    for language, mean in means.items()
                ],
            }
        )
    return {"baseline": LANGUAGES[BASELINE]["name"], "measures": found}


def run(modules, *commands):
    """What each shell command prints, and the last one's status, in a folder
    with these modules by their files' names."""
    printed = []
    with TemporaryDirectory() as folder:
        for name, source in modules.items():
            (Path(folder) / name).write_text(source)
        for command in commands:
            ran = subprocess.run(
                ["bash", "-c", command],
                cwd=folder,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                timeout=60,
            )
            printed.append(ran.stdout.rstrip("\n"))
    return printed, ran.returncode


def checked(place, tags, modules):
    """What a page shows of main.fn besides its code: the report where it is
    to fail, or else a link that opens it in the playground, which holds one module."""
    module = modules["main.fn"]
    command = "check" if "rejected" in tags else "test"
    [printed], status = run(modules, f"faun {command} main.fn")
    if "rejected" in tags or "fails" in tags:
        if not status:
            raise SystemExit(f"{place}: this passes\n\n{module}")
        return {"message": escape(printed, quote=False)}
    if status or "warning: " in printed:
        raise SystemExit(f"{place}: this does not pass\n\n{module}\n{printed}")
    if any(f"import {Path(name).stem} " in module for name in modules):
        return {}
    return {"play": playground_link(module)}


def session(text, modules):
    """Shell commands, each with what it prints."""
    commands = text.splitlines()
    printed, _ = run(modules, *(command.removeprefix("$ ") for command in commands))
    lines = []
    for command, output in zip(commands, printed):
        lines += [f"<b>{escape(command, quote=False)}</b>", escape(output, quote=False)]
    return {"html": "\n".join(filter(None, lines))}


def guides():
    """The blocks of code in the pages: each as Zola writes it, and what the
    page shows in its place."""
    work = []
    with ThreadPoolExecutor() as pool:
        for name in GUIDES:
            text = (SITE / "content" / f"{name}.md").read_text()
            modules = {"main.fn": ""}
            for fence in FENCE.finditer(text):
                language, tags, code = fence[1], fence[2].split(","), fence[3]
                shown = escape(code).replace("&#x27;", "&#39;")
                block = {"written": f'<pre><code data-lang="{language}">{shown}</code></pre>'}
                if language == "console":
                    work.append((block, pool.submit(session, code, modules)))
                    continue
                block["html"] = highlighted(code, "faun")
                file = next((tag for tag in tags if tag.endswith(".fn")), None)
                if file:
                    modules = modules | {file: code}
                    block["name"] = file
                    work.append((block, pool.submit(dict)))
                    continue
                before = modules["main.fn"] if "more" in tags else ""
                these = modules | {"main.fn": f"{before}\n{code}" if before else code}
                place = f"{name}.md:{text.count(chr(10), 0, fence.start()) + 1}"
                work.append((block, pool.submit(checked, place, tags, these)))
                if not {"rejected", "fails"} & set(tags):
                    modules = these
        return [block | shown.result() for block, shown in work]


def grammar():
    """The productions of Faun's grammar, without the comments, which are for
    those who change the parser."""
    text = (FAUN / "src/syntax/src/grammar.ebnf").read_text()
    text = re.sub(r"\(\*.*?\*\)\n?", "", text, flags=re.DOTALL)
    return escape(re.sub(r"\n{2,}", "\n\n", text).strip(), quote=False)


def playground():
    """The program the playground opens with, and those above its editor."""
    places = (
        SITE / "samples/{}.fn",
        FAUN / "examples/{}.fn",
        BENCHMARKS / "programs/{}/main.fn",
    )
    sources = {
        name: next(
            path.read_text()
            for path in (Path(str(place).format(name)) for place in places)
            if path.exists()
        )
        for name in PLAYGROUND
    }
    return {
        "source": sources["orders"],
        **PLAYGROUND["orders"],
        "examples": [
            {"name": name, "link": playground_link(source, **PLAYGROUND[name])}
            for name, source in sources.items()
        ],
    }


def main():
    if len(sys.argv) != 1:
        raise SystemExit(__doc__)
    data = {
        "repository": REPOSITORY,
        "revision": REVISION,
        "benchmarks": BENCHMARKS_SITE,
        "performance": performance(),
        "examples": examples(),
        "guides": guides(),
        "grammar": grammar(),
        "playground": playground(),
    }
    (SITE / "data.json").write_text(json.dumps(data, indent=1) + "\n")
    shared = BENCHMARKS / "site/static"
    links = {name: shared / name for name in ("base.css", "theme.js", "fonts")}
    for name in ("library", "host", "std"):
        links[name] = Path(os.environ["LIBRARY_DOCS"]) / name
    links["faun.wasm.gz"] = os.environ["PLAYGROUND"]
    for name, target in links.items():
        link = SITE / "static" / name
        link.unlink(missing_ok=True)
        link.symlink_to(target)


if __name__ == "__main__":
    main()
