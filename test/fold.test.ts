import { describe, expect, it } from "vitest";
import { Folded } from "../src/web/fold.js";

const SRC = [
  "func Main() {",
  "  exec ~{(0, 0)} Entry()",
  "  exec ~{(200, 0), label=\"Say {hi}\"} Call host.Log(",
  "    .message <- ~{(100, 80)} Format \"~{x}\"(.x <- 1,),",
  "  )",
  "}",
].join("\n");
const all = () => true;

/** Type `text` over the folded selection [a, b), as the textarea would. */
function type(f: Folded, a: number, b: number, text: string) {
  const d = f.display;
  return f.edit(d.slice(0, a) + text + d.slice(b), a + text.length);
}

describe("folding metadata blocks", () => {
  it("shows each closed block as its ~ and keeps every line", () => {
    const f = new Folded(SRC, all);
    expect(f.display.split("\n")).toEqual([
      "func Main() {",
      "  exec ~ Entry()",
      "  exec ~ Call host.Log(",
      "    .message <- ~ Format \"~{x}\"(.x <- 1,),",
      "  )",
      "}",
    ]);
    expect(f.tildes.get(1)).toEqual([7]);
    expect(f.hidden.get(2)).toEqual([[7, "{(200, 0), label=\"Say {hi}\"}"]]);
    expect(f.hidden.has(0)).toBe(false);
  });

  it("leaves open the lines it is told to", () => {
    const f = new Folded(SRC, (i) => i !== 2);
    expect(f.display.split("\n")[2]).toBe(SRC.split("\n")[2]);
    expect(f.tildes.get(2)).toEqual([7]);
    expect(new Folded(SRC, () => false).display).toBe(SRC);
  });

  it("maps offsets both ways", () => {
    const f = new Folded(SRC, all);
    for (let d = 0; d <= f.display.length; d++) expect(f.toDisplay(f.toFull(d))).toBe(d);
    const entry = f.display.indexOf("Entry");
    expect(SRC.slice(f.toFull(entry), f.toFull(entry) + 5)).toBe("Entry");
    // inside a closed block: just after its ~
    const inside = SRC.indexOf("(200, 0)");
    expect(f.display[f.toDisplay(inside) - 1]).toBe("~");
  });

  it("types into the source at the matching place", () => {
    const f = new Folded(SRC, all);
    const at = f.display.indexOf("Entry");
    const r = type(f, at, at, "X");
    expect(r.full).toBe(SRC.replace("} Entry", "} XEntry"));
    expect(r.full.slice(0, r.caret).endsWith("} X")).toBe(true);
  });

  it("types after a folded ~ after its block", () => {
    const f = new Folded(SRC, all);
    const t = f.display.indexOf("~");
    expect(type(f, t + 1, t + 1, "!").full).toBe(SRC.replace("~{(0, 0)}", "~{(0, 0)}!"));
  });

  it("deletes the whole block with its ~", () => {
    const f = new Folded(SRC, all);
    const t = f.display.indexOf("~");
    expect(type(f, t, t + 2, "").full).toBe(SRC.replace("~{(0, 0)} ", ""));
  });

  it("deletes across lines and folded blocks", () => {
    const f = new Folded(SRC, all);
    const a = f.display.indexOf("Entry"), b = f.display.indexOf("Call");
    expect(type(f, a, b, "").full).toBe(SRC.slice(0, SRC.indexOf("Entry")) + SRC.slice(SRC.indexOf("Call")));
  });

  it("places an ambiguous change at the caret", () => {
    const src = "a ~{(1, 2)} ~{(3, 4)} b";
    const f = new Folded(src, all);
    expect(f.display).toBe("a ~ ~ b");
    // delete the second ~ (backspace after it); the first is equal text but stays
    expect(type(f, 4, 5, "").full).toBe("a ~{(1, 2)}  b");
    expect(type(f, 2, 3, "").full).toBe("a  ~{(3, 4)} b");
  });

  it("keeps a paste of the folded text as typed", () => {
    const f = new Folded(SRC, all);
    const r = type(f, 0, 0, "~");
    expect(r.full).toBe("~" + SRC);
    expect(r.caret).toBe(1);
  });
});
