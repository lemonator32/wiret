// @ts-nocheck: ported from the prototype's web/syntax.js
// Syntax highlighting for the page's Source pane, with the desktop editor's rules
// (wiret/syntax.py, which the page gets from webapi.syntax): the same token pattern, word
// lists and tags. It runs in JavaScript so the colours keep up with every keystroke. No DOM
// code, so Node can test it against the Python rules.

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
const escape = (s) => s.replace(/[&<>]/g, (c) => ESC[c]);

/** rules: {pattern, keywords, kinds}. Returns {spans(line), html(text)}. */
export function makeHighlighter(rules) {
  const token = new RegExp(rules.pattern, "g");
  const keywords = new Set(rules.keywords), kinds = new Set(rules.kinds);

  // as syntax.tag_of
  const tagOf = (t) => {
    if (t.startsWith('"')) return "str";
    if (t.startsWith("//")) return "comment";
    if (t.startsWith("@") || t.startsWith("#")) return "attr";
    if (/^[0-9-]/.test(t)) return "num";
    if (keywords.has(t)) return "kw";
    if (kinds.has(t)) return "kind";
    return null;
  };

  /** [start, end, tag] for each coloured token in one line, as syntax.spans. */
  const spans = (line) => {
    const out = [];
    token.lastIndex = 0;
    for (let m; (m = token.exec(line)); ) {
      if (!m[0]) { token.lastIndex++; continue; }
      let tag = m[0] === "as" ? "kw" : tagOf(m[0]);
      if (tag === "kw") {      // as syntax.is_name: a keyword only where a statement starts
        const before = line.slice(0, m.index), after = line.slice(m.index + m[0].length);
        const rest = after.trimStart(), word = m[0];
        if (word === "it" && after.startsWith(".") && !before.endsWith(".")) {
          // `it.index`: the captured pins
        } else if (word === "as" && before.includes("|")) {
          // `.each|.index as row|`
        } else if (after.startsWith(".") || after.startsWith("(") || rest.startsWith("=") ||
            (rest.startsWith(":") && !rest.startsWith("::"))) tag = null;
        else if (!/^\s*!?\s*$/.test(before)) {
          const prev = before.trim().split(/\s+/);
          const last = prev[prev.length - 1];
          if (!((last === "extern" && (word === "func" || word === "type")) ||
                (word === "impl" && prev[0] === "class"))) tag = null;
        }
      }
      if (tag) out.push([m.index, m.index + m[0].length, tag]);
    }
    return out;
  };

  /** The text as HTML, each coloured token in a <span class="t-TAG">. `marks`, line index ->
   *  column -> class, wraps single characters in a <span> of their own: the `~` of a
   *  metadata block, which the Source pane draws as a chip. */
  const html = (text, marks = null) => text.split("\n").map((line, i) => {
    const mk = marks?.get(i);
    const esc = (from, to) => {
      if (!mk) return escape(line.slice(from, to));
      let s = "";
      for (let j = from; j < to; j++) {
        const c = mk.get(j);
        s += c ? `<span class="${c}">${escape(line[j])}</span>` : escape(line[j]);
      }
      return s;
    };
    let s = "", at = 0;
    for (const [a, b, tag] of spans(line)) {
      s += esc(at, a) + `<span class="t-${tag}">${esc(a, b)}</span>`;
      at = b;
    }
    return s + esc(at, line.length);
  }).join("\n");

  return { spans, html };
}
