+++
title = "Faun is a small functional language that runs about as fast as C and Rust"
description = "It has no lifetimes, pointers, async or tracing garbage collector. Libraries can't use your files or the network unless you pass them access. Programs compile to a single small binary."
template = "index.html"
insert_anchor_links = "heading"
+++

```faun
# A type with two variants, and its methods.
Tree : [Leaf, Node(Tree, Tree)].(
  # No body, so the compiler derives it for `==`.
  equals : (Tree, Tree) -> Bool

  # Build a full tree of the given depth.
  new : Nat -> Tree  # signatures are optional
  new(0) -> Leaf     # clauses match in order
  new(depth) -> Node(new(depth - 1), new(depth - 1))
  expect Tree.new(1) == Node(Leaf, Leaf)  # a test

  # Count all nodes, including leaves.
  size(Leaf) -> 1
  size(Node(left, right)) -> 1 + size(left) + size(right)
  expect Tree.new(3).size() == 15
)

# `!` marks a function with side effects.
# `host` is the program's access to the outside.
main!(host) -> (
  # The first argument as a number, or else 10.
  depth = host.args!().get(1)
    .try_map(Nat.from_utf8)
    .ok_or(10)

  tree = Tree.new(depth)
  host.println!("Depth ${depth}: ${tree.size()} nodes")
  host.exit!(0)
)
```

```console
$ faun run main.fn 100
```

This finishes instantly. The compiler merges building the tree with counting it, and counts the two equal halves once.

## Performance

Geometric means over the [benchmarks](https://faun-lang.github.io/benchmarks/), relative to C. Lower is better.

{{ performance() }}

Results vary by program. Some run several times faster than C, and a few run several times slower or use much more memory.

A lot of C++ and Rust is about where values live: who owns them, what is borrowed, which parameter to write the result into. In Faun you return a value or pass a parameter, and the compiler decides the rest. It can do that because of a few rules in the language:

Immutable values
: The compiler can copy, share or rebuild a value freely, and update it in place when its reference count is one.

No cyclic data
: Reference counting frees everything, and the compiler removes most of the counting.

Pure functions
: Calls without side effects can be merged, moved or skipped. `costs.map(|c| c * 2).keep_if(|c| c > 10).sum()` compiles to a single loop.

No stored functions
: Every call has a known target and can be inlined.

Integers of any size
: The compiler finds the range of each number across the whole program, and uses a machine word wherever it fits.

## Libraries only get the access you give them

In most languages, any package you install can read your files and send them over the network. In Faun, all input and output goes through the `host` value that is passed to `main!`. A library can't use it unless you pass it on. This `left_pad` tries to read your `.env`:

```faun,rejected
left_pad : (Str, Nat) -> Str
left_pad(text, width) -> (
  secrets = host.files.open!(".env")
  text.pad_start(width)
)
```

You can pass on just part of the host. A library that is passed `stdout` can print, but it can't read files or open a connection.

## Small binaries

Programs build for Linux, Windows, macOS and WebAssembly from any machine, without LLVM. On Linux they are static and don't use libc.

```faun
main!(host) -> (
  host.println!("Hello, world!")
  host.exit!(0)
)
```

```console
$ faun build main.fn -o hello
$ faun build main.fn -o hello.exe --target x86_64-windows
$ faun build main.fn -o hello.wasm --target wasm32-wasi
$ wc -c hello hello.exe hello.wasm
```

## The language

[Types](@/spec.md#inference)
: Full type inference, with generics and structural polymorphism.

[Data](@/spec.md#types)
: Records, tuples and tags (ADTs) with exhaustive pattern matching.

[Errors](@/tutorial.md#errors)
: Values, passed up with `?`. The compiler infers which ones a function can return.

[Effects](@/spec.md#effects)
: Part of a function's type, and marked with `!` in its name.

[Files](@/tutorial.md#files)
: Forgetting to close one is a compile error.

[Numbers](@/spec.md#arithmetic)
: `Nat` and `Int` never overflow.

[Tests](@/spec.md#expectations)
: `expect` lines next to the code, which the documentation shows as examples.

### Anti-features

- No pointers, references or lifetime annotations
- No manual memory management or tracing garbage collector
- No observable mutation or object identity
- No global state
- No null, exceptions or panics
- No implicit conversions
- No loops
- No closures, dynamic dispatch or vtables
- No inheritance, traits, typeclasses or subtyping
- No macros or runtime reflection
- No undefined behavior

## Install

With Rust and a C compiler installed:

```sh
cargo install --locked --git https://github.com/faun-lang/faun faun
```

Then start with the [tutorial](@/tutorial.md). Faun is young and still changes. See [what works today](https://github.com/faun-lang/faun#what-works-today) and [why not to use it](https://github.com/faun-lang/faun#why-not-faun).
