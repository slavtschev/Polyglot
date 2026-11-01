/*
  test-fit.mjs - exercises host/fit.jsx outside After Effects.
  The maths is pure, so the only thing AE adds is real measurement;
  everything below can be checked here.
*/
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../host/fit.jsx", import.meta.url), "utf8");
const ctx = { Math, Error, String, Number };
vm.createContext(ctx);
vm.runInContext(src, ctx);
const F = ctx.PGFit;

let fails = 0;
const near = (a, b, t = 0.001) => Math.abs(a - b) <= t;
function ok(name, cond, got) {
  if (!cond) { fails++; console.log(`  FAIL ${name}` + (got !== undefined ? ` (got ${JSON.stringify(got)})` : "")); }
}

// The five formats from BUILD-BRIEF.md
const FORMATS = {
  "16x9":   { w: 1920, h: 1080 },
  "9x16":   { w: 1080, h: 1920 },
  "1x1":    { w: 1080, h: 1080 },
  "4x5":    { w: 1080, h: 1350 },
  "1.91x1": { w: 1910, h: 1000 },
};
// Sources of deliberately awkward aspect ratios
const SOURCES = {
  wide:    { w: 3000, h: 1000 },
  tall:    { w: 1000, h: 3000 },
  square:  { w: 2000, h: 2000 },
  tiny:    { w: 200,  h: 150  },
  exact169:{ w: 1920, h: 1080 },
};

console.log("Footage: Fill covers the frame, Fit stays inside it");
for (const [fn, frame] of Object.entries(FORMATS)) {
  for (const [sn, src] of Object.entries(SOURCES)) {
    const fill = F.footage(src, frame, "Fill", { x: 0.5, y: 0.5 });
    ok(`${sn}->${fn} Fill covers`,
      fill.size.w >= frame.w - 0.001 && fill.size.h >= frame.h - 0.001,
      fill.size);
    ok(`${sn}->${fn} Fill leaves no gap`, !fill.letterboxed || near(fill.size.w, frame.w) || near(fill.size.h, frame.h));

    const fit = F.footage(src, frame, "Fit", { x: 0.5, y: 0.5 });
    ok(`${sn}->${fn} Fit stays inside`,
      fit.size.w <= frame.w + 0.001 && fit.size.h <= frame.h + 0.001, fit.size);
    ok(`${sn}->${fn} Fit touches one axis`,
      near(fit.size.w, frame.w) || near(fit.size.h, frame.h), fit.size);

    const wide = F.footage(src, frame, "Width", { x: 0.5, y: 0.5 });
    ok(`${sn}->${fn} Width matches width`, near(wide.size.w, frame.w), wide.size);

    const high = F.footage(src, frame, "Height", { x: 0.5, y: 0.5 });
    ok(`${sn}->${fn} Height matches height`, near(high.size.h, frame.h), high.size);

    const none = F.footage(src, frame, "None", { x: 0.5, y: 0.5 });
    ok(`${sn}->${fn} None does not resize`, near(none.scalePercent, 100), none.scalePercent);
  }
}

console.log("Focus point: respected, but never pulls an edge into the frame");
{
  // y focus needs vertical slack: a tall source into a wide frame.
  const frame = FORMATS["16x9"];
  const src = SOURCES.tall;
  const top = F.footage(src, frame, "Fill", { x: 0.5, y: 0 });
  const bottom = F.footage(src, frame, "Fill", { x: 0.5, y: 1 });
  const mid = F.footage(src, frame, "Fill", { x: 0.5, y: 0.5 });
  ok("focus top != centre", top.position.y !== mid.position.y);
  ok("focus bottom != centre", bottom.position.y !== mid.position.y);
  // the frame must stay covered at every focus point
  for (const [name, r] of [["top", top], ["mid", mid], ["bottom", bottom]]) {
    const halfH = r.size.h / 2, halfW = r.size.w / 2;
    ok(`focus ${name} covers top edge`, r.position.y - halfH <= 0.001, r.position.y - halfH);
    ok(`focus ${name} covers bottom edge`, r.position.y + halfH >= frame.h - 0.001, r.position.y + halfH);
    ok(`focus ${name} covers left edge`, r.position.x - halfW <= 0.001);
    ok(`focus ${name} covers right edge`, r.position.x + halfW >= frame.w - 0.001);
  }
  // and x focus needs horizontal slack: a wide source into a tall frame.
  const wframe = FORMATS["9x16"];
  const left = F.footage(SOURCES.wide, wframe, "Fill", { x: 0, y: 0.5 });
  const right = F.footage(SOURCES.wide, wframe, "Fill", { x: 1, y: 0.5 });
  ok("horizontal focus moves the layer", left.position.x !== right.position.x);
  ok("focus left pins the left edge", near(left.position.x - left.size.w / 2, 0));
  ok("focus right pins the right edge", near(right.position.x + right.size.w / 2, wframe.w));
  // with no slack on an axis, the focus point must be ignored, not obeyed
  const noSlack = FORMATS["9x16"];
  const a = F.footage(SOURCES.wide, noSlack, "Fill", { x: 0.5, y: 0 });
  const b = F.footage(SOURCES.wide, noSlack, "Fill", { x: 0.5, y: 1 });
  ok("no vertical slack: focus ignored, frame still covered",
    near(a.position.y, b.position.y) && near(a.size.h, noSlack.h), [a.position.y, b.position.y]);
}

console.log("Logo: never cropped, 3x3 position");
for (const [fn, frame] of Object.entries(FORMATS)) {
  for (const [sn, src] of Object.entries(SOURCES)) {
    for (const mode of ["Contain", "Width", "Height"]) {
      const r = F.logo(src, frame, mode, "middle centre");
      ok(`logo ${sn}->${fn} ${mode} not cropped`, !r.cropped, r.size);
      ok(`logo ${sn}->${fn} ${mode} inside frame`,
        r.size.w <= frame.w + 0.001 && r.size.h <= frame.h + 0.001, r.size);
    }
  }
}
{
  const frame = FORMATS["16x9"], src = SOURCES.tiny;
  const tl = F.logo(src, frame, "Contain", "top left");
  const br = F.logo(src, frame, "Contain", "bottom right");
  const c  = F.logo(src, frame, "Contain", "middle centre");
  ok("logo top left pins to 0,0",
    near(tl.position.x - tl.size.w / 2, 0) && near(tl.position.y - tl.size.h / 2, 0),
    tl.position);
  ok("logo bottom right pins to frame",
    near(br.position.x + br.size.w / 2, frame.w) && near(br.position.y + br.size.h / 2, frame.h),
    br.position);
  ok("logo centre is centred",
    near(c.position.x, frame.w / 2) && near(c.position.y, frame.h / 2), c.position);
  ok("gridFocus parses order-independently",
    JSON.stringify(F.gridFocus("left top")) === JSON.stringify(F.gridFocus("top left")));
}

console.log("Check thresholds: 120% enlargement, 70% text");
{
  const frame = FORMATS["16x9"];
  const small = F.footage({ w: 1000, h: 563 }, frame, "Fill", null);   // ~192%
  ok("small source flagged", F.footageNeedsAPerson(small), small.scalePercent);
  const big = F.footage({ w: 4000, h: 2250 }, frame, "Fit", null);     // 48%
  ok("big source not flagged", !F.footageNeedsAPerson(big), big.scalePercent);
  const justUnder = F.footage({ w: 1920 / 1.19, h: 1080 / 1.19 }, frame, "Fit", null);
  ok("119% not flagged", !F.footageNeedsAPerson(justUnder), justUnder.scalePercent);
  const justOver = F.footage({ w: 1920 / 1.21, h: 1080 / 1.21 }, frame, "Fit", null);
  ok("121% flagged", F.footageNeedsAPerson(justOver), justOver.scalePercent);
}

console.log("Text: scale down to fit the box");
{
  // A measure that reflows: width wraps, height grows in whole lines.
  function measurer(text, boxW, perChar = 0.55, lineH = 1.25) {
    return (fontSize) => {
      const charW = fontSize * perChar;
      const perLine = Math.max(1, Math.floor(boxW / charW));
      const lines = Math.ceil(text.length / perLine);
      return { w: Math.min(text.length, perLine) * charW, h: lines * fontSize * lineH };
    };
  }
  const box = { w: 600, h: 200 };

  // short text already fits
  let m = measurer("Black Friday", box.w);
  let r = F.textToFit(48, box, m);
  ok("short text untouched", r.percent === 100 && !r.scaled, r);

  // long text must come down, and must actually fit afterwards
  const long = "Up to fifty per cent off everything in store and online, today only";
  m = measurer(long, box.w);
  r = F.textToFit(48, box, m, { tolerance: 0.05 });
  const got = m(r.fontSize);
  ok("long text scaled", r.scaled && r.percent < 100, r.percent);
  ok("long text fits after scaling", got.w <= box.w + 0.5 && got.h <= box.h + 0.5, got);
  // the result is the largest size that fits: a nudge bigger must not fit
  const nudged = m(r.fontSize + 0.3);
  ok("result is the largest size that fits",
    nudged.w > box.w + 0.5 || nudged.h > box.h + 0.5, nudged);
  ok("percent agrees with font size", near(r.percent, (r.fontSize / 48) * 100, 0.01));

  // impossible text hits the floor and asks for a person: a box too small
  // for this text at any size down to the 10% floor.
  const tinyBox = { w: 20, h: 10 };
  m = measurer(long, tinyBox.w);
  r = F.textToFit(48, tinyBox, m);
  ok("impossible text hits the floor", r.hitFloor, r);
  ok("floor reports the floor percentage", near(r.percent, 10), r.percent);
  ok("floor flagged for a person", F.textNeedsAPerson(r));
  // a lot of text in a real box still resolves rather than giving up
  const huge = "Up to fifty per cent off everything. ".repeat(12);
  m = measurer(huge, box.w);
  r = F.textToFit(48, box, m);
  const hugeGot = m(r.fontSize);
  ok("a lot of text still fits once scaled",
    !r.hitFloor && hugeGot.w <= box.w + 0.5 && hugeGot.h <= box.h + 0.5, [r.percent, hugeGot]);
  ok("a lot of text is flagged as well below 70%", F.textNeedsAPerson(r), r.percent);

  // the 70% threshold
  ok("69% flagged", F.textNeedsAPerson({ percent: 69, hitFloor: false }));
  ok("71% not flagged", !F.textNeedsAPerson({ percent: 71, hitFloor: false }));
  ok("exactly 70% not flagged", !F.textNeedsAPerson({ percent: 70, hitFloor: false }));
}

console.log("Measurement count: each one is a round trip into After Effects");
{
  const box = { w: 600, h: 200 };
  const long = "Up to fifty per cent off everything in store and online, today only";
  let calls = 0;
  const counting = (fontSize) => {
    calls++;
    const charW = fontSize * 0.55;
    const perLine = Math.max(1, Math.floor(box.w / charW));
    const lines = Math.ceil(long.length / perLine);
    return { w: Math.min(long.length, perLine) * charW, h: lines * fontSize * 1.25 };
  };
  const r = F.textToFit(48, box, counting);
  const got = counting(r.fontSize);
  ok("seeded search still fits", got.w <= box.w + 0.5 && got.h <= box.h + 0.5, got);
  ok(`seeded search is cheap (${calls - 1} measurements)`, calls - 1 <= 8, calls - 1);
  console.log(`  ${calls - 1} measurements to scale to ${Math.round(r.percent)}%`);
}

console.log(fails === 0 ? "\nfit.jsx: all assertions passed" : `\nfit.jsx: ${fails} assertion(s) failed`);
process.exit(fails === 0 ? 0 : 1);
