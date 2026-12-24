+++
description = "Small and statically typed, with explicit effects and value semantics. Faun explores whether a sufficiently simple language can make a sufficiently smart compiler practical."
template = "index.html"
insert_anchor_links = "heading"
+++

## The language

[Types](@/spec.md#inference)
: Inferred in full, with generics and structural polymorphism.

[Data](@/spec.md#types)
: Records, tuples and tags, with exhaustive pattern matching.

[Values](https://github.com/faun-lang/faun/blob/main/docs/memory.md)
: Immutable, and updated in place by the compiler. No lifetimes, no manual frees and no tracing garbage collector.

[Effects](@/spec.md#effects)
: Pure by default. Effects are explicit and checked, and a library gets only the capabilities it is passed.

[Errors](@/tutorial.md#errors)
: Ordinary values, whose types are inferred and unified. No exceptions, panics or nulls.

[Numbers](@/spec.md#arithmetic)
: Integers of any size, narrowed automatically to machine words.

[Tests](@/spec.md#expectations)
: `expect` lines beside the code, which are also its documentation's examples.

[Targets](https://github.com/faun-lang/faun/blob/main/docs/targets.md)
: Small static binaries for x86-64, AArch64, WebAssembly, the 6502 and others, without LLVM or libc.

There are no loops, macros, traits or inheritance: [what to write instead](https://github.com/faun-lang/faun/blob/main/docs/README.md#what-faun-leaves-out).

## Install

With Rust installed:

```sh
cargo install --locked --git https://github.com/faun-lang/faun faun
```

Faun is young and changes often. See [what it is good for today](https://github.com/faun-lang/faun#what-works-today), and [what is missing](https://github.com/faun-lang/faun#why-not-faun).
