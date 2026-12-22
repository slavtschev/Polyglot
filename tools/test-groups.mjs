/*
  test-groups.mjs - exercises js/groups.js outside the panel.

  Three screens read the variable list down - Setup, Connect and Content
  - and all three gather it with this one module, so a rule that is
  wrong here is wrong in three places at once. The drag in Setup also
  indexes rows by the order flat() returns, so an order that disagrees
  with what sections() draws would move the wrong row.
*/
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../js/groups.js", import.meta.url), "utf8");
/* head() and looseHead() build elements; the rest is pure. */
const ctx = { String, console, UI: { el: () => ({}), svg: () => ({}) } };
vm.createContext(ctx);
vm.runInContext(`${src}\nglobalThis.G = Groups;`, ctx);
const G = ctx.G;

let fails = 0;
function is(name, got, want) {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    fails++;
    console.log(`  FAIL ${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
  }
}

const v = (name, group) => ({ name, type: "Text", group });
const shape = (sections) => sections.map((s) => [s.name, s.items.map((i) => i.name)]);

/* ---- sections ---- */

is("no groups is one loose section",
   shape(G.sections([v("a", ""), v("b", "")])),
   [["", ["a", "b"]]]);

is("groups keep the order they appear in",
   shape(G.sections([v("a", "Z"), v("b", "A"), v("c", "Z")])),
   [["Z", ["a", "c"]], ["A", ["b"]]]);

is("the ungrouped come last, however early they are",
   shape(G.sections([v("loose", ""), v("a", "G")])),
   [["G", ["a"]], ["", ["loose"]]]);

is("no section for ungrouped when there are none",
   shape(G.sections([v("a", "G")])),
   [["G", ["a"]]]);

is("an empty list is no sections", shape(G.sections([])), []);
is("nothing at all is no sections", shape(G.sections(null)), []);

/* ---- flat: what Setup's drag indexes into ---- */

is("flat is the sections, concatenated",
   G.flat([v("loose", ""), v("a", "G"), v("b", "G")]).map((x) => x.name),
   ["a", "b", "loose"]);

is("flat is settled: running it again changes nothing",
   G.flat(G.flat([v("loose", ""), v("a", "G"), v("b", "H"), v("c", "G")])).map((x) => x.name),
   ["a", "c", "b", "loose"]);

is("flat keeps every variable", G.flat([v("a", ""), v("b", "G")]).length, 2);

/* ---- names ---- */

is("names, once each, in order", G.names([v("a", "B"), v("b", "A"), v("c", "B")]), ["B", "A"]);
is("no names when nothing is grouped", G.names([v("a", "")]), []);
is("any", [G.any([v("a", "")]), G.any([v("a", "G")])], [false, true]);

/* ---- the slash ---- */

is("a slash makes a group", G.split("Headline / Awareness"), { group: "Headline", name: "Awareness" });
is("spaces around it are not part of either", G.split("Legal/terms"), { group: "Legal", name: "terms" });
is("no slash is no group", G.split("headline"), { group: "", name: "headline" });
is("only the first slash counts", G.split("a / b / c"), { group: "a", name: "b / c" });
is("a trailing slash is a group and no name yet", G.split("Legal / "), { group: "Legal", name: "" });
is("a leading slash is no group", G.split(" / x"), { group: "", name: "x" });
is("nothing typed", G.split(""), { group: "", name: "" });

/* ---- search ---- */

const legal = v("disclaimer", "Legal");
is("matches the name", G.matches(legal, "discl"), true);
is("matches the group, so a group can be searched for", G.matches(legal, "legal"), true);
is("matches the type", G.matches(legal, "text"), true);
is("case is ignored", G.matches(legal, "LEGAL"), true);
is("no match", G.matches(legal, "footage"), false);
is("an empty search matches everything", G.matches(legal, "   "), true);

console.log(fails ? `groups.js: ${fails} failure(s)` : "groups.js: all assertions passed");
process.exit(fails ? 1 : 0);
