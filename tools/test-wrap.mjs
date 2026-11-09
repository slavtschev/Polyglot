/*
  test-wrap.mjs - the computed paragraph fit (Spike 4a).

  Paragraph text cannot be measured in After Effects, so the fit is worked
  out from one point-text measurement. That makes the arithmetic the whole
  product: if it is wrong, text overflows its box in a client's comp and
  nothing in the host will say so. So it is checked against a reference
  wrapper here, hard.
*/
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = { Math, Error, String, Number };
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL("../host/fit.jsx", import.meta.url), "utf8"), ctx);
const F = ctx.PGFit;

let fails = 0;
const ok = (name, cond, got) => {
  if (!cond) { fails++; console.log(`  FAIL ${name}` + (got !== undefined ? ` (got ${JSON.stringify(got)})` : "")); }
};

// A reference greedy wrapper, written independently of the one under test.
function referenceLines(text, charWidth, boxWidth) {
  const words = text.split(/\s+/).filter(Boolean);
  let lines = 1, used = 0;
  for (const word of words) {
    const w = word.length * charWidth;
    if (used === 0) used = w;
    else if (used + charWidth + w <= boxWidth) used += charWidth + w;
    else { lines++; used = w; }
    while (used > boxWidth) { lines++; used -= boxWidth; }
  }
  return lines;
}

console.log("wrapLines agrees with an independent greedy wrapper");
{
  const texts = [
    "Black Friday Deals",
    "Up to fifty per cent off everything in store and online, today only",
    "Bis zu fuenfzig Prozent Rabatt auf absolut alles im Geschaeft und online",
    "a b c d e f g h i j k l m n o p",
    "Supercalifragilisticexpialidocious",
    "one"
  ];
  for (const text of texts) {
    for (const charWidth of [4, 7.5, 12, 30]) {
      for (const boxWidth of [100, 300, 600, 1190]) {
        const mine = F.wrapLines(text, charWidth, boxWidth).lines;
        const ref = referenceLines(text, charWidth, boxWidth);
        ok(`"${text.slice(0, 14)}" cw=${charWidth} bw=${boxWidth}`, mine === ref, { mine, ref });
      }
    }
  }
}

console.log("A word wider than the box is broken, not left to overflow");
{
  const r = F.wrapLines("Supercalifragilisticexpialidocious", 20, 100);
  ok("long word takes several lines", r.lines >= 6, r);
  ok("longest word is reported", r.longestWord === 34 * 20, r.longestWord);
}

console.log("textToFitComputed: the real layer from the probe");
{
  // measured on the real layer: 35.46px of width per point, 83 characters,
  // one line 239px tall at 255pt -> 0.937 per point
  const measured = { widthPerPoint: 35.46, lineHeightPerPoint: 239 / 255, leadingPerPoint: 1.2, characters: 83 };
  const text = "Bis zu fuenfzig Prozent Rabatt auf absolut alles im Geschaeft und online, nur heute";
  const box = { w: 1190, h: 238 };

  const r = F.textToFitComputed(255, box, measured, { text });
  ok("it scales down", r.scaled && r.percent < 100, r.percent);
  ok("it does not hit the floor", !r.hitFloor, r);
  console.log(`  255pt -> ${r.fontSize.toFixed(1)}pt (${r.percent.toFixed(0)}%), ${r.lines} lines`);

  // the result must actually fit, by the same arithmetic, with the margin
  const blockHeight = (size) => {
    const charWidth = (measured.widthPerPoint * size) / measured.characters;
    const lines = F.wrapLines(text, charWidth, box.w * 0.96).lines;
    return (measured.lineHeightPerPoint * size) + (lines - 1) * measured.leadingPerPoint * size;
  };
  const height = blockHeight(r.fontSize);
  ok("the chosen size fits inside the margin", height <= box.h * 0.96 + 0.01, { height, usable: box.h * 0.96 });

  // and a nudge up must not fit
  ok("8% larger does not fit", blockHeight(r.fontSize * 1.08) > box.h * 0.96, { at: blockHeight(r.fontSize * 1.08) });

  // the margin leaves real slack against the true box
  ok("it fits the true box with room to spare", height < box.h, { height, box: box.h });
}

console.log("Short text that genuinely fits is left alone");
{
  // "Rea" at 60pt: one line, glyph height 56px, in a 238px box
  const measured = { widthPerPoint: 35.46 / 83 * 3, lineHeightPerPoint: 0.937, leadingPerPoint: 1.2, characters: 3 };
  const r = F.textToFitComputed(60, { w: 1190, h: 238 }, measured, { text: "Rea" });
  ok("left at 100%", r.percent === 100 && !r.scaled, r);

  // the same string at a size where one line alone is taller than the box
  const tall = F.textToFitComputed(255, { w: 1190, h: 238 }, measured, { text: "Rea" });
  ok("one oversized line is still scaled down", tall.scaled && tall.lines === 1, tall);
}

console.log("Line spacing uses leading, so a block is not under-counted");
{
  const measured = { widthPerPoint: 35.46, lineHeightPerPoint: 0.937, leadingPerPoint: 1.2, characters: 83 };
  const text = "Bis zu fuenfzig Prozent Rabatt auf absolut alles im Geschaeft und online, nur heute";
  const box = { w: 1190, h: 238 };
  const withLeading = F.textToFitComputed(255, box, measured, { text });
  const glyphOnly = F.textToFitComputed(255, box,
    { ...measured, leadingPerPoint: 0.937 }, { text });
  ok("counting leading gives a smaller, safer size",
    withLeading.fontSize < glyphOnly.fontSize, { withLeading: withLeading.fontSize, glyphOnly: glyphOnly.fontSize });
  console.log(`  with leading ${withLeading.fontSize.toFixed(1)}pt vs glyph-height-only ${glyphOnly.fontSize.toFixed(1)}pt`);
}

console.log("The box width binds, not just the height");
{
  const word = "Supercalifragilisticexpialidocious";   // 34 characters
  // a size exists at which the word fits: 11.5px per point over 34 chars
  const canFit = { widthPerPoint: 11.5, lineHeightPerPoint: 0.937, leadingPerPoint: 1.2, characters: 34 };
  const r = F.textToFitComputed(100, { w: 500, h: 4000 }, canFit, { text: word });
  const cw = (canFit.widthPerPoint * r.fontSize) / canFit.characters;
  ok("the word is brought inside the usable width", 34 * cw <= 500 * 0.96 + 0.01,
    { word: 34 * cw, usable: 500 * 0.96 });
  ok("height alone would have allowed much more", r.percent < 100, r.percent);

  // and when no size can fit it, that is the floor, reported as such
  const cannot = { widthPerPoint: 40, lineHeightPerPoint: 0.937, leadingPerPoint: 1.2, characters: 34 };
  const f = F.textToFitComputed(100, { w: 120, h: 4000 }, cannot, { text: word });
  ok("an unfittable word hits the floor rather than being accepted", f.hitFloor, f);
}

console.log("A box too small for any size hits the floor");
{
  const measured = { widthPerPoint: 35.46, lineHeightPerPoint: 0.937, characters: 83 };
  const r = F.textToFitComputed(255, { w: 40, h: 20 }, measured,
    { text: "Bis zu fuenfzig Prozent Rabatt auf absolut alles im Geschaeft und online, nur heute" });
  ok("hits the floor", r.hitFloor, r);
  ok("reports the floor percentage", Math.abs(r.percent - 10) < 0.01, r.percent);
}

console.log("The margin errs small, never large");
{
  const measured = { widthPerPoint: 35.46, lineHeightPerPoint: 0.937, characters: 83 };
  const text = "Bis zu fuenfzig Prozent Rabatt auf absolut alles im Geschaeft und online, nur heute";
  const box = { w: 1190, h: 238 };
  const tight = F.textToFitComputed(255, box, measured, { text, margin: 0 });
  const safe = F.textToFitComputed(255, box, measured, { text, margin: 0.1 });
  ok("a bigger margin gives a smaller size", safe.fontSize < tight.fontSize, { safe: safe.fontSize, tight: tight.fontSize });
}

/* The fit arithmetic runs inside After Effects, where a long loop does
   not slow things down - it wedges the host, which stops answering
   scripts entirely and is indistinguishable from a crash. So the work has
   to be bounded for any input, not just plausible ones. */
console.log("Bounded for every input, however daft");
{
  const text = "Bis zu fuenfzig Prozent Rabatt auf absolut alles im Geschaeft und online, nur heute";
  const nasty = [
    ["tiny box", 108, 1e-6], ["huge charWidth", 1e9, 0.5], ["both extreme", 1e9, 1e-9],
    ["infinite width", Infinity, 100], ["NaN width", NaN, 100],
    ["negative box", 108, -5], ["zero box", 108, 0], ["zero width", 0, 1142]
  ];
  for (const [label, cw, bw] of nasty) {
    const t0 = Date.now();
    F.wrapLines(text, cw, bw);
    const ms = Date.now() - t0;
    ok(`wrapLines returns at once: ${label} (${ms}ms)`, ms < 50, ms);
  }

  const sizes = [255, 1, 0, 1e6];
  const measures = [
    { widthPerPoint: 1e9, lineHeightPerPoint: 1e-9, leadingPerPoint: 1.2, characters: 83 },
    { widthPerPoint: 1e-9, lineHeightPerPoint: 1e9, leadingPerPoint: 1.2, characters: 83 },
    { widthPerPoint: 35.46, lineHeightPerPoint: 0.94, leadingPerPoint: 1.2, characters: 1 }
  ];
  const boxes = [{ w: 1e-6, h: 1e-6 }, { w: 1190, h: 0 }, { w: 0, h: 238 }, { w: 1190, h: 238 }];
  let slowest = 0;
  for (const m of measures) for (const b of boxes) for (const s of sizes) {
    const t0 = Date.now();
    F.textToFitComputed(s, b, m, { text });
    slowest = Math.max(slowest, Date.now() - t0);
  }
  ok(`textToFitComputed is bounded across ${measures.length * boxes.length * sizes.length} extreme inputs (slowest ${slowest}ms)`,
    slowest < 100, slowest);
}

console.log(fails === 0 ? "\ncomputed fit: all assertions passed" : `\ncomputed fit: ${fails} assertion(s) failed`);
process.exit(fails === 0 ? 0 : 1);
