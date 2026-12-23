+++
description = "Small and statically typed, with explicit effects and value semantics. Faun explores whether a sufficiently simple language can make a sufficiently smart compiler practical."
template = "index.html"
+++

## The language

[Types](https://github.com/faun-lang/faun/blob/main/docs/language/types.md)
: Inferred in full, with generics and structural polymorphism.

[Data](https://github.com/faun-lang/faun/blob/main/docs/language/data.md)
: Records, tuples and tags, with exhaustive pattern matching.

[Values](https://github.com/faun-lang/faun/blob/main/docs/memory.md)
: Immutable, and updated in place by the compiler. No lifetimes, no manual frees and no tracing garbage collector.

[Effects](https://github.com/faun-lang/faun/blob/main/docs/language/effects.md)
: Pure by default. Effects are explicit and checked, and a library gets only the capabilities it is passed.

[Errors](https://github.com/faun-lang/faun/blob/main/docs/language/data.md)
: Ordinary values, whose types are inferred and unified. No exceptions, panics or nulls.

[Numbers](https://github.com/faun-lang/faun/blob/main/docs/language/numbers.md)
: Integers of any size, narrowed automatically to machine words.

[Tests](https://github.com/faun-lang/faun/blob/main/docs/language/modules.md)
: `expect` lines beside the code, which are also its documentation's examples.

[Targets](https://github.com/faun-lang/faun/blob/main/docs/targets.md)
: Small static binaries for x86-64, AArch64, WebAssembly, the 6502 and others, without LLVM or libc.

There are no loops, macros, traits or inheritance: [what to write instead](https://github.com/faun-lang/faun/blob/main/docs/README.md#what-faun-leaves-out).

## Install

With Rust installed:

```sh
git clone https://github.com/faun-lang/faun
cd faun
cargo install --locked --path crates/cli
faun run examples/hello.fn
```

Faun is young and changes often. See [what it is good for today](https://github.com/faun-lang/faun#why-faun), and [what is missing](https://github.com/faun-lang/faun#why-not-faun).
