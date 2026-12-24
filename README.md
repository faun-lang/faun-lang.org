# faun-lang.org

The website of [Faun](https://github.com/faun-lang/faun): [its home page](https://faun-lang.org), [tutorial](https://faun-lang.org/tutorial/), [specification](https://faun-lang.org/spec/), [examples](https://faun-lang.org/examples/), [playground](https://faun-lang.org/play/), [standard library](https://faun-lang.org/library/) and [host](https://faun-lang.org/host/).

The [home page](content/_index.md), the [tutorial](content/tutorial.md) and the [specification](content/spec.md) are written here. [`build.py`](build.py) compiles and tests every block of code in them, and fails where one does not do what its fence says. The compiler's messages and the programs' output are written into the page as it is built, so the text does not repeat them.

The rest is made elsewhere, and pinned in [`flake.lock`](flake.lock):

- **The pages of the standard library and the host** are written by `faun docs`, from the compiler and the library of one revision of [Faun](https://github.com/faun-lang/faun). The host's are one reference for every target in it. `nix build .#library-docs` builds them alone, with [the pages](moved.html) that lead to the library's from their old addresses under `/std/`.
- **The examples** are the everyday programs of [the benchmarks](https://github.com/faun-lang/benchmarks), whose results the home page compares. Those above the playground's editor come from both, and from [`samples`](samples).
- **The playground's compiler** is Faun's own, built as WebAssembly. `nix build .#playground` builds it alone. It [builds and runs a program](static/play-worker.js) in the visitor's browser, and a link to a program has the whole of it in the address.
- **The look** shared with the benchmarks' site is [its `base.css`](https://github.com/faun-lang/benchmarks/blob/main/site/static/base.css), with the fonts and `theme.js` beside it. [`site.css`](static/site.css) has the rest.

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

`nix flake update faun tree-sitter-faun benchmarks` moves to the newest of each. The [Site workflow](.github/workflows/site.yml) does so each night, and publishes the site if it builds.

## License

The font is under [its own license](https://github.com/faun-lang/benchmarks/blob/main/site/static/fonts/LICENSE.md). Everything else is under [this one](LICENSE).
