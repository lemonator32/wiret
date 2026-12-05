## Appendix N. Changes in Draft 0.15

Draft 0.15 separates what a graph does from how it is shown, and makes every pin read look like a pin. A node's metadata moves in front of it, where a reader (and an editor, which may fold it) can skip it; boxes and free notes become presentation nodes; and the pins a block captures, and a graph's parameters, are read through `it`, so a bare name is always a named node. A function's parameters and results also become locals. The model and WBC 1 are unchanged except for that last change, which adds a local per parameter or result that a graph names. The prototype implements all of it; the old syntax is no longer read, and each old form is a syntax error that shows the new one.

| Change | Detail | Section |
| --- | --- | --- |
| Commas between inputs | A node's inputs are separated by commas, and a trailing comma is allowed. The formatter writes one input per line, each followed by a comma; a newline alone no longer separates inputs. | 2.1, 2.3, 2.5 |
| Metadata blocks | A node's display data moves in front of its kind and gains a `~`: `Kind{pos=(x, y), label="..."}(...)` becomes `~{(x, y), label="..."} Kind(...)`. The position is the first slot, without `pos=`, and the other attributes follow in alphabetical order. An editor may fold each block to its `~`. | 2.3, 2.5 |
| Presentation nodes | `pres` declares a node that changes how the graph is shown and runs nothing: `pres ~{(x, y), size=(w, h), title="..."} Box()` replaces `box {...}`, and `pres ~{(x, y)} Note(.message <- "...")` is text on the canvas. | 2.3 |
| `@attach` | `@attach(Note(.message <- "..."))` attaches a note to what follows; `@note("...")` is its shorthand, which the formatter writes. | 2.4 |
| Captured pins | A block's captured pins are written with their dot, `.each|.index, .item| -> {`, since they are pins and not positional arguments. `as` gives one an alias, `.each|.index as row|`. The formatter writes only the pins that are read. | 2.3 |
| `it` | `it` holds the pins captured by a block and the blocks around it, and the graph's parameters: `it.index`, `it.amount`, `it.self`, `goto it.break`. Two pins may not share a name in `it`; the formatter gives the inner one an alias, `.index as index_1`, when an edit would make them. A bare name is a named node only. | 2.3 |
| One exec output | A node with one exec output whose data outputs are read after it captures them in a block, `exec Call F(...)|.r| -> { ... it.r ... }`, instead of being named. `Entry` needs none. | 2.3, 2.5 |
| Parameters and results are locals | `GetLocal x()` and `SetLocal x(...)` work on a parameter or result `x`. `it.x` stays the value passed in. A `Return` that leaves a result unbound returns its local's value when the graph uses that local. A `local` may not take a parameter's or result's name. | 2.3, 4.2 |
| Canvas | An output pin read through `it` offers an alias in its context menu, and its alias is drawn beside it outside the node. A text note is added from the canvas menu and moves alone. | 7.5 |

**Considered and not adopted.**

- *Letting a parameter's name read its local.* A bare `x` meaning the local `x` would make `x` and `it.x` look alike while one of them changes and the other does not. `GetLocal x()` says which is meant.
- *Shadowing instead of aliases.* An inner `index` hiding an outer one is short to write, but the reader then has to work out which loop a read belongs to. Requiring an alias puts the answer in the text.
- *Folding metadata in the Source pane.* The page edits its text in a plain text area, which cannot hide characters without changing the text, and the desktop app shows the same page. The toolchain finds each block (`metaBlocks` in `syntax.ts`) for an editor that can fold.
