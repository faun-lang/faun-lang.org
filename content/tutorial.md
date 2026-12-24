+++
title = "Tutorial"
template = "guide.html"
+++

Faun is a small language for programs that read some input and produce some output, such as command-line tools and scripts. It compiles to a native executable. It has no loops, no exceptions and no variables that change. This page teaches it by writing one program, which reads a log of the food that came into a pantry and went out of it, and prints what is left in it.

You should have written a little code before, in any language. Every example that passes has an *open* link, which loads it in the [playground](@/play.md) for you to run and change. To follow along on your own machine, [install Faun](@/_index.md#install) and save each example as `main.fn`.

## A first program

```faun
main!(host) -> (
  host.println!("The pantry is empty.")
  host.exit!(0)
)
```

```console
$ faun run main.fn
```

A program starts at `main!`. It is passed `host`, which stands for the machine the program runs on, and through `host` it can print, read files and look at the clock. The two lines in the parentheses run in order. The second ends the program with status 0, which means success. The `!` marks a function that does something besides returning a value, such as printing. [A later chapter](#the-outside-world) explains it.

The compiler reads the whole program before building any of it, so a misspelled name is found before anything is printed:

```faun,rejected
main!(host) -> (
  host.printn!("The pantry is empty.")
  host.exit!(0)
)
```

## Values

An `expect` line is a test: it states that something is true. `faun test main.fn` runs every one in the file, as the playground's *Test* button does.

```faun
expect 2 + 3 * 4 == 14
expect 7 / 2 == 3 & 7 % 2 == 1   # & is "and"
expect 1 == 2 | 2 == 2            # | is "or"
expect 2.pow(100) == 1267650600228229401496703205376
expect 7 != 8 & !(7 == 8)         # a ! in front is "not"
expect (7 == 7) == True
```

A `#` starts a comment, which the compiler ignores.

Every value has a type, which decides what you can do with it. The type of `7` is `Nat`, short for natural number: a whole number, as large as you like and never negative. Division by zero returns zero, so `7 / 0` is `0`.

Negative numbers have the type `Int`. A plain `3` can be either, and the compiler decides by looking at what the number is used with. The two sides of `==` have the same type, so in `expect 3 - 5 == -2` the `-2` makes the 3 and the 5 `Int`s too, and the line passes. In `expect 3 - 5 == 0` they are `Nat`s, and the compiler rejects the line because no `Nat` is below zero.

A number with a decimal point is an `F64`, which is a float of 64 bits. Number types do not mix, so `7 / 2.0` is rejected until you convert the `7`.

```faun
expect 7.0 / 2.0 == 3.5
expect F64.round_of_nat(7) / 2.0 == 3.5
```

Text goes in double quotes and has the type `Str`. `${…}` inserts a value. A list goes in square brackets, and all of its elements have the same type.

```faun
dozen = 12

expect "${dozen} eggs" == "12 eggs"
expect "eggs".size() == 4
expect "eggs and milk".split(" and ") == ["eggs", "milk"]
expect ["eggs", "milk"].contains("milk")
expect [12, 6, 6].sum() == 24
```

`dozen = 12` gives a value a name. The dot in `"eggs".size()` calls a function that belongs to the type of the value before it. Such functions are called methods, and [the standard library](/library/) lists those of every type. `size` counts bytes: one for an English letter, maybe more for others.

To look at a string byte by byte, use `to_utf8`, which returns its bytes as a list of numbers. `'e'` is the number for the letter e.

```faun
expect "egg".to_utf8() == ['e', 'g', 'g']
expect 'e' == 101
```

When an expectation is false, the report shows the value of each part beneath it.

```faun,fails
expect "eggs, milk".split(",") == ["eggs", "milk"]
```

The list has a space in front of `milk`, since the string was split at the comma alone.

## Functions

```faun
format_row : (Str, Nat) -> Str
format_row(item, count) -> "${item}: ${count}"

expect format_row("eggs", 12) == "eggs: 12"
```

The second line defines `format_row`. The names in parentheses are its parameters, and the expression after the arrow is its result. The first line is its signature, which says that `format_row` takes a `Str` and a `Nat` and returns a `Str`.

You can usually omit a signature, since the compiler infers the types. Write one anyway for a function that others will read. The compiler checks the body against it, and a mistake is then reported where you made it instead of somewhere that calls the function.

A body with several steps goes in parentheses. Its last line is the result, and the lines before it can name values.

```faun
format_row : (Str, Nat) -> Str
format_row(item, count) -> (
  dots = ".".repeat(12 - item.size())
  "${item} ${dots} ${count}"
)

expect format_row("eggs", 12) == "eggs ........ 12"
expect format_row("flour", 1) == "flour ....... 1"
```

An `if` chooses between values. Its conditions are evaluated from the top, and the first that is true decides the result. There is no `else if`, because each `if` after the first already means that.

```faun
describe_count : Nat -> Str
describe_count(count) ->
  if count == 0 then "none"
  if count == 1 then "one"
  else "${count}"

expect describe_count(0) == "none"
expect describe_count(12) == "12"
```

The same function can be written as several clauses. Each describes the arguments it accepts, and the first that matches is used.

```faun
describe_count : Nat -> Str
describe_count(0) -> "none"
describe_count(1) -> "one"
describe_count(count) -> "${count}"

expect describe_count(1) == "one"
```

## Patterns

The pantry's log has an entry on each line, such as `add 12 eggs` or `use 2 eggs`. Splitting a line at its spaces gives a list, and `is` compares a value with patterns, one after another.

```faun
describe : Str -> Str
describe(line) -> line.split(" ") is (
  ["add", count, item] then "${count} ${item} came in"
  ["use", count, item] then "${count} ${item} went out"
  _ then "no idea"
)

expect describe("add 12 eggs") == "12 eggs came in"
expect describe("eggs") == "no idea"
```

The first pattern matches a list of three elements that starts with `"add"`. It names the other two `count` and `item`. The pattern `_` matches anything.

Without that last line, some lists would match no pattern, and the compiler rejects the program:

```faun,rejected
describe : Str -> Str
describe(line) -> line.split(" ") is (
  ["add", count, item] then "${count} ${item} came in"
  ["use", count, item] then "${count} ${item} went out"
)
```

### Tags

If the program passed lines of text around, every function that received one would have to split it again. Instead, it can split each line once and then use a value such as `Add(12, "eggs")`. A capitalized word like `Add` is a *tag*, which can carry values and needs no declaration.

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

change : (Nat, Entry) -> Nat
change(current, Add(count, _)) -> current + count
change(current, Use(count, _)) -> current - count

expect change(12, Use(2, "eggs")) == 10
```

`Entry = […]` names a type. In a type, square brackets list the tags that a value may be, so an `Entry` is either an `Add` or a `Use`, each with a number and a string. If you add a tag for food that spoils, the compiler finds the code that has to change:

```faun,rejected
Entry = [Add(Nat, Str), Use(Nat, Str), Spoil(Nat, Str)]

change : (Nat, Entry) -> Nat
change(current, Add(count, _)) -> current + count
change(current, Use(count, _)) -> current - count
```

### Pairs and records

Parentheses group a few values, as in the pair `("eggs", 12)`. In a record, each value also has a name. A dot reads one of them, and `*` copies the rest from another record.

```faun
eggs = {item: "eggs", count: 12}

expect eggs.count == 12
expect {count: 10, *eggs} == {item: "eggs", count: 10}

swap : (Str, Nat) -> (Nat, Str)
swap(item, count) -> (count, item)

expect swap("eggs", 12) == (12, "eggs")
```

## Errors

`Nat.from_str` converts a string to a number. Its result is a tag that says whether this succeeded.

```faun
expect Nat.from_str("12") == Ok(12)
expect Nat.from_str("twelve") == Error(Malformed)
expect F64.from_str("2.5") == Ok(2.5)
expect ["eggs"].first() == Ok("eggs")
expect [1, 2].get(5) == Error(OutOfBounds)
```

The first two have the type `Result(Nat, [Malformed])`: what an `Ok` carries, then what an `Error` carries. Faun has no exceptions and no null, so a function that can fail returns a `Result`, and you cannot use the number without handling the `Error`.

A `?` after a `Result` evaluates to the value in an `Ok`. For an `Error`, the function stops there and returns that error. A function that uses `?` therefore returns a `Result` itself, so a plain value has to be wrapped in `Ok`.

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

parse : Str -> Result(Entry, _)
parse(line) -> line.split(" ") is (
  ["add", count, item] then Ok(Add(Nat.from_str(count)?, item))
  ["use", count, item] then Ok(Use(Nat.from_str(count)?, item))
  _ then Error(NotAnEntry(line))
)

expect parse("add 12 eggs") == Ok(Add(12, "eggs"))
expect parse("add some eggs") == Error(Malformed)
expect parse("eggs") == Error(NotAnEntry("eggs"))
```

The `_` in the signature tells the compiler to infer the errors. There are two, `Malformed` from `Nat.from_str` and your own `NotAnEntry`. A function that handles only one of them is rejected:

```faun,more,rejected
explain : Str -> Str
explain(line) -> parse(line) is (
  Ok(_) then "fine"
  Error(NotAnEntry(text)) then "what is `${text}`?"
)
```

`Malformed` does not say which line was at fault. To return an error of your own instead, test for the `Ok` and return early when the test fails:

```faun
parse_count : Str -> Result(Nat, [NotACount(Str)])
parse_count(text) -> (
  Nat.from_str(text) is Ok(count) else return Error(NotACount(text))
  Ok(count)
)

expect parse_count("12") == Ok(12)
expect parse_count("some") == Error(NotACount("some"))
```

If the condition before `else return` is true, the function continues, here with `count` as the name of the value in the `Ok`. Otherwise it returns the value after `return`.

## Repetition

Faun has no loops. A function repeats something by calling itself on a smaller part of the problem, which is called recursion.

```faun
total : List(Nat) -> Nat
total([]) -> 0
total([first, *rest]) -> first + total(rest)

expect total([12, 6, 6]) == 24

double : List(Nat) -> List(Nat)
double([]) -> []
double([first, *rest]) -> [first * 2, *double(rest)]

expect double([12, 6]) == [24, 12]
```

The pattern `[first, *rest]` separates the first element from the others. `rest` is a list, which is empty if there are no others. Each call receives a shorter list, until the empty one ends the recursion. In a value, the same `*` copies the elements of a list into a new one.

You will seldom need to write recursion, because lists have methods for the usual cases. Most of these take a function. Pass the name of one, such as `Nat.from_str`, or write a lambda, such as `|n| n * 2`, with its parameters between the bars.

```faun
counts = [12, 0, 6]

expect List.range(3) == [0, 1, 2]
expect counts.map(|n| n * 2) == [24, 0, 12]
expect counts.keep_if(|n| n > 0) == [12, 6]
expect counts.fold(0, |sum, n| sum + n) == 18
expect ["12", "6"].try_map(Nat.from_str) == Ok([12, 6])
expect ["12", "six"].try_map(Nat.from_str) == Error(Malformed)
```

`fold` starts with `0` as the sum, and for each element the function returns the next sum. `try_map` calls a function that can fail, and stops at the first `Error`.

A call that waits for the result of another uses some stack memory in the meantime, so a program whose calls nest too deeply runs out of it. The compiler can often avoid this, but promises it only for a [tail call](@/spec.md#tail-calls), which is the last thing a function does. Such calls can repeat forever.

## Keeping count

A `Map` finds a value by its key. The pantry's stock is a map from the name of a food to how many there are, and `Map.of_list` creates one from a list of pairs.

```faun
stock = Map.of_list([("eggs", 12), ("milk", 1)])
later = stock.insert("eggs", 10)

expect later.get("eggs") == Ok(10)
expect stock.get("eggs") == Ok(12)
expect stock.get("flour") == Error(Missing)
```

`insert` returned a new map and left `stock` as it was. A value never changes, so a function that you pass a map to cannot change yours. If the program reads `stock` again, as this one does, `insert` has to copy all of the map's entries. If it does not, `later` reuses the memory of `stock`, and only the count of the eggs is written.

`apply` returns the stock after an entry.

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

apply : (Map(Str, Nat), Entry) -> Map(Str, Nat)
apply(stock, Add(count, item)) -> stock.update_or(item, 0, |current| current + count)
apply(stock, Use(count, item)) -> stock.update_or(item, 0, |current| current - count)

eggs = Map.of_list([("eggs", 3)])

expect apply(eggs, Add(12, "eggs")) == Map.of_list([("eggs", 15)])
expect apply(eggs, Use(5, "eggs")) == Map.of_list([("eggs", 0)])
```

`update_or` changes the value at a key, starting from `0` where the key is missing. In the last expectation, five eggs are used out of three and the stock is `0`, because subtraction on a `Nat` stops at zero when the program runs. An error would be more useful:

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

apply : (Map(Str, Nat), Entry) -> Result(Map(Str, Nat), _)
apply(stock, Add(count, item)) -> Ok(stock.update_or(item, 0, |current| current + count))
apply(stock, Use(count, item)) -> (
  current = stock.get(item).ok_or(0)
  current >= count else return Error(NotEnough(item, current))
  Ok(stock.insert(item, current - count))
)

eggs = Map.of_list([("eggs", 3)])

expect apply(eggs, Use(2, "eggs")) == Ok(Map.of_list([("eggs", 1)]))
expect apply(eggs, Use(5, "eggs")) == Error(NotEnough("eggs", 3))
expect apply(eggs, Use(1, "milk")) == Error(NotEnough("milk", 0))
```

`ok_or(0)` returns `0` in place of an error.

## The outside world

None of these functions can print. Here is one that tries:

```faun,rejected
import faun.host {Host}

format_row : (Host, Str, Nat) -> Str
format_row(host, item, count) -> (
  host.println!("a row for ${item}")
  "${item}: ${count}"
)
```

A function whose name ends in `!` is called an effect. It may print, read a file, or do anything else that a later call or another program could notice. Only effects can call effects. A function without the `!` is called pure. It depends on nothing but its arguments, so `format_row("eggs", 12)` is the same text whenever you call it.

Printing also needs `host`, and only `main!` receives it from the system. Any other function has to be passed `host`, or a part of it such as `host.stdout`. A library function that you pass only a `Str` cannot open your files. (If the output cannot be written, `println!` ends the program with status 1.)

Many programs read some text, compute a result and print it. For these there is `try_run_stdin!`:

```faun
greet : Str -> Str
greet(name) -> "Hello, ${name.trim()}!"

expect greet("Ana\n") == "Hello, Ana!"

main!(host) -> host.try_run_stdin!(|{stdin, *}| Ok(greet(Str.from_utf8(stdin)?)))
```

```console
$ echo Ana | faun run main.fn
```

It reads all the input sent to the program, and passes your function a record. The pattern `{stdin, *}` matches that record, names its field `stdin` and ignores the others. The field contains bytes, which are numbers below 256, and `Str.from_utf8` converts them to a `Str` or returns an error. The text includes the line break after `Ana`, which `greet` trims. Your function returns a `Result`, and `try_run_stdin!` prints the value in the `Ok`, or else the error, and ends the program.

### The whole pantry

`report` combines the functions of the earlier chapters. `try_fold` starts from an empty map and applies one entry after another, until one fails.

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

parse : Str -> Result(Entry, _)
parse(line) -> line.split(" ") is (
  ["add", count, item] then Ok(Add(Nat.from_str(count)?, item))
  ["use", count, item] then Ok(Use(Nat.from_str(count)?, item))
  _ then Error(NotAnEntry(line))
)

apply : (Map(Str, Nat), Entry) -> Result(Map(Str, Nat), _)
apply(stock, Add(count, item)) -> Ok(stock.update_or(item, 0, |current| current + count))
apply(stock, Use(count, item)) -> (
  current = stock.get(item).ok_or(0)
  current >= count else return Error(NotEnough(item, current))
  Ok(stock.insert(item, current - count))
)

format_row : (Str, Nat) -> Str
format_row(item, count) -> (
  dots = ".".repeat(12 - item.size())
  "${item} ${dots} ${count}"
)

report : Str -> Result(Str, _)
report(log) -> (
  entries = log.lines().try_map(parse)?
  stock = entries.try_fold(Map.empty, apply)?
  rows = stock.to_list().map(|(item, count)| format_row(item, count))
  Ok(rows.join("\n"))
)

expect report("add 12 eggs\nadd 1 milk\nuse 2 eggs")
  == Ok("eggs ........ 10\nmilk ........ 1")
expect report("add 3 eggs\nuse 5 eggs") == Error(NotEnough("eggs", 3))

main!(host) -> host.try_run_stdin!(|{stdin, *}| report(Str.from_utf8(stdin)?))
```

```console
$ printf 'add 12 eggs\nadd 1 milk\nuse 2 eggs\n' | faun run main.fn
$ printf 'add 3 eggs\nuse 5 eggs\n' | faun run main.fn
$ printf 'add 3 eggs\nborrow a cup of sugar\n' | faun run main.fn
```

The compiler infers which errors `report` can return: `Malformed`, `NotAnEntry` and `NotEnough`.

## Files

An open file has to be closed, and the compiler checks that it is.

```faun,rejected
main!(host) -> (
  host.files.open!("pantry.log") is Ok(file) else return host.exit!(1)
  bytes = file.read_all!().ok_or([])
  host.println!("${bytes.size()} bytes")
  host.exit!(0)
)
```

With `_ = file.close!()` before the `host.println!`, it compiles. Closing the file twice is rejected as well, and so is reading from a closed file. On every path through the program, an open file must be closed once, or returned to a caller, which then has to close it.

A `?` between opening and closing would create a path on which the file stays open. `close_after!` avoids that. It takes an open file and a function that uses it, and closes the file whatever the function returns.

```faun
import faun {close_after!}
import faun.host {Files}

count_lines! : (Files, Str) => Result(Nat, _)
count_lines!(files, path) -> close_after!(files.open!(path)?, |file| (
  lines = file.read_lines!()?
  Ok(lines.size())
))

main!(host) -> (
  count = count_lines!(host.files, "pantry.log")
  host.println!("${count}")
  host.exit!(0)
)
```

```console
$ faun run main.fn
$ printf 'add 12 eggs\nuse 2 eggs\n' > pantry.log
$ faun run main.fn
```

`main!` passes on only `host.files`, so `count_lines!` can read and write files but cannot print or use the network. The type of an effect has `=>` in place of `->`. `Nat`, `Map` and the other types so far are available everywhere, while `Files` and `close_after!` have to be imported. [The host's pages](/host/) list what `host` has on each target.

## Your own types

Eggs are counted, but flour is weighed. A declaration creates a new type for an amount, with a colon in place of the `=` that only names a type. The functions in the parentheses after it are its methods.

```faun
Amount : [Pieces(Nat), Grams(Nat)].(
  label : Amount -> Str
  label(Pieces(count)) -> "${count}"
  label(Grams(weight)) -> "${weight} g"
)

expect Grams(500).label() == "500 g"
expect [Pieces(12), Grams(500)].map(.label()) == ["12", "500 g"]
```

`.label()` is short for `|amount| amount.label()`.

A declared type can also contain a single value. The price of the milk is a number of cents, and as a `Nat` it could be added to a number of eggs by mistake.

```faun
Cents : Nat.(
  zero : Cents
  zero = Cents(0)

  add : (Cents, Cents) -> Cents
  add(Cents(a), Cents(b)) -> Cents(a + b)

  compare : (Cents, Cents) -> Order

  inspect : Cents -> Str
  inspect(Cents(count)) -> (
    rest = "${count % 100}"
    zeros = "0".repeat(2 - rest.size())
    "${count / 100}.${zeros}${rest}"
  )
)

prices = [Cents(349), Cents(129), Cents(80)]

expect Cents(349) + Cents(129) == Cents(478)
expect prices.sum() == Cents(558)
expect prices.max() == Ok(Cents(349))
expect "milk: ${Cents(129)}" == "milk: 1.29"
```

`Cents(349)` creates a value of the new type, and the pattern `Cents(a)` matches one and names the number in it. The operator `+` calls the method `add`, and `<` calls `compare`. There is no `mul`, so multiplying two prices is rejected. `sum` begins with the type's `zero`.

`compare` returns `Lt`, `Eq` or `Gt`, for less, equal and greater, which are the values of the type `Order`. Here it has a signature and no clauses, so the compiler writes it, by comparing the numbers inside. It can do so for a type that contains numbers, strings or tuples, but not a record, because the fields of a record have no order. It could write `inspect` as well, which decides how a value looks in a string, but then the milk would cost `Cents(129)`.

## Any type

The library's `sum` adds up a list of any type that has `zero` and `add`. Your own functions can be as general. This one has no signature, so the compiler infers what it requires:

```faun
double(x) -> x + x

expect double(21) == 42
expect double(1.5) == 3.0
```

A signature for it is `double : a -> a where a.add : (a, a) -> a`. The lowercase `a` stands for any type, so the first part says that the result has the type of the argument. The part after `where` says that this type must have a method `add`, which takes two values of the type and returns another. `Str` has none:

```faun,more,rejected
expect double("egg") == "eggegg"
```

Without a `where`, any type will do. The library's `List.size` is a `List(a) -> Nat`, since it only counts the elements.

## Several files

Every file is a module, and everything in it is private unless its `export` line lists it. Here is a module for the month by which something should be eaten:

```faun,month.fn
export {Month}

Month : Nat.(
  from_nat : Nat -> Result(Month, [NotAMonth])
  from_nat(number) ->
    if 1 <= number & number <= 12 then Ok(Month(number))
    else Error(NotAMonth)

  compare : (Month, Month) -> Order
  inspect : Month -> Str
)
```

`main.fn`, in the same folder, can import it by the name of its file:

```faun
import month {Month}

expect Month.from_nat(11) != Month.from_nat(12)
expect Month.from_nat(13) == Error(NotAMonth)
```

What `month.fn` exports is the type `Month`, but not the right to create one with `Month(…)` or to match one. Every month in the program has therefore passed the check in `from_nat`.

```faun,rejected
import month {Month}

expect Month(13) > Month(12)
```

If other files should create and match the values themselves, the line is `export {Month.*}`.

## What Faun leaves out

You have now seen enough to read most Faun programs. If you know another language, you may miss some things.

A method of a list replaces most loops, but one that no method covers has to become a function with a name of its own, which is longer to write.

A function can be passed to another and called, but it cannot be returned, or stored in a list or a record. The compiler therefore knows which function every call runs. If you want a table of actions, you have to write them as tags, with a function that says what each one does.

A subtraction on `Nat`s stops at zero, and a division by zero is zero, so a mistake can produce a plausible number. Use `checked_sub` where the result could be negative, and check a divisor that could be zero.

A program runs on one thread, and it cannot call a library written in C.

Since values never change and every call is known, the compiler can combine functions that you wrote separately. This one reads as if it built three lists:

```faun
squares : Nat -> Nat
squares(limit) ->
  List.range(limit).keep_if(|n| n % 2 == 1).map(|n| n * n).sum()

expect squares(10) == 165
```

It is compiled to one loop that builds none. Nothing in the language guarantees this. To see what a program allocates, run it with `faun census`.

## Where to go next

The pantry could take a third kind of entry, such as `spoil 2 eggs`. It could accept `add 12 brown eggs`, which is an error now because it has four words, with the pattern `["add", count, word, *words]`. An item with a name longer than eleven letters gets no dots, since `12 - item.size()` stops at zero. `stock.to_list().sort()` would sort the rows by name, where now they are in the order of the log.

The [standard library](/library/) has every type and method, with examples, and [the host](/host/) has what a program can do outside itself. The [examples](@/examples.md) are small, complete programs. The [specification](@/spec.md) states the rules exactly.
