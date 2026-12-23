# faun-lang.org

The website of [Faun](https://github.com/faun-lang/faun): [its home page](https://faun-lang.org), [examples](https://faun-lang.org/examples/), [standard library](https://faun-lang.org/std/) and [history](https://faun-lang.org/history/).

What it shows is made elsewhere, and pinned in [`flake.lock`](flake.lock):

- **The standard library's pages** are written by `faun docs`, from the compiler and the `std` of one revision of [Faun](https://github.com/faun-lang/faun). `nix build .#std-docs` builds them alone.
- **The examples** are the everyday programs of [the benchmarks](https://github.com/faun-lang/benchmarks), and the home page's are Faun's own.
- **The history** is drawn from [`counts`](counts), which [`history.py`](history.py) adds to.

## Building

```console
$ nix develop
$ just serve    # serve the site, and rebuild it when a page or its style changes
$ just site     # build it in public/
```

To show a checkout of Faun instead, uncommitted changes included, name it. Nix sees only the files Git knows, so `git add` a new one there first.

```console
$ just faun=../faun serve
```

## Updating

`nix flake update faun tree-sitter-faun benchmarks` moves to the newest of each. The [Nightly workflow](.github/workflows/nightly.yml) does so, counts the new compiler, and publishes. Run by hand, it also counts the commits it is given.

## License

The font is under [its own license](static/fonts/LICENSE.md). Everything else is under [this one](LICENSE).
