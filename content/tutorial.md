+++
title = "Tutorial"
template = "guide.html"
+++

Faun is a small language for programs that turn some input into some output, such as command-line tools and scripts. It compiles to a native executable. It has no loops, no exceptions and no variables that change. This page teaches it by writing one program, which reads a log of the food that came into a pantry and went out of it, and prints what is left.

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

A program starts at `main!`. It is passed `host`, which stands for the machine the program runs on, and through `host` it can print, read files and look at the clock. The two lines in the parentheses run in order. The second ends the program with status 0, which tells whoever started it that all went well. The `!` marks a function that does something, such as print, and [a later chapter](#the-outside-world) says more about it.

The compiler reads the whole program before building any of it, so a misspelled name is found before anything is printed:

```faun,rejected
main!(host) -> (
  host.printn!("The pantry is empty.")
  host.exit!(0)
)
```

## Values

An `expect` line says that something is true. `faun test main.fn` checks every one in the file, as the playground's *Test* button does.

```faun
expect 2 + 3 * 4 == 14
expect 7 / 2 == 3 & 7 % 2 == 1   # & is "and"
expect 1 == 2 | 2 == 2            # | is "or"
expect 2.pow(100) == 1267650600228229401496703205376
expect 7 != 8 & !(7 == 8)         # a ! in front is "not"
expect (7 == 7) == True
```

A `#` starts a comment, which the compiler ignores.

Every value has a type, which decides what you can do with it. The type of `7` is `Nat`, short for natural number: a whole number, as large as you like and never negative. Subtraction on a `Nat` stops at zero.

```faun
expect 5 - 3 == 2
expect 3 - 5 == 0
```

Division by zero gives zero as well, so `7 / 0` is `0`.

Negative numbers have the type `Int`. A plain `3` can be either, and the compiler decides by looking at what the number is used with. The two sides of `==` have one type, so in `expect 3 - 5 == -2` the `-2` makes the 3 and the 5 `Int`s too, and the line passes.

A number with a decimal point is an `F64`, which is a float of 64 bits. Number types do not mix, so `7 / 2.0` is rejected until you convert the `7`.

```faun
expect 7.0 / 2.0 == 3.5
expect F64.round_of_nat(7) / 2.0 == 3.5
```

Text goes in double quotes and has the type `Str`. `${…}` puts a value inside it. A list goes in square brackets, and all of its elements have the same type.

```faun
dozen = 12

expect "${dozen} eggs" == "12 eggs"
expect "eggs".size() == 4
expect "eggs and milk".split(" and ") == ["eggs", "milk"]
expect ["eggs", "milk"].contains("milk")
expect [12, 6, 6].sum() == 24
```

`dozen = 12` gives a value a name. The dot in `"eggs".size()` calls a function that belongs to the type of the value before it. Such functions are called methods, and [the library](/library/) lists those of every type. `size` counts bytes: one for an English letter, maybe more for others.

To look at a text piece by piece, use `to_utf8`, which gives its bytes as a list of numbers. `'e'` is the number for the letter e.

```faun
expect "egg".to_utf8() == ['e', 'g', 'g']
expect 'e' == 101
```

When an expectation is false, the report shows the value of each part beneath it.

```faun,fails
expect "eggs, milk".split(",") == ["eggs", "milk"]
```

The list has a space in front of `milk`, since the text was split at the comma alone.

## Functions

```faun
row : (Str, Nat) -> Str
row(item, count) -> "${item}: ${count}"

expect row("eggs", 12) == "eggs: 12"
```

The second line defines `row`. The names in parentheses are its parameters, and what follows the arrow is its result. The first line is its signature, which says that `row` takes a `Str` and a `Nat` and gives back a `Str`.

You may usually leave a signature out, since the compiler works out the types. Write one anyway for a function that others will read. The compiler checks the body against it, and a mistake is then reported where you made it instead of somewhere that calls the function.

A body with several steps goes in parentheses. Its last line is the result, and the lines before it can give names to values.

```faun
row : (Str, Nat) -> Str
row(item, count) -> (
  dots = ".".repeat(12 - item.size())
  "${item} ${dots} ${count}"
)

expect row("eggs", 12) == "eggs ........ 12"
expect row("flour", 1) == "flour ....... 1"
```

An `if` chooses between values. Its conditions are tried from the top, and the first that is true decides. There is no `else if`, because each `if` after the first already means that.

```faun
amount : Nat -> Str
amount(count) ->
  if count == 0 then "none"
  if count == 1 then "one"
  else "${count}"

expect amount(0) == "none"
expect amount(12) == "12"
```

The same function can be written as several clauses. Each says what the arguments must look like, and the first that fits is used.

```faun
amount : Nat -> Str
amount(0) -> "none"
amount(1) -> "one"
amount(count) -> "${count}"

expect amount(1) == "one"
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

The first pattern fits a list of three elements that starts with `"add"`. It gives the names `count` and `item` to the other two. The pattern `_` fits anything.

Without that last line, some lists would fit no pattern, and the compiler rejects the program:

```faun,rejected
describe : Str -> Str
describe(line) -> line.split(" ") is (
  ["add", count, item] then "${count} ${item} came in"
  ["use", count, item] then "${count} ${item} went out"
)
```

### Tags

If the program passed lines of text around, every function that got one would have to split it again. Instead, it can split each line once and then use a value such as `Add(12, "eggs")`. A capitalized word like `Add` is a *tag*, which can carry values and needs no declaration.

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

change : (Nat, Entry) -> Nat
change(had, Add(count, _)) -> had + count
change(had, Use(count, _)) -> had - count

expect change(12, Use(2, "eggs")) == 10
```

`Entry = […]` gives a name to a type. In a type, square brackets list the tags that a value may be, so an `Entry` is either an `Add` or a `Use`, each with a number and a text. If you add a tag for food that spoils, the compiler finds the code that has to change:

```faun,rejected
Entry = [Add(Nat, Str), Use(Nat, Str), Spoil(Nat, Str)]

change : (Nat, Entry) -> Nat
change(had, Add(count, _)) -> had + count
change(had, Use(count, _)) -> had - count
```

### Pairs and records

Parentheses put a few values together, such as the pair `("eggs", 12)`. In a record, each value also has a name. A dot reads one of them, and `*` copies the rest from another record.

```faun
eggs = {item: "eggs", count: 12}

expect eggs.count == 12
expect {count: 10, *eggs} == {item: "eggs", count: 10}

swapped : (Str, Nat) -> (Nat, Str)
swapped(item, count) -> (count, item)

expect swapped("eggs", 12) == (12, "eggs")
```

## Errors

`Nat.from_str` turns text into a number, or reports that it is not one. Its result is a tag that says which.

```faun
expect Nat.from_str("12") == Ok(12)
expect Nat.from_str("twelve") == Error(Malformed)
expect F64.from_str("2.5") == Ok(2.5)
expect ["eggs"].first() == Ok("eggs")
expect [1, 2].get(5) == Error(OutOfBounds)
```

The first two have the type `Result(Nat, [Malformed])`: what an `Ok` carries, then what an `Error` carries. Faun has no exceptions and no null, so a function that can fail returns a `Result`, and you cannot reach the number without dealing with the `Error`.

A `?` after a result takes the value out of an `Ok`. If it finds an `Error`, the function stops there and returns that error. A function that uses `?` therefore returns a `Result` itself, so a plain answer has to be wrapped in `Ok`.

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

parsed : Str -> Result(Entry, _)
parsed(line) -> line.split(" ") is (
  ["add", count, item] then Ok(Add(Nat.from_str(count)?, item))
  ["use", count, item] then Ok(Use(Nat.from_str(count)?, item))
  _ then Error(NotAnEntry(line))
)

expect parsed("add 12 eggs") == Ok(Add(12, "eggs"))
expect parsed("add some eggs") == Error(Malformed)
expect parsed("eggs") == Error(NotAnEntry("eggs"))
```

The `_` in the signature asks the compiler to fill in the errors. It found two, `Malformed` from `Nat.from_str` and your own `NotAnEntry`. A function that handles only one of them is rejected:

```faun,more,rejected
explain : Str -> Str
explain(line) -> parsed(line) is (
  Ok(_) then "fine"
  Error(NotAnEntry(text)) then "what is `${text}`?"
)
```

`Malformed` does not say which line was at fault. To give an error of your own instead, test for the `Ok` and leave the function when it is not there:

```faun
counted : Str -> Result(Nat, [NotACount(Str)])
counted(text) -> (
  Nat.from_str(text) is Ok(count) else return Error(NotACount(text))
  Ok(count)
)

expect counted("12") == Ok(12)
expect counted("some") == Error(NotACount("some"))
```

If the condition before `else return` is true, the function continues, here with `count` as the name of what the `Ok` carried. Otherwise it returns the value after `return`.

## Repetition

Faun has no loops. A function repeats something by calling itself on a smaller part of the problem.

```faun
total : List(Nat) -> Nat
total([]) -> 0
total([first, *rest]) -> first + total(rest)

expect total([12, 6, 6]) == 24

doubled : List(Nat) -> List(Nat)
doubled([]) -> []
doubled([first, *rest]) -> [first * 2, *doubled(rest)]

expect doubled([12, 6]) == [24, 12]
```

The pattern `[first, *rest]` splits off the first element. `rest` is a list of the others, which is empty if there are none. Each call gets a shorter list, until the empty one ends it. The same `*` in a value puts the elements of a list into a new one.

This is called recursion. You will seldom need to write it, because lists have methods for the usual cases. Most of these take a function. That can be the name of one, such as `Nat.from_str`, or one written on the spot, such as `|n| n * 2`, with its parameters between the bars.

```faun
counts = [12, 0, 6]

expect List.range(3) == [0, 1, 2]
expect counts.map(|n| n * 2) == [24, 0, 12]
expect counts.keep_if(|n| n > 0) == [12, 6]
expect counts.fold(0, |sum, n| sum + n) == 18
expect ["12", "6"].try_map(Nat.from_str) == Ok([12, 6])
expect ["12", "six"].try_map(Nat.from_str) == Error(Malformed)
```

`fold` starts with `0` as the sum, and for each element the function turns the sum so far into the next. `try_map` calls a function that can fail, and stops at the first `Error`.

A call that waits for the result of another takes some memory in the meantime, so a program whose calls nest too deeply runs out of it. The compiler can often avoid this, but promises it only for a [tail call](@/spec.md#tail-calls), which is the last thing a function does. Such calls can repeat forever.

## Keeping count

A `Map` finds a value by its key. The pantry's stock is a map from the name of a food to how many there are, and `Map.of_list` makes one from a list of pairs.

```faun
stock = Map.of_list([("eggs", 12), ("milk", 1)])
later = stock.insert("eggs", 10)

expect later.get("eggs") == Ok(10)
expect stock.get("eggs") == Ok(12)
expect stock.get("flour") == Error(Missing)
```

`insert` returned a new map and left `stock` as it was. A value never changes, so a function that you pass a map to cannot alter yours. If the program reads `stock` again, as this one does, `insert` has to copy all of the map's entries. If it does not, `later` takes over the memory of `stock`, and only the count of the eggs is written.

The clauses of `applied` turn the stock before an entry into the stock after it.

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

applied : (Map(Str, Nat), Entry) -> Map(Str, Nat)
applied(stock, Add(count, item)) -> stock.update_or(item, 0, |had| had + count)
applied(stock, Use(count, item)) -> stock.update_or(item, 0, |had| had - count)

eggs = Map.of_list([("eggs", 3)])

expect applied(eggs, Add(12, "eggs")) == Map.of_list([("eggs", 15)])
expect applied(eggs, Use(5, "eggs")) == Map.of_list([("eggs", 0)])
```

`update_or` changes the value at a key, starting from `0` where the key is missing. In the last expectation, five eggs are used out of three and the stock is `0`, because subtraction on a `Nat` stops there. An error would be more useful:

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

applied : (Map(Str, Nat), Entry) -> Result(Map(Str, Nat), _)
applied(stock, Add(count, item)) -> Ok(stock.update_or(item, 0, |had| had + count))
applied(stock, Use(count, item)) -> (
  had = stock.get(item).ok_or(0)
  had >= count else return Error(NotEnough(item, had))
  Ok(stock.insert(item, had - count))
)

eggs = Map.of_list([("eggs", 3)])

expect applied(eggs, Use(2, "eggs")) == Ok(Map.of_list([("eggs", 1)]))
expect applied(eggs, Use(5, "eggs")) == Error(NotEnough("eggs", 3))
expect applied(eggs, Use(1, "milk")) == Error(NotEnough("milk", 0))
```

`ok_or(0)` gives `0` in place of an error.

## The outside world

None of these functions can print. Here is one that tries:

```faun,rejected
import faun.host {Host}

row : (Host, Str, Nat) -> Str
row(host, item, count) -> (
  host.println!("a row for ${item}")
  "${item}: ${count}"
)
```

A function whose name ends in `!` is called an effect. It may print, read a file, or do anything else that a later call or another program could notice. Only effects can call effects. A function without the `!` is called pure. It depends on nothing but its arguments, so `row("eggs", 12)` is the same text whenever you call it.

Printing also needs `host`, and only `main!` is given it. Any other function has to be passed `host`, or a part of it such as `host.stdout`. If you call a library and pass it only a `Str`, it cannot open your files. (If the output cannot be written, `println!` ends the program with status 1.)

Many programs read some text, compute, and print an answer. For these there is `try_run_stdin!`:

```faun
greeting : Str -> Str
greeting(name) -> "Hello, ${name.trim()}!"

expect greeting("Ana\n") == "Hello, Ana!"

main!(host) -> host.try_run_stdin!(|{stdin, *}| Ok(greeting(Str.from_utf8(stdin)?)))
```

```console
$ echo Ana | faun run main.fn
```

It reads all the input sent to the program, and passes your function a record. The pattern `{stdin, *}` takes the field `stdin` out of that record and ignores the others. The field holds bytes, which are numbers below 256, and `Str.from_utf8` turns them into text or an error. The text includes the line break after `Ana`, which `greeting` trims. Your function returns a `Result`, and `try_run_stdin!` prints what the `Ok` carries, or else the error, and ends the program.

### The whole pantry

`report` puts the functions of the earlier chapters together. `try_fold` starts from an empty map and applies one entry after another, until one fails.

```faun
Entry = [Add(Nat, Str), Use(Nat, Str)]

parsed : Str -> Result(Entry, _)
parsed(line) -> line.split(" ") is (
  ["add", count, item] then Ok(Add(Nat.from_str(count)?, item))
  ["use", count, item] then Ok(Use(Nat.from_str(count)?, item))
  _ then Error(NotAnEntry(line))
)

applied : (Map(Str, Nat), Entry) -> Result(Map(Str, Nat), _)
applied(stock, Add(count, item)) -> Ok(stock.update_or(item, 0, |had| had + count))
applied(stock, Use(count, item)) -> (
  had = stock.get(item).ok_or(0)
  had >= count else return Error(NotEnough(item, had))
  Ok(stock.insert(item, had - count))
)

row : (Str, Nat) -> Str
row(item, count) -> (
  dots = ".".repeat(12 - item.size())
  "${item} ${dots} ${count}"
)

report : Str -> Result(Str, _)
report(log) -> (
  entries = log.lines().try_map(parsed)?
  stock = entries.try_fold(Map.empty, applied)?
  rows = stock.to_list().map(|(item, count)| row(item, count))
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

The compiler works out which errors `report` can return: `Malformed`, `NotAnEntry` and `NotEnough`.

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

A `?` between opening and closing would create a path on which the file stays open. `close_after!` avoids that: it takes an open file and a function that uses it, and closes the file whatever the function returns.

```faun
import faun {close_after!}
import faun.host {Files}

line_count! : (Files, Str) => Result(Nat, _)
line_count!(files, path) -> close_after!(files.open!(path)?, |file| (
  lines = file.read_lines!()?
  Ok(lines.size())
))

main!(host) -> (
  count = line_count!(host.files, "pantry.log")
  host.println!("${count}")
  host.exit!(0)
)
```

```console
$ faun run main.fn
$ printf 'add 12 eggs\nuse 2 eggs\n' > pantry.log
$ faun run main.fn
```

`main!` passes on only `host.files`, so `line_count!` can read and write files but cannot print or use the network. The type of an effect has `=>` in place of `->`. `Nat`, `Map` and the other types so far are available everywhere, while `Files` and `close_after!` have to be imported.

## Your own types

Eggs are counted, but flour is weighed. A declaration makes a new type for an amount, with a colon in place of the `=` that only names a type. The functions in the parentheses after it are its methods.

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

A declared type can also hold a single value. The price of the milk is a number of cents, and as a `Nat` it could be added to a number of eggs by mistake.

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

`Cents(349)` builds a value of the new type, and the pattern `Cents(a)` gets the number back out. The operator `+` calls the method `add`, and `<` calls `compare`. There is no `mul`, so multiplying two prices is rejected. `sum` begins with the type's `zero`.

`compare` returns `Lt`, `Eq` or `Gt`, for less, equal and greater, which are the values of the type `Order`. Here it has a signature and no clauses, so the compiler writes it, by comparing the numbers inside. It can do so for a type that holds numbers, texts or tuples, but not a record, because the fields of a record have no order. It could write `inspect` as well, which decides how a value looks in a string, but then the milk would cost `Cents(129)`.

## Any type

The library's `sum` adds up a list of any type that has `zero` and `add`. Your own functions can be as general. This one has no signature, so the compiler works out what it needs:

```faun
doubled(x) -> x + x

expect doubled(21) == 42
expect doubled(1.5) == 3.0
```

A signature for it is `doubled : a -> a where a.add : (a, a) -> a`. The lowercase `a` stands for any type, so the first part says that the result has the type of the argument. The part after `where` says that this type must have a method `add`, which takes two values of the type and gives back another. `Str` has none:

```faun,more,rejected
expect doubled("egg") == "eggegg"
```

Without a `where`, any type will do. The library's `List.size` is a `List(a) -> Nat`, since it only counts the elements.

## Several files

Every file is a module, and everything in it is private unless its `export` line lists it. Here is a module for the month by which something should be eaten:

```faun,month.fn
export {Month, month}

Month : Nat.(
  compare : (Month, Month) -> Order
  inspect : Month -> Str
)

month : Nat -> Result(Month, [NoSuchMonth])
month(number) ->
  if 1 <= number & number <= 12 then Ok(Month(number))
  else Error(NoSuchMonth)
```

`main.fn`, in the same folder, can import it by the name of its file:

```faun
import month {month}

expect month(11) != month(12)
expect month(13) == Error(NoSuchMonth)
```

What `month.fn` exports is the type `Month`, but not the right to build one with `Month(…)` or to look inside. Every month in the program has therefore passed the check in `month`.

```faun,rejected
import month {Month}

expect Month(13) > Month(12)
```

If other files should build and match the values themselves, the line is `export {Month.*}`.

## What Faun leaves out

You have now seen enough to read most Faun programs. If you know another language, you may miss some things.

A method of a list replaces most loops, but one that no method covers has to become a function with a name of its own, which is longer to write.

A function can be passed to another and called, but it cannot be returned, or stored in a list or a record. The compiler therefore knows which function every call runs. If you want a table of actions, you have to write them as tags, with a function that says what each one does.

Bad arithmetic is not an error, as you saw with `3 - 5` and `7 / 0`, so a mistake can turn into a plausible number. Check the divisor if it could be zero.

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

The [standard library](/library/) has every type and method, with examples. The [examples](@/examples.md) are small, complete programs. The [specification](@/spec.md) states the rules exactly.
