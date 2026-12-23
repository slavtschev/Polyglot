/* js/csv.js: what goes out comes back, and what people really send. */
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({ TextDecoder });
vm.runInContext(`${readFileSync(new URL("../js/csv.js", import.meta.url), "utf8")}\nthis.Csv = Csv;`, ctx);
const { Csv } = ctx;

let fails = 0;
function is(name, got, want) {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    fails++;
    console.log(`  FAIL ${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
  }
}

const row = (market, title, cta) => ({ market, cells: [{ variable: "title", text: title }, { variable: "Legal/cta", text: cta }, { variable: "bg" }] });
const table = {
  variables: [{ name: "title", type: "Text" }, { name: "Legal/cta", type: "Text" }, { name: "bg", type: "Footage" }],
  master: row(null, "Deals, \"today\"", "Shop\nnow"),
  rows: [row("SE", "Köp; nu", ""), row("DK", "", "Køb")]
};

const sheet = Csv.fromTable(table);
is("a line per variable, a column per market", sheet, [["Variable", "Master", "SE", "DK"],
  ["title", "Deals, \"today\"", "Köp; nu", ""], ["Legal/cta", "Shop\nnow", "", "Køb"]]);
is("out and back", Csv.parse(Csv.write(sheet)), sheet);
is("and nothing would change", [Csv.compare(sheet, table).changes, Csv.compare(sheet, table).same, Csv.compare(sheet, table).empty], [[], 2, 2]);

const changed = (text) => Csv.compare(Csv.parse(text), table, (m) => ({ SE: "Svenska" })[m] || m);
const list = (c) => c.changes.map((x) => `${x.market} ${x.variable} ${x.text}`);
is("semicolons", list(changed("Variable;Master;SE;DK\ntitle;a, b;Hej;Hej, du\n")), ["SE title Hej", "DK title Hej, du"]);
is("tabs", list(changed("Variable\tMaster\tSE\ntitle\tx\tHej")), ["SE title Hej"]);
is("on its side", list(changed("Market,title,Legal/cta\nSE,Hej,Köp\nDK,,Køb")), ["SE title Hej", "SE Legal/cta Köp"]);
is("case, spaces and a market by name", list(changed("variable, master , svenska \n TITLE ,x,Hej")), ["SE title Hej"]);
is("old Mac and Windows line ends", list(changed("Variable,SE\rtitle,Hej\r\nLegal/cta,Köp")), ["SE title Hej", "SE Legal/cta Köp"]);
is("an empty cell changes nothing", list(changed("Variable,SE\ntitle,\n")), []);
is("a line break inside quotes", list(changed("Variable,SE\ntitle,\"Ett\nTvå\"")), ["SE title Ett\nTvå"]);
is("the last of two", list(changed("Variable,SE\ntitle,Ett\ntitle,Två")), ["SE title Två"]);
const odd = changed("Variable,SE,FR\ntitle,Hej,Salut\nnope,a,b");
is("what is not here is named", [odd.markets, odd.variables], [["FR"], ["nope"]]);
is("a file with no market says so", !!changed("a,b\n1,2").error, true);
is("and an empty one", !!changed("").error, true);
is("and one with no variable of ours", !!changed("Variable,SE\nnope,Hej").error, true);

{
  const broken = { ...table, rows: [row("SE", "Ett\rTvå", "")] };
  is("a return and a line feed are the same break", Csv.compare(Csv.parse(Csv.write(Csv.fromTable(broken))), broken).changes, []);
}

const bytes = (...b) => new Uint8Array(b);
is("utf-8", Csv.decode(new TextEncoder().encode("å")), { text: "å", sure: true });
is("Excel's plain CSV is a guess", Csv.decode(bytes(0xE5)), { text: "å", sure: false });
is("utf-16", Csv.decode(bytes(0xFF, 0xFE, 0xE5, 0)).text, "å");

console.log(fails ? `csv.js: ${fails} failed` : "csv.js: all assertions passed");
process.exit(fails ? 1 : 0);
