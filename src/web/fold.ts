/** Folding of metadata blocks in the Source pane (section 2.3). The pane is a plain textarea,
 * which cannot hide characters, so it shows a folded copy of the source: each closed block,
 * `~{(x, y), ...}`, is written as its `~` alone. Folding never removes a newline, so a line of
 * the folded copy is the same line of the source, and only columns differ.
 *
 * The source stays the truth. An edit made in the textarea is found by comparing the folded
 * copy before and after it, and made to the source at the matching place: typing after a
 * folded `~` types after its block, and deleting the `~` deletes the whole block. */
import { metaBlocks } from "../core/syntax.js";

/** A closed block on a line: the column of its `~` in the folded line, and the `{...}` hidden
 * after it. */
export type Hidden = [tilde: number, text: string];

export class Folded {
  /** the folded copy, as the textarea shows it */
  display: string;
  /** line index (0-based) -> its closed blocks, left to right */
  hidden = new Map<number, Hidden[]>();
  /** line index -> the columns of every `~` of a block in the folded line, closed or open */
  tildes = new Map<number, number[]>();
  private dispStarts: number[] = [];
  private fullStarts: number[] = [];

  /** Fold `full`: a block is closed when `closed(line index, line text)` says so. */
  constructor(public full: string, closed: (line: number, text: string) => boolean) {
    const out: string[] = [];
    let d = 0, f = 0;
    full.split("\n").forEach((line, i) => {
      this.dispStarts.push(d);
      this.fullStarts.push(f);
      f += line.length + 1;
      const blocks = metaBlocks(line);
      if (!blocks.length) {
        out.push(line);
        d += line.length + 1;
        return;
      }
      const shut = closed(i, line);
      let s = "", at = 0;
      const hidden: Hidden[] = [], tildes: number[] = [];
      for (const [, start, end] of blocks) {
        s += line.slice(at, start);
        tildes.push(s.length - 1);
        if (shut) hidden.push([s.length - 1, line.slice(start, end)]);
        else s += line.slice(start, end);
        at = end;
      }
      s += line.slice(at);
      if (hidden.length) this.hidden.set(i, hidden);
      this.tildes.set(i, tildes);
      out.push(s);
      d += s.length + 1;
    });
    this.display = out.join("\n");
  }

  /** The line index and column of an offset into the folded copy (or, with `full`, the source). */
  where(offset: number, full = false): [number, number] {
    const starts = full ? this.fullStarts : this.dispStarts;
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return [lo, offset - starts[lo]];
  }

  /** The source column of folded column `col` on line `line`: past every block whose `~` is
   * before it. */
  fullCol(line: number, col: number): number {
    let out = col;
    for (const [tilde, text] of this.hidden.get(line) ?? []) if (tilde < col) out += text.length;
    return out;
  }

  /** The folded column of source column `col` on line `line`. A column inside a closed block
   * becomes the one just after its `~`. */
  displayCol(line: number, col: number): number {
    let shift = 0;
    for (const [tilde, text] of this.hidden.get(line) ?? []) {
      const open = tilde + 1 + shift;                // the block's `{` in the source
      if (col < open) break;
      if (col < open + text.length) return tilde + 1;
      shift += text.length;
    }
    return col - shift;
  }

  toFull(offset: number): number {
    const [line, col] = this.where(offset);
    return this.fullStarts[line] + this.fullCol(line, col);
  }

  toDisplay(offset: number): number {
    const [line, col] = this.where(offset, true);
    return this.dispStarts[line] + this.displayCol(line, col);
  }

  /** The source after the textarea's text changed from this folded copy to `display`, with the
   * caret at `caret` in it, and where the caret is in that source. The changed range is the one
   * between the common prefix and suffix, placed so it ends at the caret: of two equal
   * characters side by side, the one the caret is beside is the one that changed. */
  edit(display: string, caret: number): { full: string; caret: number } {
    const old = this.display;
    const most = Math.min(old.length, display.length);
    let s = 0;
    const sufMax = Math.min(most, display.length - caret);
    while (s < sufMax && old[old.length - 1 - s] === display[display.length - 1 - s]) s++;
    let p = 0;
    while (p < most - s && old[p] === display[p]) p++;
    const from = this.toFull(p), to = this.toFull(old.length - s);
    const text = display.slice(p, display.length - s);
    return { full: this.full.slice(0, from) + text + this.full.slice(to), caret: from + text.length };
  }
}
