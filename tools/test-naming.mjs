/*
  test-naming.mjs - exercises host/naming.jsx outside After Effects.

  Names are pure string work and they are load-bearing: Content, Check
  and Export all find a localised comp by building its name, so a rule
  that is wrong anywhere is a comp that cannot be found.
*/
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../host/naming.jsx", import.meta.url), "utf8");
const ctx = { String, Error };
vm.createContext(ctx);
vm.runInContext(src, ctx);
const N = ctx.PGName;

let fails = 0;
function is(name, got, want) {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    fails++;
    console.log(`  FAIL ${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
  }
}

const prefix = { place: "prefix", strip: "" };
const suffix = { place: "suffix", strip: "" };
const stripped = { place: "prefix", strip: "MASTER_" };

/* ---- the two places ---- */
is("prefix", N.nameFor("BlackFriday_16x9", "SE", prefix), "SE_BlackFriday_16x9");
is("suffix", N.nameFor("BlackFriday_16x9", "SE", suffix), "BlackFriday_16x9_SE");
is("a market code with a dash", N.nameFor("A", "pt-BR", prefix), "pt-BR_A");

/* ---- the master's own prefix ---- */
is("stripped", N.nameFor("MASTER_BlackFriday", "SE", stripped), "SE_BlackFriday");
is("stripped, case ignored", N.nameFor("master_X", "SE", stripped), "SE_X");
is("not at the start", N.nameFor("A_MASTER_B", "SE", stripped), "SE_A_MASTER_B");
is("never the whole name", N.nameFor("MASTER_", "SE", stripped), "SE_MASTER_");
is("nothing to strip", N.nameFor("A", "SE", prefix), "SE_A");

/* ---- recognising a name as a market's ---- */
is("carries, prefix", N.carries("SE_A", "SE", prefix), true);
is("carries, wrong end", N.carries("A_SE", "SE", prefix), false);
is("carries, suffix", N.carries("A_SE", "SE", suffix), true);
is("carries, bare code", N.carries("SE", "SE", prefix), false);
is("carries, longer code first", N.carries("SEN_A", "SE", prefix), false);
/* a market code inside a name is not the market's copy */
is("carries, code in the middle", N.carries("Summer_SE_16x9", "SE", suffix), false);

/* ---- what a project that has never been asked is called ---- */
is("never asked, nothing made", N.scheme({ markets: [] }).place, "prefix");
is("never asked, comps made", N.scheme({ markets: ["SE"] }).place, "suffix");
is("asked", N.scheme({ markets: ["SE"], naming: { place: "prefix", strip: "" } }).place, "prefix");
is("asked, remembered", N.scheme({ markets: [], naming: { place: "suffix" } }).set, true);

/* A strip is no longer offered - "remove from the start" fitted too many
   names to be safe advice - but one already stored is still honoured, so
   a project given one keeps finding its comps. */
is("a stored strip still comes off", N.nameFor("MASTER_16x9", "SE", stripped), "SE_16x9");

/* ---- the preview ---- */
is("three at most", N.preview(["A", "B", "C", "D"], "SE", prefix).length, 3);
is("preview reads from and to", N.preview(["A"], "SE", prefix)[0], { from: "A", to: "SE_A" });

console.log(fails ? `naming.jsx: ${fails} failure(s)` : "naming.jsx: all assertions passed");
process.exit(fails ? 1 : 0);
