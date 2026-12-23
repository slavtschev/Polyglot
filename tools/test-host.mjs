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
  Object.defineProperty(c, "usedIn", { get: () => usersOf(c) });
  return c;
}

function footage(name, id) {
  const f = Object.assign(new FootageItem(), { name, id, file: { fsName: `/f/${name}`, name }, width: 1920, height: 1080,
    duration: 10, mainSource: { isStill: false } });
  f.replace = (to) => { f.file = { fsName: to.fsName, name: to.name }; f.name = to.name; f.width = 1080; f.duration = 6; };
  /* the comps whose layers show it, as After Effects answers */
  Object.defineProperty(f, "usedIn", { get: () => usersOf(f) });
  return f;
}

function usersOf(item) {
  return app.project.items.filter((c) => c.layers && c.layers.some((l) => l.source === item));
}

class File {
  constructor(path) { this.fsName = path; this.name = path.split("/").pop(); this.displayName = this.name; }
  get exists() { return !/gone/.test(this.fsName); }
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
  app, File, CompItem, FootageItem, TextLayer, XMPMeta, ExternalObject,
  FolderItem: class {}, $: { global: {} }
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

/* ---- a file swapped where it stands ---- */
{
  const root = {};
  const folder = (name, parentFolder) => ({ name, parentFolder });
  const de = folder("DE", folder("Localised", root));
  const clip = footage("clip.mp4", 20);
  const other = footage("clip.mp4", 21);
  const next = footage("next.mp4", 22);
  const inner = comp("grade", 30, ["x"]);
  const master = comp("Master_16x9", 7, ["title", "bg"]);
  const market = comp("DE_Master_16x9", 8, ["title", "bg"]);
  inner.layers[0].source = clip;
  inner.layers[0].comment = "";
  master.layers[1].source = other;
  market.layers[1].source = clip;
  market.layers[0].source = inner;
  for (const c of [inner, master, clip, other, next]) c.parentFolder = root;
  market.parentFolder = folder("Output", de);
  fresh({ content: { DE: { bg: { file: "/f/clip.mp4", scale: { DE_Master_16x9: 100 } } }, AT: { bg: { file: "/f/clip.mp4" } } },
    markets: ["DE"], naming: { place: "prefix", strip: "" }, options: {} },
    [master, market, inner, clip, other, next]);
  app.project.rootFolder = root;

  const of = (id) => call("projectFiles").data.files.find((f) => f.id === id);
  is("which comps show it", of(20).comps, ["DE_Master_16x9", "grade"]);
  is("and the market it reaches", of(20).markets, ["DE"]);
  is("the master's own reaches none", [of(21).comps, of(21).markets], [["Master_16x9"], []]);
  is("a missing file refuses", call("replaceFootage", { id: 20, path: "/f/gone.mp4" }).ok, false);
  is("the same file refuses", call("replaceFootage", { id: 20, path: "/f/clip.mp4" }).ok, false);

  const done = call("replaceFootage", { id: 20, from: 22 });
  is("swapped", [done.ok, clip.file.fsName, other.file.fsName], [true, "/f/next.mp4", "/f/clip.mp4"]);
  is("the size and length are told", [done.data.before, done.data.after],
    [{ width: 1920, height: 1080, seconds: 10 }, { width: 1080, height: 1080, seconds: 6 }]);
  is("the market's record follows, its scale kept", store().content.DE.bg, { file: "/f/next.mp4", scale: { DE_Master_16x9: 100 } });
  is("a market that does not show it does not", store().content.AT.bg.file, "/f/clip.mp4");
  is("and it joins the variable's files", store().options.bg, [{ name: "next", path: "/f/next.mp4" }]);
}
{
  fresh({ content: {} }, [footage("a.mp4", 5)]);
  is("nothing set up is needed", call("replaceFootage", { id: 5, path: "/f/b.mp4" }).ok, true);
  is("and nothing is stored for it", call("projectFiles").data.files.map((f) => f.path), ["/f/b.mp4"]);
}

/* ---- Logo was a type of its own, and is footage on Fit ---- */
{
  fresh({ variables: [{ name: "mark", type: "Logo", group: "Brand" }, { name: "bg", type: "Footage" }],
    settings: { mark: { forAll: { fit: "Width" }, perLayer: { "7:1": { position: "top left" } } } } },
    [comp("Master_16x9", 7, ["mark"])]);
  is("a logo is read as footage", call("getVariables").data.variables.map((v) => v.type), ["Footage", "Footage"]);
  const now = call("variableSettings", { variable: "mark" }).data;
  is("that is never cropped", [now.forAll, now.fitChosen], [{ fit: "Fit", length: "Keep" }, true]);
  is("where it was put", now.layers.map((l) => l.exception), [{ position: "top left" }]);
  is("no logo can be made", call("addVariable", { name: "x", type: "Logo" }).ok, false);
  is("a length alone does not choose a fit",
    call("setVariableSettings", { variable: "bg", forAll: { length: "Loop" } }).data.forAll, { fit: "Fill", length: "Loop" });
  is("so none is stored", [store().settings.bg.forAll, call("variableSettings", { variable: "bg" }).data.fitChosen],
    [{ length: "Loop" }, false]);
}

/* ---- a layer with a transform and a place in time ----

   As much of one as placing a file touches. Changing the source keeps
   the transform, as After Effects does, which is why it has to be set. */
class AVLayer {
  constructor(name, source, over = {}) {
    Object.assign(this, { id: nextId++, name, comment: "", source, index: 1, startTime: 0, inPoint: 0, outPoint: 10,
      timeRemapEnabled: false }, over);
    const prop = (value) => ({ value, numKeys: 0, setValue(v) { this.value = [...v]; }, expression: "" });
    this.t = { "Anchor Point": prop([source.width / 2, source.height / 2]), Scale: prop(over.scale || [100, 100]),
      Position: prop(over.at || [960, 540]), Rotation: prop(0) };
    this.t.Rotation.value = 0;
    delete this.scale; delete this.at;
  }
  get width() { return this.source.width; }
  get height() { return this.source.height; }
  property(n) { return n === "Transform" ? { property: (p) => this.t[p] } : (this.t[n] || { expression: "" }); }
  replaceSource(item) { this.source = item; this.swaps = (this.swaps || 0) + 1; }
  /* where its edges are in the comp, which is what a person sees */
  get box() {
    const [a, s, p] = ["Anchor Point", "Scale", "Position"].map((k) => this.t[k].value);
    return [p[0] - a[0] * s[0] / 100, p[1] - a[1] * s[1] / 100, this.width * s[0] / 100, this.height * s[1] / 100]
      .map((n) => Math.round(n));
  }
  twin() {
    const l = new AVLayer(this.name, this.source, { comment: this.comment, index: this.index, startTime: this.startTime,
      inPoint: this.inPoint, outPoint: this.outPoint });
    for (const k of Object.keys(this.t)) l.t[k].value = Array.isArray(this.t[k].value) ? [...this.t[k].value] : this.t[k].value;
    return l;
  }
}
const put = (c, ...layers) => {
  c.layers = layers;
  layers.forEach((l, i) => { l.index = i + 1; l.containingComp = c; });
  return c;
};
const sized = (item, width, height, over = {}) => Object.assign(item, { width, height }, over);

/* ---- files go where the design put them, however many go in ---- */
{
  const mark = sized(footage("mark.png", 50), 400, 200, { duration: 0 });
  const wide = sized(footage("wide.png", 51), 800, 100, { duration: 0 });
  const tall = sized(footage("tall.png", 52), 100, 400, { duration: 0 });
  const same = sized(footage("same.png", 53), 400, 200, { duration: 0 });
  const layer = new AVLayer("Logo", mark, { comment: "◆ logo", at: [300, 200] });
  const master = put(comp("Master_16x9", 7), layer);
  const de = put(comp("DE_Master_16x9", 8), layer.twin());
  const mine = de.layers[0];
  const start = (settings = {}) => fresh({ variables: [{ name: "logo", type: "Footage" }], markets: ["DE"], content: {}, settings,
    naming: { place: "prefix", strip: "" } }, [master, de, mark, wide, tall, same]);

  start({ logo: { forAll: { fit: "Fit" } } });
  call("setFile", { markets: ["DE"], variable: "logo", id: 51 });
  is("a wide one inside the frame", mine.box, [100, 175, 400, 50]);
  call("setFile", { markets: ["DE"], variable: "logo", id: 52 });
  is("then a tall one, as tall as the frame and not the last one", mine.box, [275, 100, 50, 200]);
  call("setFile", { markets: ["DE"], variable: "logo", path: null });
  is("and the master's back as it was", [mine.source.id, mine.box, store().placed], [50, layer.box, {}]);

  call("setFile", { markets: ["DE"], variable: "logo", id: 52 });
  mine.t.Position.value = [500, 500];
  call("setFile", { markets: ["DE"], variable: "logo", id: 51 });
  is("moved by hand, it stays where it was moved to", mine.box, [300, 475, 400, 50]);
  call("setFile", { markets: ["DE"], variable: "logo", path: null });
  is("and so does the master's", [mine.source.id, mine.box], [50, [300, 400, 400, 200]]);

  mine.t.Position.value = [300, 200];
  start({ logo: { forAll: { fit: "Fit" }, perLayer: { "7:1": { position: "top left" } } } });
  call("setFile", { markets: ["DE"], variable: "logo", id: 51 });
  is("the master layer's own position is the market's too", mine.box, [100, 100, 400, 50]);

  mine.t.Position.value = [300, 200]; mine.t.Scale.value = [-100, 100]; mine.source = mark; mine.t["Anchor Point"].value = [200, 100];
  start();
  call("setFile", { markets: ["DE"], variable: "logo", id: 53 });
  is("the same size keeps a flip", mine.t.Scale.value, [-100, 100]);

  mine.t.Scale.value = [100, 100]; mine.source = mark; mine.t["Anchor Point"].value = [200, 100];
  start();
  const filled = call("setFile", { markets: ["DE"], variable: "logo", id: 52 }).data;
  is("with no fit chosen it fills", [mine.box[2], filled.fitted], [400, 0]);
  tall.mainSource = { isStill: true, hasAlpha: true };
  const fitted = call("setFile", { markets: ["DE"], variable: "logo", id: 52 }).data;
  is("unless it can be seen through", [mine.box[3], fitted.fitted], [200, 1]);
}

/* ---- a market made in Organise takes its font when it goes ---- */
{
  fresh({ customMarkets: [], markets: [], marketFonts: {}, marketFontsPS: {} }, []);
  is("a market is made", call("addCustomMarket", { code: "NORD", name: "Nordics" }).ok, true);
  const d = store();
  d.marketFonts = { NORD: "Inter", SE: "Inter" };
  d.marketFontsPS = { NORD: "Inter-Regular", SE: "Inter-Regular" };
  fresh(d, []);
  is("and forgotten", call("forgetCustomMarket", { code: "NORD" }).data.markets, []);
  is("its font with it, nobody else's", [store().marketFonts, store().marketFontsPS],
    [{ SE: "Inter" }, { SE: "Inter-Regular" }]);
}

/* ---- any comp can be sent, and two of one name are two ---- */
{
  const added = [];
  const twins = [comp("End", 40), comp("End", 41)];
  app.project = project(twins);
  app.project.renderQueue = { numItems: 0, items: { add: (c) => {
    added.push(c.id);
    const om = { file: null, applyTemplate() {} };
    return { status: "Q", applyTemplate() {}, outputModule: () => om, render: false };
  } } };
  ctx.RQItemStatus = { QUEUED: "Q" };
  ctx.Folder = class { constructor(p) { this.fsName = p; this.exists = true; } };
  app.project.xmpPacket = JSON.stringify({ data: JSON.stringify({ outputs: [], variables: [], saveTo: "/out",
    presets: [{ name: "P", render: "r", output: "o" }] }) });
  const row = (id) => ({ comp: "End", id, folder: "", market: null, any: true });
  const sent = call("addToRenderQueue", { comps: [row(40), row(41)] });
  is("each by its own id", added, [40, 41]);
  is("and neither renders over the other", sent.data.comps.map((c) => c.file), ["/out/End", "/out/End 2"]);
}

console.log(fails ? `Host: ${fails} failed` : "Host: all assertions passed");
process.exit(fails ? 1 : 0);
