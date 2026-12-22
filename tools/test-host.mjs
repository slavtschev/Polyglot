/*
  test-host.mjs - runs the host's own files against a small stand-in for
  a project, outside After Effects.

  It covers what decides whether data is kept or lost: whether stored
  data belongs to the project it is found in, what is forgotten when a
  person picks some of it, and what a copy of a variable is called. It
  proves the logic, not After Effects: replaceSource and the XMP library
  here do as little as the code needs.
*/
import { readFileSync } from "node:fs";
import vm from "node:vm";

const HOST = new URL("../host/", import.meta.url);

class CompItem {}
class FootageItem {}
class TextLayer {}

let nextId = 1;

function project(items = []) {
  const p = { xmpPacket: "", file: null, rootFolder: {}, items };
  Object.defineProperty(p, "numItems", { get: () => items.length });
  p.item = (i) => items[i - 1];
  return p;
}

function comp(name, id, marks = []) {
  const c = Object.assign(new CompItem(), { name, id: id || nextId++, width: 1920, height: 1080 });
  c.layers = marks.map((m, i) => ({ name: m, comment: `◆ ${m}`, index: i + 1, source: null }));
  Object.defineProperty(c, "numLayers", { get: () => c.layers.length });
  c.layer = (i) => c.layers[i - 1];
  return c;
}

function footage(name, id) {
  return Object.assign(new FootageItem(), { name, id, file: { fsName: `/f/${name}` } });
}

/* the packet is just the properties, as JSON */
class XMPMeta {
  constructor(packet) { this.p = packet ? JSON.parse(packet) : {}; }
  getProperty(ns, k) { return this.p[k] === undefined ? undefined : { value: this.p[k] }; }
  setProperty(ns, k, v) { this.p[k] = v; }
  deleteProperty(ns, k) { delete this.p[k]; }
  serialize() { return JSON.stringify(this.p); }
  static registerNamespace() {}
}

function ExternalObject() {}
ExternalObject.AdobeXMPScript = {};

const app = { project: project(), beginUndoGroup() {}, endUndoGroup() {}, version: "24.0" };
const ctx = vm.createContext({
  app, CompItem, FootageItem, TextLayer, XMPMeta, ExternalObject,
  FolderItem: class {}, AVLayer: class {}, $: { global: {} }
});

/* host.jsx with its includes put in place, minus json2 */
const load = (name) => readFileSync(new URL(name, HOST), "utf8")
  .replace(/^#include "([^"]+)"/gm, (all, f) => (f === "json2.jsx" ? "" : load(f)));
vm.runInContext(load("host.jsx").replace(/^#.*$/gm, ""), ctx);

const call = (name, args = {}) => JSON.parse(ctx.pgCall(name, JSON.stringify(args)));
const store = () => JSON.parse(JSON.parse(app.project.xmpPacket).data);

let fails = 0;
function is(name, got, want) {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    fails++;
    console.log(`  FAIL ${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
  }
}
const names = () => call("getVariables").data.variables.map((v) => v.name);

/* ---- copies ---- */
app.project = project([comp("Master_16x9", 7, ["title", "title", "bg"])]);
for (const n of ["title", "bg", "logo"]) call("addVariable", { name: n, type: n === "title" ? "Text" : "Footage" });
is("a copy needs no name", call("duplicateVariable", { name: "title" }).data.names, ["title 2"]);
is("directly under the original", names(), ["title", "title 2", "bg", "logo"]);
is("a copy of a copy counts on", call("duplicateVariable", { name: "title 2" }).data.names, ["title 3"]);
is("several at once", call("duplicateVariable", { names: ["bg", "logo"] }).data.names, ["bg 2", "logo 2"]);
is("each under its own", names(), ["title", "title 2", "title 3", "bg", "bg 2", "logo", "logo 2"]);
is("several deleted", call("deleteVariable", { names: ["title 2", "title 3", "bg 2", "logo 2"] }).ok, true);
is("only those", names(), ["title", "bg", "logo"]);
is("marks cleared with it", call("deleteVariable", { name: "title" }).data.marksCleared, 2);
is("an unknown one refuses", call("deleteVariable", { names: ["bg", "nope"] }).ok, false);
is("and deletes nothing", names(), ["bg", "logo"]);

/* ---- a rename takes what was entered with it ---- */
const setUp = {
  outputs: [{ id: 7, name: "Master_16x9" }],
  variables: [{ name: "title", type: "Text" }, { name: "bg", type: "Footage" }],
  markets: ["DE", "AT"],
  content: { DE: { title: { text: "Hallo" }, bg: { file: "/f/a.mp4" } }, AT: { title: { from: "DE" } } },
  accepted: { "DE/title": "Hallo", "AT/title": "Hallo" },
  options: { bg: [{ name: "a", path: "/f/a.mp4" }] },
  marketFonts: { DE: "Arial" }, marketFontsPS: { DE: "ArialMT" },
  presets: [{ name: "TVC" }], folderPresets: { TV: "TVC" }
};
const fresh = (over = {}, items = [comp("Master_16x9", 7, ["title"])]) => {
  app.project = project(items);
  app.project.xmpPacket = JSON.stringify({ data: JSON.stringify({ ...setUp, ...over }) });
};
fresh();
call("renameVariable", { from: "bg", to: "backdrop" });
is("renamed, with its file", store().content.DE, { title: { text: "Hallo" }, backdrop: { file: "/f/a.mp4" } });
is("and its versions", Object.keys(store().options), ["backdrop"]);

/* ---- forgetting some of it ---- */
fresh();
const kinds = call("storedData").data.items.map((i) => `${i.kind}:${i.key}`);
is("everything is listed", kinds, ["variable:title", "variable:bg", "output:Master_16x9",
  "content:DE", "content:AT", "font:DE", "files:bg", "preset:TVC", "accepted:"]);
is("says who reads it", call("storedData").data.items.find((i) => i.key === "DE").detail, "2 fields, read by AT");
is("one market forgotten", call("forgetStored", { items: [{ kind: "content", key: "DE" }] }).data.forgotten, 1);
is("the other stays", Object.keys(store().content), ["AT"]);
is("with what was accepted there", store().accepted, { "AT/title": "Hallo" });
is("the variables stay", names(), ["title", "bg"]);
call("forgetStored", { items: [{ kind: "variable", key: "bg" }, { kind: "preset", key: "TVC" }, { kind: "font", key: "DE" }] });
is("a variable goes with its files", [names(), store().options], [["title"], {}]);
is("a preset goes from the folders using it", [store().presets, store().folderPresets], [[], {}]);
is("a font goes in both forms", [store().marketFonts, store().marketFontsPS], [{}, {}]);
is("the layer keeps its mark", app.project.item(1).layer(1).comment, "◆ title");
is("nothing chosen refuses", call("forgetStored", { items: [] }).ok, false);

/* ---- another project's data ---- */
fresh({}, [comp("Something else", 3)]);
is("not this project's", [call("storedData").data.foreign.variables, names()], [2, []]);
fresh({}, [footage("clip.mp4", 7)]);
is("an item with the same id is not proof", names(), []);
fresh({}, [comp("Renamed", 7)]);
is("a renamed comp still is", names(), ["title", "bg"]);

fresh({}, [comp("Something else", 3)]);
call("addVariable", { name: "mine", type: "Text" });
is("work goes on", names(), ["mine"]);
is("and the older data is still there", call("storedData").data.foreign.variables, 2);
is("taking it would lose this", call("claimStoredData").ok, false);
is("so nothing changed", names(), ["mine"]);
call("forgetForeign");
is("forgetting it keeps this", [names(), call("storedData").data.foreign], [["mine"], null]);

fresh({}, [comp("Something else", 3)]);
is("taken when there is nothing to lose", call("claimStoredData").ok, true);
is("and used", [names(), call("storedData").data.foreign], [["title", "bg"], null]);

/* ---- check, on a market that has its file ---- */
fresh({ content: { DE: { title: { text: "Hallo" }, bg: { file: "/f/a.mp4", scale: { "DE_Master_16x9": 134 } } } },
  markets: ["DE"], naming: { place: "prefix", strip: "" } },
  [comp("Master_16x9", 7, ["title", "bg"]), comp("DE_Master_16x9", 8, ["title", "bg"])]);
is("enlarged, not missing", call("checkItems").data.items.map((i) => `${i.variable} ${i.issue} ${i.percent}`), ["bg enlarged 134"]);
fresh({ content: { DE: { title: { text: "Hallo" }, bg: { file: "/f/a.mp4", scale: { "DE_Master_16x9": 100 } } } },
  markets: ["DE"], naming: { place: "prefix", strip: "" } },
  [comp("Master_16x9", 7, ["title", "bg"]), comp("DE_Master_16x9", 8, ["title", "bg"])]);
is("a file that fits is not an item", call("checkItems").data.items.length, 0);

console.log(fails ? `Host: ${fails} failed` : "Host: all assertions passed");
process.exit(fails ? 1 : 0);
