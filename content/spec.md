+++
title = "Specification"
template = "guide.html"

[extra]
numbered = true
+++

This document defines the Faun language: which programs are valid, and what a valid program does. To learn the language, start with the [tutorial](@/tutorial.md). The [standard library](/library/) documents every type and method, and [`faun.host`](/host/) what each target offers.

A program that breaks a rule is *rejected*, which means that no compiler may build it. An accepted program runs until it exits, runs forever, or runs out of memory or stack. These are the only outcomes. A compiler may warn about a program that it accepts.

Where this document calls something *unspecified*, it may differ between compilers, targets and runs. A *target* is a kind of machine that a compiler builds programs for. It supplies the functions that a program uses to interact with the outside world.

## Source text

A source file is UTF-8 text. A byte order mark at its start is skipped. Outside strings, characters and comments, every character is ASCII. The characters U+202A to U+202E and U+2066 to U+2069, which reorder the text around them, are rejected everywhere, comments included.

A comment runs from `#` to the end of its line. Spaces, tabs and line breaks separate tokens and otherwise mean nothing, except [before a parenthesis](#calls-and-spaces). Any other white space is rejected.

### Names

| Form | Names |
| --- | --- |
| `[a-z_][A-Za-z0-9_]*` | a value, a function, a module, a field, or a type variable if it begins with a letter |
| the same, then `!` | an [effect](#effects) |
| `[A-Z][A-Za-z0-9_]*` | a type, a constructor, a tag or a list of bounds |

`_` alone is not a name. It is a [pattern](#patterns), and in a signature a [type to infer](#signatures). `f` and `f!` are different names. A `!` that begins `!=` is not part of a name.

There are ten keywords, which cannot be used as names: `else`, `expect`, `export`, `if`, `import`, `is`, `package`, `return`, `then` and `where`.

### Numerals

An integer numeral is decimal, hexadecimal after `0x`, or binary after `0b`. Leading zeros are allowed. A decimal numeral has a point with digits on both sides, an exponent, or both: `1.5`, `1e-4`, `2.5E+2`. A numeral contains no `_`, and no letter or `_` may follow it directly. A sign is an operator and not part of the numeral.

### Characters and strings

A character is one Unicode scalar value between single quotes. It is an integer numeral with that value, so `'a'` is `97`. Only an ASCII character can be a `U8`. A line break, `'` and `\` have to be escaped.

A string is text between double quotes. It may span lines, and it keeps every space. A line break in a string is `\n`, whichever line ending the file uses.

Both allow these escapes, and a backslash before anything else is rejected:

| Escape | Stands for |
| --- | --- |
| `\n` `\r` `\t` `\0` | a line feed, a carriage return, a tab, a zero |
| `\\` `\"` `\'` `\$` | the character itself |
| `\u{1F98C}` | the scalar value with that number, of one to six hexadecimal digits |

`${` in a string begins an *interpolation*, which is one expression and ends at the first `}`. An interpolation may not contain a `"`, a `{` or a comment. A `$` before anything but `{` is itself. What an interpolation inserts is defined under [strings](#strings-and-lists).

### Calls and spaces

A `(` directly after an operand begins the arguments of a call. After a space or a line break it groups, so `f (x)` is two operands.

### Lines

Definitions and the lines of a [block](#blocks) need no separator. Each ends at the first token that cannot continue it, wherever the line breaks are. In the block `(a = 1 b = 2 a + b)`, for example, the numeral `1` completes an expression, and since no operand can follow another, `b` begins the next line.

```faun
total = 1 +
  2
rest = [3, 4]
  .sum() expect total + rest == 10
```

An infix operator, a `.`, a `?`, `is`, `then` and `else` always continue the line before, and so does an `if` or `return` that could. A `-` is taken as an infix operator wherever it can be one, so a negation that begins any line of a block but the first needs parentheses.

```faun
expect (
  a = 7
  b = a
    -2
  b == 5
)
```

Commas separate the parts of a sequence, and a comma may follow the last part.

## Types

| Syntax | Type |
| --- | --- |
| `Nat`, `List(Nat)` | a named type, applied to as many types as it has parameters |
| `a` | a type variable |
| `(A, B)` | a tuple of two or more |
| `{x: A, y: B}` | a record |
| `[Missing, Invalid(Nat)]` | a row of tags |
| `A -> B`, `(A, B) -> C` | a function |
| `A => B`, `(A, B) => C` | an effect |

Two records are the same type if they have the same fields with the same types, in any order. The same applies to the tags of two rows. A row or a record lists each tag or field once. Tuples are the same type if they agree in length and in each position.

The types in parentheses before an arrow are the parameters, so `((A, B)) -> C` has one parameter, which is a tuple. `A -> B -> C` is rejected.

`{}` is the type of the value `{}`. `[]` is the row with no tags, and has no values.

### Function types

A function type may be the type of a parameter, whether of a definition, of another function type in a parameter, or of a member in a [bound](#bounds). It is rejected in a result, which includes the result of a bound's member, in a record, a tuple, a list or a row, and in the declaration of a type. An alias may name a function type, and these rules apply where it is used. A type variable may stand for a function type only if the definition does nothing with the value but call it or pass it to another function.

### Aliases

`Name = type` defines another name for a type, and the two are the same type. An alias may have parameters and must use each of them. It may not contain itself.

```faun
Edge(w) = {target: Nat, weight: w}

heaviest : List(Edge(Nat)) -> Result(Nat, [Empty])
heaviest(edges) -> edges.map(.weight).max()

expect heaviest([{target: 1, weight: 5}, {target: 2, weight: 9}]) == Ok(9)
```

### Declared types

`Name : type` declares a type that differs from every other. After it may come `.( … )`, the type's one block of [methods](#methods).

If `type` is a row written out, the declaration creates a constructor for each of its tags. Otherwise it creates one constructor with the name of the type, so `Email : Str` means `Email : [Email(Str)]`.

A declared type may contain itself, but only applied to its own parameters or to types that do not grow. It must have a value of finite size. This is not checked through a type that contains it only as an argument, so `T : Box(T)` is accepted whatever `Box` is. It may not contain `*` or a function. `[]` is allowed, and declares a type with no values.

```faun
Tree(a) : [Leaf, Node(Tree(a), a, Tree(a))].(
  size : Tree(a) -> Nat
  size(Leaf) -> 0
  size(Node(left, _, right)) -> left.size() + 1 + right.size()
)

expect Node(Node(Leaf, 'a', Leaf), 'b', Leaf).size() == 2
```

### Constructors and tags

A capitalized word in an expression or a pattern is resolved in this order:

1. Within a type's block, it is a constructor of that type if the type has one of that name.
2. It is a constructor of a type declared in the module, a constructor the module imports, or one of `Bool`, `Order` and `Result`.
3. If it is the name of a declared type and of no constructor, it is rejected. Otherwise it is a tag.

The type that the context expects does not affect this. A word that names constructors of two types is rejected until it is qualified, as in `Match.Failed`. A constructor or tag is written with exactly the values it carries, and with no parentheses if it carries none.

### Open records and rows

`*` at the end of a record type or a row makes it *open*: `{name: Str, *}` is any record with a `name`, and `[Missing, *]` is `Missing` or any other tag.

```faun
width_of : {width: Nat, *} -> Nat
width_of(shape) -> shape.width

describe : [Missing, *] -> Str
describe(Missing) -> "missing"
describe(_) -> "something else"

expect width_of({width: 3, name: "square"}) == 3
expect describe(Denied) == "something else"
```

Each `*` stands for fields or tags that the caller chooses. A body can only pass them on. No name can follow it, so a type cannot include the tags or fields of another. It has to list them again.

A `*` may be written only in what a definition receives: in its parameters, and in the results of the functions that it takes as parameters and of the members in its [bounds](#bounds). It may not be written in what the definition passes to such a function. The same applies to an alias that contains a `*`.

### Joining rows

A tag expression has an open row. Where such rows meet, they *join* into one row that has the tags of all. They meet at the branches of an `if`, the elements of a list and the errors of several `?`. A tag that occurs in two of them must carry the same types in both.

```faun
half(text) -> (
  n = Nat.from_str(text)?
  n > 0 else return Error(Zero)
  Ok(n / 2)
)

expect half("x") == Error(Malformed) & half("0") == Error(Zero)
```

The result of a call and a value definition join in the same way, even if a signature gives them the type `[A]`. They do not as an operand of `==`, `!=` or `is`, where the other side may have only the tags of their type.

A parameter that has the type `[A]` by a signature does not join, and neither does a part of one. It cannot be passed where an `[A, B]` is expected:

```faun,rejected
handle : [Missing, Denied] -> Nat
handle(_) -> 1

retry : [Missing] -> Nat
retry(problem) -> handle(problem)
```

In a definition with a signature, the row of the result may have more tags than the value has. Each clause, branch, arm and `return` is compared with the signature's result separately, as is the error of each `?`.

```faun
Shortage = [Missing, NotEnough(Nat)]

take : (Map(Str, Nat), Str, Nat) -> Result(Nat, Shortage)
take(stock, item, count) -> (
  current = stock.get(item)?
  current >= count else return Error(NotEnough(current))
  Ok(current - count)
)

expect take(Map.of_list([("eggs", 3)]), "eggs", 5) == Error(NotEnough(3))
```

### The empty row

An expression of type `[]` never returns. Where branches, arms or clauses join, one of type `[]` has the type of the others, and a body of type `[]` is accepted for any result type.

## Inference

A function without a signature has the most general type that its clauses allow. Where it calls a method on a value of unknown type, that type has a [bound](#bounds). Functions without signatures that call one another are inferred together, and within the group each has a single type.

A value definition without a signature has one type, which must be valid for all of its uses in the program, including those in modules that import it. The same applies to a parameter of a lambda and to a name bound in a block.

### Signatures

A signature, `name : type`, appears directly before the clauses of its definition. Each of its variables is a type that the caller chooses, and the body may assume only what the signature's bounds state. The definition may not bind the name of one of these variables.

`_` in a signature is inferred. Such a signature can have no `where`, and its variables may turn out to be particular types.

```faun
parse_sizes : Str -> Result(List(Nat), _)
parse_sizes(line) -> line.split_once(": ")?.after.split(" ").try_map(Nat.from_str)

expect parse_sizes("sizes: 3 4") == Ok([3, 4])
expect parse_sizes("sizes") == Error(Missing)
expect parse_sizes("sizes: x") == Error(Malformed)
```

A definition that calls itself at another type needs a signature without `_`.

### Bounds

`where` after a signature's type lists bounds, joined by `&`. A bound `a.name : type` says that `a` has a [member](#methods) `name` of type `type`. The member may be a value, a function or an effect.

Every type with such a member satisfies the bound. A record's field is not a member, so it does not satisfy a bound. The bounds must be written in full, even where one seems to imply another. A variable that has a bound must also appear in a parameter, in the result or in another bound.

```faun
largest : List(a) -> a where a.zero : a & a.compare : (a, a) -> Order
largest(xs) -> xs.fold(a.zero, |best, x| if x > best then x else best)

expect largest([3, 9, 4]) == 9
```

In the body, a member whose first parameter is the type `a` is called as a method, `x.name()`. Any other is read from the variable, as `a.zero` is, even if the module defines an `a` of its own.

`Name(a) = where …` names a list of bounds. The standard library defines `Equatable`, `Ordered`, `Printable`, `Hashable` and `Hasher` in this way.

### Types of numerals

An integer numeral has the type its context requires: `Nat`, `Int`, a *word* (`U8`, `U16`, `U32` or `U64`), or a variable `a` of a signature with the bound `a.from_nat : Nat -> Result(a, e)`. A definition with a numeral of type `a` can be called only where `a` is one of these integer types. A numeral that its type cannot represent is rejected.

If the context requires none, and exactly one of these types has the methods called on the numeral, it has that type. Otherwise it is a `Nat`, or an `Int` if it is negated. A negated numeral is never a `Nat` or a word. In a function without a signature, a numeral whose type depends on the arguments can have a different one at each call.

```faun
next(n) -> n + 1

expect next(U8.wrap(255)) == U8.wrap(0) & next(-3) == -2
expect 3 - 5 == -2
```

Arithmetic between numerals is exact. This covers `+`, `-`, `*` and `<<` where each side is a numeral, such arithmetic, or a name bound to either. The result of each step must be a value of its type, so `3 - 5` is rejected at a `Nat`, and `64 * 1024` at a `U16`.

A decimal numeral is an `F64`, or an `F32` where the context requires it. It is the nearest value of that type, with ties to even.

`Nat` and `Int` are declared types, `Nat : [Zero, Succ(Nat)]` and `Int : [Pos(Nat), NegSucc(Nat)]`, whose values are written as numerals. The constructors have to be imported from the module `faun`, even to write `Nat.Succ`. In a pattern, `Succ(n)` matches a number above zero and binds `n` to the one before it.

```faun
import faun {Succ}

countdown : Nat -> List(Nat)
countdown(0) -> []
countdown(Succ(n)) -> [n + 1, *countdown(n)]

expect countdown(3) == [3, 2, 1]
```

### Undecided types

If nothing else decides a type, and the program at most compares its values for equality or inspects them, the type is `[]`. A type that nothing depends on stays undecided. Any other undecided type is rejected, as in `[].sum()`, whose bounds ask for more.

## Definitions

A file contains definitions, declarations of types, imports, exports and expectations. Apart from the [package header](#packages), their order is free. A file with none of these is rejected.

A *value definition*, `name = expression`, has no parameters. A *function definition* is one or more consecutive *clauses*:

```faun
size : List(a) -> Nat
size([]) -> 0
size([_, *rest]) -> 1 + size(rest)

expect size(["a", "b"]) == 2
```

Each clause has the function's name, one or more patterns in parentheses, and a body after `->`. All clauses have the same number of patterns. A call is evaluated by the first clause whose patterns all match. Instead of `->`, a clause may have [guards](#conditions).

### Scope

A name must be bound in an enclosing scope, defined in the module, imported, or in the [prelude](#the-prelude). It refers to the nearest of these, so a parameter or a binding can shadow a definition. A pattern may not bind a name that is already bound in an enclosing scope, except for the next value of a name in a [block](#blocks). A name that could mean both a [member](#methods) and a definition is rejected.

A module defines a name once. A definition or a type may not have the name of something that the module imports or that is in the prelude, except that a type may have a constructor with the name of one in the prelude.

### Methods

The block of a declared type contains signatures, definitions and expectations. The definitions are the type's *members*, and a member whose first parameter can have the type is a *method*. Nothing outside the block can add a member to the type.

`x.m(y)` calls the member `m` of the type of `x`, with `x` before the other arguments. `T.m(x, y)` is the same call. A member without parameters is read as `T.name`. Inside the block, members are named without the type.

No import is needed to call a method. Fields and methods are separate: `p.count` reads a field, and `p.count()` calls a method.

### Derived members

In a block, the compiler writes the member for a signature without clauses. It must be one of these, for a declared type `T`, and every type that `T` contains must have the member too.

| Signature | The derived member |
| --- | --- |
| `equals : (T, T) -> Bool` | returns whether both have the same constructor with equal contents |
| `compare : (T, T) -> Order` | orders constructors as they are declared, then compares contents from left to right |
| `inspect : T -> Str` | returns the expression that creates the value, with its contents as their own `inspect` returns them |
| `hash_into : (T, h) -> h where Hasher(h)` | hashes the constructor's position, if there are several, and then the contents |

For a type with parameters, the signature must state the bounds, as in `equals : (Tree(a), Tree(a)) -> Bool where Equatable(a)`. Those of `hash_into` are `Hasher(h) & a.hash_into : (a, h) -> h`. A type that has `compare`, derived or not, also has the `equals` that follows from it, and may not define another.

```faun
Suit : [Clubs, Hearts, Spades].(
  compare : (Suit, Suit) -> Order
  inspect : Suit -> Str
)

expect Clubs < Spades & Hearts == Hearts
expect "${[Spades, Clubs].sort()}" == "[Clubs, Spades]"
```

### Members of other types

Tuples, records and rows have some of these members if what they contain has them, and declared types have those that their blocks define or derive.

| | `equals`, `inspect` | `hash_into` | `compare` |
| --- | --- | --- | --- |
| tuple | yes | yes | yes |
| record without `*` | yes | yes | no |
| row without `*` | yes | yes | no |

Tuples are compared from left to right. A record is inspected and hashed in the order of its fields' names, by their bytes. A tag is hashed by its name and then its contents, so its hash is the same in every row.

## Patterns

| Pattern | Matches |
| --- | --- |
| `name` | anything, and binds it |
| `_` | anything |
| `3`, `-1`, `'a'` | that number |
| `0..9`, `'a'..'z'`, `10.._`, `_..-1` | a number in the range, both ends included |
| `"text"` | that string |
| `==name` | a value equal to one already bound or defined |
| `Tag`, `Node(p, q)` | that constructor or tag, with contents that match |
| `(p, q)` | a tuple |
| `{x: p, y}` | a record with exactly these fields; `y` is short for `y: y` |
| `{x: p, *}` | a record with these fields, and perhaps others |
| `[]`, `[p, q]` | a list of that length |
| `[p, *rest]`, `[*init, p]`, `[p, *, q]` | a list with these ends; `rest` is a list, perhaps empty |
| `p \| q` | whatever either matches |
| `name is p` | whatever `p` matches, and binds the whole to `name` |

There are no other patterns. A pattern has the type of the value that it is matched with. A lowercase name in a pattern always binds. The patterns of a clause, or of a lambda's parameters, count as one pattern, and a pattern binds each name once. The alternatives of `p | q` are tried from left to right, and they bind the same names at the same types. After `is`, alternatives need parentheses.

A list pattern contains at most one `*`, and a string pattern no interpolation. There is no pattern for a decimal numeral. A range has at least one end, and its first is not above its last. `==name` uses the `equals` of the value's type, and may refer to a name bound further left in the same pattern. It may not appear in an alternative of `p | q`, or be the whole of a pattern after `is` or in an arm.

```faun
kind : List(Nat) -> Str
kind([]) -> "empty"
kind([x]) -> "only ${x}"
kind([x, *_, ==x]) -> "starts and ends with ${x}"
kind(all is [0 | 1, *rest]) -> "a bit, then ${rest.size()} of ${all.size()}"
kind(_) -> "other"

expect [[], [4], [4, 5, 4], [1, 5], [7, 3]].map(kind)
  == ["empty", "only 4", "starts and ends with 4", "a bit, then 1 of 2", "other"]
```

### Coverage

The clauses of a function, and the arms of an `is`, must cover every value that can reach them. A clause or arm that is covered by those before it is rejected.

`==name` covers nothing, and neither does a clause or arm with guards unless its last guard is an `else`. All other patterns cover what they match, except that no number of numerals, ranges or strings covers a type, and a numeral or range is compared with those before it one at a time. A compiler need not reject a numeral or range that is covered in another way, such as by `Succ(n)`. A constructor or tag that carries a `[]`, such as the `Error` of a `Result(a, [])`, may be covered and need not be. This applies to `[]` itself, and not to a declared type without values or to a type that contains one.

A function without a signature that names tags and has no catch-all accepts exactly those tags.

### Patterns that always match

A pattern that binds with `=`, or that is the parameter of a lambda, must match every value of its type. It must cover its type by the rules above. In a type of circles and squares only, `(Circle(n) | Square(n)) = shape` does. The alternatives of a lambda's parameter need parentheses. A binding cannot contain `name is p`.

## Expressions

### Operators

An operator calls a method of its left operand's type.

| Precedence | Operators | Method |
| --- | --- | --- |
| 8 | prefix `-` `!` | `neg` `not` |
| 7 | `*` `/` `%` | `mul` `div` `mod` |
| 6 | `+` `-` | `add` `sub` |
| 5 | `<<` `>>` | `shift_left` `shift_right` |
| 4 | `==` `!=` | `equals` |
| 4 | `<` `<=` `>` `>=` | `compare` |
| 3 | `is` | none |
| 2 | `&` | `and` |
| 1 | `\|` `^` | `or` `xor` |

A higher number binds tighter. Calls, field access and `?` bind tighter than any operator, so `-x.abs()` is `-(x.abs())`. Infix operators group from the left.

Some pairs have no order between them, and are rejected without parentheses: `^` next to `&` or `|`, a shift next to arithmetic, `&`, `|`, `^` or another shift, a comparison whose operand is a comparison or an `is`, and an `is` whose left operand is an `is`. `a < b is p` is `(a < b) is p`.

Both operands of an infix operator have the same type, except that the right operand of a shift has the type its method requires. `a != b` is the negation of `a == b`. The comparisons test the `Order` that `compare` returns. The result of any other operator has the type its method returns.

On `Bool`, `&` and `|` evaluate their right operand only if the left does not decide the result. On other types they evaluate both.

### Calls and functions

A call passes every argument, in order. The name of a function, a constructor or a tag that carries values, or `T.name`, can be called or passed as an argument. That of a function, or `T.name`, can also begin a [record builder](#record-builders). None of them may appear anywhere else.

A *lambda*, `|x, y| body`, is always a whole argument of a call. It has one or more parameters, each a pattern that always matches. Its body extends as far as it can, and may use the names around the lambda.

A *section* begins with a dot. `.a.b()` is the lambda `|x| x.a.b()`, and it is a whole argument. No operator may follow it.

```faun
expect [3, 4].map(|n| n * n) == [9, 16]
expect ["a ", " bc"].map(.trim().size()) == [1, 2]
expect ["1", "x"].map(Nat.from_str) == [Ok(1), Error(Malformed)]
```

### Records

`{x: 1, y}` creates a record, with `y` short for `y: y`. `{x: 1, *r}` is a copy of the record `r` with `x` replaced. It can neither add a field nor change a field's type. A path, as in `{cpu.pc: 0, *machine}`, replaces a field of a field. It goes through records only, and an update may not name both a field and a part of it.

`r.x` reads a field. If `r` has a declared type whose one constructor has the name of the type and contains only a record, as with `Point : {x: Nat, y: Nat}`, then `r.x` reads that record's field wherever the constructor is visible. An update of such a value names the constructor: `Point({x: 1, *p})`. If nothing in the definition decides the type of `r`, then `r` is a record. In the block of a type that contains a record, reading one of its fields decides that `r` has that type.

### Record builders

`f.{a: x, b: y, c: z}` combines values with the function `f` and returns a record of the fields. The values are evaluated first, in the order written. `f` then combines the first two, and its result with each of the others in turn. Every call passes two values and a function that combines their contents.

There are two fields or more. The value of a field named `_` is combined and left out of the record. `f` is a name or `T.name`.

```faun
parse_size : (Str, Str) -> Result({width: Nat, height: Nat}, _)
parse_size(width, height) -> Result.map2.{
  width: Nat.from_str(width),
  height: Nat.from_str(height),
}

expect parse_size("3", "4") == Ok({width: 3, height: 4})
expect parse_size("3", "x") == Error(Malformed)
```

### Strings and lists

An interpolation inserts a `Str` as it is, and any other value as the `Str` that its `inspect` returns. `[a, *xs, b]` is a list with the elements of the list `xs` between `a` and `b`. Any number of lists may be copied into one, each named after its own `*`.

### Conditions

`if c then x if d then y else z` evaluates its conditions in order, and then the one result it chose. Each condition is a `Bool`, and all results have the same type. There is no `else if`. An `if` that is itself an operand, a condition, the value of a `return`, or a result, whether of an `if` or of an [arm](#tests), needs parentheses.

A clause may have *guards* of the same form in place of `->`, and may omit the `else`. If no guard is true, the next clause is tried. If several alternatives of a pattern match, the first guard is tried with each in turn, then the second guard, and so on.

```faun
sign : Int -> Str
sign(n)
  if n < 0 then "negative"
  if n > 0 then "positive"
sign(_) -> "zero"

expect sign(-3) == "negative" & sign(0) == "zero"
```

### Tests

`x is p` is `True` if the pattern `p` matches `x`, and `False` otherwise. The names that `p` binds are in scope only:

- to the right of an `&` that follows the test,
- in the `then` or the `return` that it decides,
- in the rest of the block, after `x is p else return y`.

If several alternatives of `p` match, the names are those of the first, and what follows an `&` does not try the others. Only guards do that.

After `a | b`, only the names that both sides bind are in scope. The names of a test inside a block of several lines are in scope only there. The same applies to a test after `!` or inside a larger expression, such as an argument.

A name that was bound on one side of a `|`, after a `!` or inside a larger expression cannot be used in the rest of the line, or in what its condition decides, even if a definition is spelled the same. After tests joined only by `&`, the `else` and the lines that follow can use the definition.

```faun
parse_port : Str -> Result(Nat, [NotAPort])
parse_port(line) ->
  if line.split_once("=") is Ok({before: "port", after})
    & Nat.from_str(after) is Ok(n)
    & n < 65536
  then Ok(n)
  else Error(NotAPort)

expect parse_port("port=8080") == Ok(8080)
expect parse_port("port=70000") == Error(NotAPort)
```

`x is ( … )` with *arms* chooses among them. An arm is a pattern, perhaps guards, `then` and a result. The value is the result of the first arm that matches and whose guard is true. An arm after the first may not begin with `-` or `==`. The whole needs parentheses if a tighter operator, a `.` or a `?` follows it, as in `(x is ( … ))?`.

### Blocks

A block is one or more lines in parentheses, and may appear wherever an expression may. Its value is that of its last line, or `{}` if the last line is a binding or an early return. The other lines may be bindings, [effects](#effects), early returns, `e?` if its value is `{}`, and `if` or `is` lines whose every branch is one of these or `{}`. A line that is any other expression except a call of `dbg` is rejected, since its value would be unused.

`pattern = expression` binds the names of the pattern from the next line to the end of the block.

A line may bind a name that is already bound only to give it its next value. The expression must name the earlier value. One computed from it on a line above does not count, so `{a, b} = f(a, b)` is accepted, but not `r = f(a, b)` and then `{a, b} = r`. The type may change, and other values that contain the earlier value keep it.

```faun
rolls : Nat -> (Nat, Nat)
rolls(seed) -> (
  (seed, first) = next(seed)
  (_, second) = next(seed)
  (first, second)
)

next : Nat -> (Nat, Nat)
next(seed) -> (seed * 5 + 1, seed % 6 + 1)

expect rolls(1) == (2, 1)
```

The line must belong to the block that bound the name, not to a branch, a block or a lambda inside it. A parameter belongs to the block that is the function's body, and a name bound by a test to the block where it is in scope.

### Early return

| Line | Returns `x` |
| --- | --- |
| `c else return x` | if `c` is false; the names `c` binds are in scope below |
| `if c return x` | if `c` is true |
| `p return x`, as an arm without guards | if the arm is chosen |

They return from the innermost lambda, or else from the clause, value definition or expectation. The first two are lines of a block. The block, or the `is` that has the arm, may appear only as a body, a line, or the value of a binding or a `return`, and in the branches and arms of these. `x` may be a block, which does something first: `c else return (_ = file.close!() x)`.

`e?`, where `e` is a `Result`, is the value in an `Ok`. For an `Error` it returns early with that `Error`. The body must therefore return a `Result`. Where `?` may appear is stated under [steps](#steps).

## Evaluation

Evaluation is strict. The arguments of a call are evaluated before its body, and the lines of a block in order. Only clauses, `if`, `is`, early returns, and `&` and `|` on `Bool` choose what is evaluated.

An expression without effects has the same value each time it is evaluated with the same names bound to the same values.

### Work that may be skipped

A value is *needed* in these cases:

- an effect of the target receives it,
- it is the result of `main!` or of an expectation,
- it decides whether an effect runs, or which clause, branch or arm produces a needed value,
- a needed value is computed from it.

A compiler may evaluate an expression without effects later than it is written, or skip it if its value is not needed, even if it would never have returned. An effect therefore waits for the conditions that decide whether it runs and for the values it receives, and for no other expression without effects. A compiler may not skip an effect or a call of type `[]`. It may not evaluate an expression that might not return and that strict evaluation does not reach, with two exceptions: the expression of a value definition, and work on input that an effect such as `read_lines!` is still reading, which may be done before the effect ends.

### Values defined once

The expression of a value definition is evaluated at most once in a run, or once for each type if its signature has variables. It is unspecified when this happens, and whether it happens for a definition that the run does not need.

A value definition that needs itself, directly or through others, is rejected:

```faun,rejected
width = height + 1
height = width - 1
```

Here one definition needs another if it always uses it, for example as its whole value, as an operand, as a condition, as the receiver of a method, or as what a constructor, a list, a record or a string contains. These uses do not count:

- a use that may not happen, because it is after an early return, or in a lambda, a branch, an arm or the right operand of `&` or `|`,
- an argument of a function,
- a use in the body of a function that the definition calls.

A cycle of such uses is accepted, and does not return if it is evaluated.

### Tail calls

A call is in *tail position* if its result is the result of the calling function. A body and the value of a `return` are in tail position. Where a block is in tail position, so is its last line. The same applies to the results of an `if` or `is`, and to the right operand of `&` or `|` on `Bool`.

A call in tail position uses no stack. Any number may follow one another, between any functions. How deep other calls can nest is unspecified.

### Arithmetic

No operation on the standard library's numbers stops the program. Each returns a value for every operand.

| Type | Values | Out of range |
| --- | --- | --- |
| `Nat` | 0, 1, 2 and so on, without limit | a subtraction returns `0` |
| `Int` | the integers, without limit | never happens |
| `U8`, `U16`, `U32`, `U64` | the integers modulo 2<sup>8</sup>, 2<sup>16</sup>, 2<sup>32</sup>, 2<sup>64</sup> | wraps |
| `F32`, `F64` | IEEE 754 binary32 and binary64 | an infinity |

For integers, `a / 0` is `0` and `a % 0` is `a`. For all `a` and `b`, `a == (a / b) * b + a % b`, and the remainder is not negative unless `b` is `0`. A word shifted by its width or more is `0`.

For floats, `+`, `-`, `*`, `/`, `sqrt`, `fma`, `sin` and `cos` return the exact result rounded once to the nearest value, with ties to even, on every target. There is one NaN. `==` and `<` follow the total order of IEEE 754, in which `-0.0` is less than `0.0`, and the NaN is equal to itself and greater than every other value.

```faun
expect -7 / 3 == -3 & -7 % 3 == 2
expect 7 / 0 == 0 & 7 % 0 == 7
expect U8.wrap(250) + 10 == 4
expect 0.0 / 0.0 == F64.nan & -0.0 < 0.0
```

## Effects

A function whose name ends in `!` is an effect. Its type has `=>` in place of `->`, and it has at least one parameter. A definition that calls an effect must itself be one. A value definition and an expectation cannot call one.

A parameter takes an effect, or a lambda that calls one, only if its type has `=>` and its name ends in `!` or is `_`. Such a parameter takes functions without effects too. Unless it is `_`, it makes its definition an effect.

### Steps

Calls of effects and uses of `?` are *steps*. They run in the order they are written, except that the operands and arguments of a step run before it. The fields of a record run in written order. An effect that is reached runs exactly once.

Neither an effect nor `?` may appear to the right of `&` or `|`, whatever the type, or in a guard.

A call of an effect that is a line of its own discards its result, and so does one with a `?` after it. The result may not contain a [resource](#resources). `_ = e` discards any value but a function or a resource.

### Capabilities

A program interacts with the outside world through the `Host` that `main!` receives. Its fields are *capabilities*, such as `stdout` and `files`. Only the target can create a capability, so a function can use only those it was passed. Capabilities can be copied, and cannot be compared or inspected.

Targets differ in what their `Host` offers. Using something that the target lacks is rejected.

### Resources

A *resource* is a value that has to be released, such as an open file. Its type belongs to the target and has a method `close!` or `release!`. A type that contains a resource is a resource too, and a program cannot declare one otherwise.

A function *consumes* a resource that it is passed, or that it creates, if it does one of the following with it:

- passes it to `close!`, `release!`, or another function that consumes it,
- returns it,
- puts it in a value or binds it to another name, which then contains the resource,
- matches the value that contains it with a pattern that names the resource. Such a pattern may not name the whole value too.

Any other use *borrows* it, such as a match with `_` in its place. Whether a parameter is borrowed or consumed is inferred from the function's body and does not appear in its type. A function that consumes a parameter on one path must consume it on all, also on those that never return. A change to the body of a function can therefore make its callers invalid.

A resource is consumed exactly once on every path, and not used afterwards. A path that ends in a call of type `[]` must have consumed the resources that the function created. A function cannot use `?` while it has a resource that it must still consume. A lambda can borrow a resource from outside it, but not consume it. A guard cannot consume one.

```faun,rejected
import faun.host {Files}

read! : (Files, Str) => Result(Str, _)
read!(files, path) -> (
  file = files.open!(path)?
  text = file.read_text!()?
  _ = file.close!()
  Ok(text)
)
```

`close_after!(file, use!)`, from the module `faun`, calls `use!` with the resource and then closes it, whatever `use!` returned:

```faun
import faun {close_after!}
import faun.host {Files}

read! : (Files, Str) => Result(Str, _)
read!(files, path) -> close_after!(files.open!(path)?, .read_text!())
```

## Modules

Each file with the extension `.fn` is a module. A *package* is a root module and the modules it imports, directly or not. The root's folder is the package's folder.

### Imports

`import a.b {f, g: h, T, U.*}` brings definitions of another module into scope. The path is relative to the package's folder, and names either `a/b.fn` or `a/b/b.fn`. Having both is rejected. If the first part of the path is the name of a [dependency](#packages), `import dep {f}` reads the root module of that package, and `import dep.m {f}` a module that it exports. An import whose path names both a module and a dependency is rejected, unless they are the same file.

`g: h` renames `g` to `h`, which must be the same kind of name, with a `!` if and only if `g` has one. A list names each thing once. `U.*` imports a type with its constructors, so `U` is not listed beside it. A [tag](#constructors-and-tags) belongs to no module and is never imported. A constructor can also be imported by itself. With `T` alone, a constructor that is also named `T` comes with it, if it is exported, and the others are written `T.Name`. `T: U` renames that constructor too, and `T.*: U` renames only the type.

`import a.b` without braces binds the name `b`, which the module can then export. It does not bring `b.f` into scope. Modules may not import each other in a cycle.

### Exports

`export { … }` lists what other modules can import, which may include names that the module itself imports. Everything else in the module is private. Values of a type exported as `T.*` can be created, matched and read anywhere. A type exported as `T` is *sealed*: other modules can name it and call its methods, but only its own can use its constructors or read its fields. Constructors can be exported only with their type.

Only what the root module exports can be imported by other packages. That may include modules.

### The prelude

Every module has these without an import:

- the types `Bool`, `Order` and `Result`, with their constructors
- the types `Nat`, `Int`, `U8`, `U16`, `U32`, `U64`, `F32`, `F64`, `Str`, `List`, `Map`, `Set`, `SortedMap`, `SortedSet`, `Duration`, `Timestamp` and `Mixer`
- the bounds `Equatable`, `Ordered`, `Printable`, `Hashable` and `Hasher`
- the function `dbg`, for looking at values while debugging

The rest of the standard library is imported from `faun`, and what the target offers from [`faun.host`](/host/).

`dbg(e)` has the value of `e`, whose type must have `inspect`. A compiler may also report the value to whoever is debugging the program. This is not an effect, so `dbg` can be called anywhere. It cannot be passed as an argument.

The rules of the language refer to three declarations of the prelude:

```
Bool : [False, True]
Order : [Lt, Eq, Gt]
Result(a, e) : [Ok(a), Error(e)]
```

### Packages

The root module may begin with one header, `package { … }`, and no other module may have one. Both of its fields are optional.

| Field | Contents |
| --- | --- |
| `faun: "0.1"` | the version of the language that the package is written for; a compiler rejects a newer one than its own |
| `uses: {name: "…"}` | the packages it depends on, each a URL, or a path that is looked up from the root's folder as an import's is, under names that it chooses, other than `faun` |

With `uses: {json: "../json"}`, the root module of `json` is `../json.fn` or `../json/json.fn`.

A URL begins with `https://` and locates an archive of the package, whose root module is `main.fn`. It ends in the hash of the archive, and an archive with another hash is rejected. The package's version, `MAJOR.MINOR.PATCH`, may be another part of the URL. URLs that differ only in the version and the hash are versions of one package, and a URL without a version is a package of its own. The [notes on modules](https://github.com/faun-lang/faun/blob/main/docs/language/modules.md) describe the format.

Two versions of a package are *compatible* if they have the same major number, and for major number 0 the same minor number. Of compatible versions, a build uses the highest that any header names. If the header of the program's own root names a lower one of them, the program is rejected. Versions that are not compatible are separate packages.

### Expectations

`expect e`, where `e` is a `Bool`, states that `e` is true. It appears at the top level or in a type's block, and can use every name that its module can. It is not part of the program that is built. `e` may not contain a `?` that would return from it. `faun test` evaluates the expectations of a package, but not those of the packages it depends on, and reports those that are false.

## Programs

A program is a package whose root module defines `main!`, of type `Host => []`. Running the program calls it. Since `[]` has no values, `main!` cannot return: each path ends in `host.exit!`, or in another call of type `[]`, or does not end.

`host.exit!(status)` ends the program with a status from 0 to 255. On targets that have an exit status, a program that runs out of memory exits with 2, and one that runs out of stack exits with 3. On WebAssembly, the engine that runs the program ends one that is out of stack, in its own way.

### Limits

A definition may not call itself, directly or through others, at types that grow with every call, because it is compiled separately for each set of types. For the same reason it may not pass itself, directly or through others, a lambda that uses the function it received as a parameter.

```faun,rejected
nest : (a, Nat) -> Nat
nest(_, 0) -> 0
nest(x, depth) -> 1 + nest([x], depth - 1)

expect nest("egg", 3) == 3
```

A compiler may limit the size of a file, the depth to which an expression, a pattern or a type nests, the exponent of a decimal numeral and the number of parts in an alias. It rejects a program that exceeds a limit.

## Grammar

Quoted terminals are spelled as shown. The others are tokens: `NAME`, `EFFECT` and `TYPE` are the three kinds of [name](#names), `NUMBER`, `DECIMAL` and `CHAR` are [numerals](#numerals) and characters, and the `STR` and `INTERPOLATION` tokens are the parts of a string. `CALL_PAREN` is a `(` directly after an operand. `[ ]` marks an optional part and `{ }` a repeated one.

One token of lookahead is enough to parse the grammar. Patterns are read as expressions, so the grammar allows some forms that the rules above reject, and it does not express the precedence of operators.

{{ grammar() }}
