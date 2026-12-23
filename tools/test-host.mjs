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

/* ---- every tab counts the same items, and Check can show them ---- */
fresh({ content: { DE: { title: { text: "Hallo", fit: { "DE_Master_16x9": 64 } } } },
  markets: ["DE"], accepted: {}, naming: { place: "prefix", strip: "" } },
  [comp("Master_16x9", 7, ["title", "bg"]), comp("DE_Master_16x9", 8, ["title", "bg"])]);
{
  const flags = () => { const t = call("contentTable").data; return [t.flagged, t.rows[0].flagged, t.rows[0].cells.map((c) => c.flag)]; };
  is("Content flags what Check lists", flags(), [2, 2, ["scaled", "missing-file"]]);
  is("the tab says the same", [call("flagged").data.flagged, call("checkItems").data.items.length], [2, 2]);
  is("and so does Export", call("exportTree").data.flagged, 2);
  call("acceptCheckItem", { key: "DE/title", against: "Hallo" });
  is("what is accepted is quiet everywhere", [flags(), call("exportTree").data.flagged], [[1, 1, [null, "missing-file"]], 1]);
  is("each market comp beside its master", call("checkItems").data.frames, { DE: [{ comp: "DE_Master_16x9", id: 8, width: 1920, height: 1080,
    master: { comp: "Master_16x9", id: 7, width: 1920, height: 1080 } }] });
}

/* ---- a missing file, found again ---- */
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

  is("one that is there is not found again", call("replaceFootage", { id: 20, path: "/f/next.mp4" }).ok, false);
  clip.footageMissing = true;
  is("a file that is not there refuses", call("replaceFootage", { id: 20, path: "/f/gone.mp4" }).ok, false);
  const done = call("replaceFootage", { id: 20, path: "/f/next.mp4" });
  is("which comps and markets it is back in", [done.data.comps, done.data.markets], [["DE_Master_16x9", "grade"], ["DE"]]);
  is("swapped", [done.ok, clip.file.fsName, other.file.fsName], [true, "/f/next.mp4", "/f/clip.mp4"]);
  is("the size and length are told", [done.data.before, done.data.after],
    [{ width: 1920, height: 1080, seconds: 10 }, { width: 1080, height: 1080, seconds: 6 }]);
  is("the market's record follows, its scale kept", store().content.DE.bg, { file: "/f/next.mp4", scale: { DE_Master_16x9: 100 } });
  is("a market that does not show it does not", store().content.AT.bg.file, "/f/clip.mp4");
  is("and it joins the variable's files", store().options.bg, [{ name: "next", path: "/f/next.mp4" }]);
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

/* ---- whole pre-comps, one per market ---- */
{
  class FolderItem {
    constructor(name) { this.name = name; this.id = nextId++; }
    get numItems() { return app.project.items.filter((x) => x.parentFolder === this).length; }
    item(i) { return app.project.items.filter((x) => x.parentFolder === this)[i - 1]; }
  }
  ctx.FolderItem = FolderItem;
  const words = (name, text, size) => Object.assign(new TextLayer(), {
    name, id: nextId++, comment: `◆ ${name}`, source: null,
    doc: { text, fontSize: size, leading: 0, autoLeading: true, font: "Arial" },
    property() { const l = this; return { get value() { return { ...l.doc }; }, setValue(v) { l.doc = { ...v }; } }; },
    twin() { const t = words(name, text, size); t.doc = { ...this.doc }; return t; }
  });
  const root = { get numItems() { return app.project.items.filter((x) => x.parentFolder === root).length; },
    item: (i) => app.project.items.filter((x) => x.parentFolder === root)[i - 1] };
  const real = (c, ...layers) => {
    put(c, ...layers);
    c.duration = c.duration || 10;
    c.parentFolder = c.parentFolder || root;
    c.duplicate = () => {
      const d = real(comp(c.name + " 2"), ...c.layers.map((l) => l.twin()));
      sized(d, c.width, c.height, { duration: c.duration });
      app.project.items.push(d);
      return d;
    };
    return c;
  };
  const card = real(comp("EndCard", 60), words("title", "Master", 80));
  const promo = real(sized(comp("EndCard_promo", 61), 1080, 1080, { duration: 3 }), words("title", "Promo", 40));
  const plain = real(comp("Sting", 62));
  const slot = new AVLayer("Card", card, { comment: "◆ card", startTime: 4, inPoint: 4, outPoint: 9 });
  const master = real(comp("Master_16x9", 7), slot);
  const wrap = real(comp("Wrap", 63), new AVLayer("in", master));
  fresh({ variables: [{ name: "title", type: "Text" }, { name: "card", type: "Pre-comp" }], markets: [], options: {},
    settings: { title: { forAll: { autoScale: false } } },
    content: { DE: { title: { text: "Hallo" } }, SE: {} }, marketFonts: {}, accepted: {} }, [master, card, promo, plain, wrap]);
  app.project.rootFolder = root;
  app.project.items.addFolder = (name) => { const f = new FolderItem(name); f.parentFolder = root; app.project.items.push(f); return f; };
  is("two markets", [call("localiseMarket", { market: "DE" }).ok, call("localiseMarket", { market: "SE" }).ok], [true, true]);

  const named = (n) => app.project.items.find((x) => x.name === n);
  const de = named("DE_Master_16x9").layers[0];
  const se = named("SE_Master_16x9").layers[0];
  const cell = (m) => call("contentTable").data.rows.find((r) => r.market === m).cells[1];
  is("none chosen is the master's, and not missing", [cell("SE").set, cell("SE").comp.id, cell("SE").comp.shows === se.source.id], [true, null, true]);
  is("nor for Check", call("checkItems").data.items.filter((i) => i.variable === "card").length, 0);

  const list = call("projectComps", { variable: "card" }).data.comps;
  is("the markets' copies are not offered", list.map((c) => c.name), ["EndCard", "EndCard_promo", "Master_16x9", "Sting", "Wrap"]);
  is("nor what holds the layer itself", list.filter((c) => c.blocked).map((c) => c.name), ["Master_16x9", "Wrap"]);
  is("and choosing one refuses", call("setPrecomp", { markets: ["DE"], variable: "card", id: 63 }).ok, false);
  is("a file refuses too", call("setFile", { markets: ["DE"], variable: "card", path: "/f/a.mp4" }).ok, false);

  const homely = de.source;
  const done = call("setPrecomp", { markets: ["DE", "SE"], variable: "card", id: 61 });
  is("swapped", [done.ok, done.error], [true, undefined]);
  is("each its own copy", [de.source.name, se.source.name], ["DE_EndCard_promo", "SE_EndCard_promo"]);
  is("in its own folder", [de.source.parentFolder.name, de.source.parentFolder.parentFolder.name], ["Precomps", "DE"]);
  is("with its own words", [de.source.layers[0].doc.text, se.source.layers[0].doc.text], ["Hallo", "Promo"]);
  is("at that comp's own size", de.source.layers[0].doc.fontSize, 40);
  is("the original untouched", promo.layers[0].doc.text, "Promo");
  is("fitted, not cropped", de.box, [420, 0, 1080, 1080]);
  is("where it was in time", [de.startTime, de.inPoint], [4, 4]);
  is("the size and the gap are told", [done.data.resized.to, done.data.shortBy, done.data.copied.length], [{ w: 1080, h: 1080 }, 2, 2]);
  is("stored as what was chosen", store().content.DE.card, { comp: 61, name: "EndCard_promo", scale: { DE_Master_16x9: 100 } });

  const count = app.project.items.length;
  call("setPrecomp", { markets: ["SE"], variable: "card", id: 62 });
  is("nothing connected in it is shared", se.source, plain);
  call("setPrecomp", { markets: ["SE"], variable: "card", id: 61 });
  is("the copy is used again", [se.source.name, app.project.items.length], ["SE_EndCard_promo", count]);

  call("setContent", { market: "DE", variable: "title", text: "Tag" });
  is("words typed reach the one in place", [de.source.layers[0].doc.text, homely.layers[0].doc.text], ["Tag", "Master"]);
  call("setPrecomp", { markets: ["DE"], variable: "card", id: null });
  is("the market's own back, with the words of now", [de.source.id, de.source.layers[0].doc.text], [homely.id, "Tag"]);
  is("and its size and place", [de.box, de.outPoint, store().content.DE.card], [slot.box, 9, undefined]);

  app.project.items.splice(app.project.items.indexOf(promo), 1);
  is("a market's copy outlives the comp it came from", [cell("SE").set, cell("SE").comp.name], [true, "EndCard_promo"]);
  se.source = null;
  is("and only a layer left with nothing is gone", [cell("SE").set, cell("SE").comp.gone], [false, true]);
  is("which Check says", call("checkItems").data.items.filter((i) => i.issue === "missing-comp").map((i) => i.market), ["SE"]);
}

/* ---- made again from the master ---- */
{
  nextId = 200;                      /* clear of the ones given by hand below */
  const root = { get numItems() { return app.project.items.filter((x) => x.parentFolder === root).length; },
    item: (i) => app.project.items.filter((x) => x.parentFolder === root)[i - 1] };
  const TextL = (name, text, size) => Object.assign(new TextLayer(), {
    name, id: nextId++, comment: `◆ ${name}`, source: null,
    doc: { text, fontSize: size, leading: 0, autoLeading: true, font: "Arial" },
    property() { const l = this; return { get value() { return { ...l.doc }; }, setValue(v) { l.doc = { ...v }; } }; },
    twin() { const t = TextL(name, text, size); t.doc = { ...this.doc }; return t; }
  });
  const real = (c, ...layers) => {
    put(c, ...layers);
    c.duration = c.duration || 10;
    c.parentFolder = c.parentFolder || root;
    c.remove = () => {
      app.project.items.splice(app.project.items.indexOf(c), 1);
      for (const x of app.project.items) for (const l of x.layers || []) if (l.source === c) l.source = null;
    };
    c.duplicate = () => {
      if (c.broken) throw new Error("After Effects said no.");
      const d = real(comp(c.name + " 2"), ...c.layers.map((l) => l.twin()));
      sized(d, c.width, c.height, { duration: c.duration });
      app.project.items.push(d);
      return d;
    };
    return c;
  };
  const art = Object.assign(sized(footage("art.png", 70), 400, 200, { duration: 0 }), { parentFolder: root });
  const own = Object.assign(sized(footage("own.png", 71), 800, 100, { duration: 0 }), { parentFolder: root });
  const inner = real(comp("Inner", 72), TextL("title", "Master", 80));
  const card = real(comp("Card", 73));
  const swapIn = real(comp("Card_se", 74), TextL("title", "Card", 40));
  const wide = real(comp("Master_16x9", 7), new AVLayer("in", inner), new AVLayer("logo", art, { at: [300, 200], comment: "◆ logo" }),
    new AVLayer("card", card, { comment: "◆ card" }));
  const tall = real(comp("Master_9x16", 9), new AVLayer("in", inner));
  fresh({ outputs: [{ id: 7, name: "Master_16x9" }, { id: 9, name: "Master_9x16" }],
    variables: [{ name: "title", type: "Text" }, { name: "logo", type: "Footage" }, { name: "card", type: "Pre-comp" }],
    markets: [], options: {}, content: {}, copies: {}, designed: {}, placed: {}, accepted: {}, marketFonts: {},
    settings: { title: { forAll: { autoScale: false } }, logo: { forAll: { fit: "Fit" } } } }, [art, own, inner, card, swapIn, wide, tall]);
  app.project.rootFolder = root;
  app.project.items.addFolder = (name) => { const f = new ctx.FolderItem(name); f.parentFolder = root; app.project.items.push(f); return f; };
  const named = (n) => app.project.items.find((x) => x.name === n);
  const compNames = () => app.project.items.filter((x) => x instanceof CompItem).map((x) => x.name).sort();
  const layerIn = (c, n) => named(c).layers.find((l) => l.name === n);

  call("localiseMarket", { market: "SE" });
  call("localiseMarket", { market: "DK" });
  call("setContent", { market: "SE", variable: "title", text: "Hej" });
  call("setContent", { market: "DK", variable: "title", from: "SE" });
  call("setFile", { market: "SE", variable: "logo", id: 71 });
  call("setPrecomp", { markets: ["SE"], variable: "card", id: 74 });
  const before = compNames();
  const oldId = named("SE_Master_16x9").id;
  const dk = named("DK_Master_16x9").id;
  /* somebody's own comp, with a market's inside it */
  const reel = real(comp("Reel", 75), new AVLayer("se", named("SE_Master_16x9")));
  app.project.items.push(reel);

  /* the master changes */
  layerIn("Master_16x9", "logo").t.Position.value = [500, 200];
  inner.layers[0].doc.fontSize = 60;
  wide.layers.push(new AVLayer("new", art, { index: 4, containingComp: wide }));

  const done = call("rebuildMarket", { market: "SE" });
  is("rebuilt", [done.error, done.data && done.data.comps, done.data && done.data.missing, done.data && done.data.left], [undefined, 2, [], []]);
  is("as many comps as there were, by the same names", compNames(), [...before, "Reel"].sort());
  is("new ones", [named("SE_Master_16x9").id === oldId, named("SE_Master_16x9").layers.length], [false, 4]);
  is("the words back, at the master's new size", layerIn("SE_Inner", "title").doc, { text: "Hej", fontSize: 60, leading: 0, autoLeading: true, font: "Arial" });
  is("the file back, where the master has it now", [layerIn("SE_Master_16x9", "logo").source.name, layerIn("SE_Master_16x9", "logo").box], ["own.png", [300, 175, 400, 50]]);
  is("the pre-comp back, with the words in it", [layerIn("SE_Master_16x9", "card").source.name, layerIn("SE_Card_se", "title").doc.text], ["SE_Card_se", "Hej"]);
  is("both formats share the one copy", layerIn("SE_Master_9x16", "in").source === layerIn("SE_Master_16x9", "in").source, true);
  is("what is stored is what it was", [store().content.SE.logo, store().content.SE.card.comp, store().markets], [{ file: "/f/own.png", scale: { SE_Master_16x9: 50 } }, 74, ["SE", "DK"]]);
  is("a comp that used it uses the new one", reel.layers[0].source === named("SE_Master_16x9"), true);
  is("the other market is not touched", named("DK_Master_16x9").id, dk);
  is("nothing is known of comps that are gone", Object.keys(store().placed).every((k) => app.project.items.some((x) => String(x.id) === k.split(":")[0])), true);

  /* stopped half way */
  const was = store();
  const ids = app.project.items.map((x) => x.id);
  tall.broken = true;
  const no = call("rebuildMarket", { market: "SE" });
  is("it says it was not done", [no.ok, /as it was/.test(no.error)], [false, true]);
  is("and the market is as it was", [app.project.items.filter((x) => x instanceof CompItem).map((x) => x.id), compNames()],
    [ids.filter((id) => app.project.items.some((x) => x.id === id && x instanceof CompItem)), [...before, "Reel"].sort()]);
  is("in the store too", [store().content, store().copies, store().designed, store().placed], [was.content, was.copies, was.designed, was.placed]);
  tall.broken = false;

  /* a chosen comp deleted since: the market's copy is all there is */
  swapIn.remove();
  const copy = named("SE_Card_se").id;
  is("still rebuilt", call("rebuildMarket", { market: "SE" }).ok, true);
  is("and the copy kept", [layerIn("SE_Master_16x9", "card").source.id, named("SE_Card_se").id], [copy, copy]);
  is("words taken from another market", [call("rebuildMarket", { market: "DK" }).ok, layerIn("DK_Inner", "title").doc.text, store().content.DK.title.from], [true, "Hej", "SE"]);
  is("a market nobody made refuses", call("rebuildMarket", { market: "FR" }).ok, false);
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

/* ---- assets swapped in the comps somebody chose ---- */
{
  const root = {};
  const dir = (name, parentFolder) => ({ name, parentFolder });
  const de = dir("Output", dir("DE", dir("Localised", root)));
  const stock = dir("Stock", root);
  const still = (name, id, w, h) => Object.assign(sized(footage(name, id), w, h, { duration: 0 }), { parentFolder: stock });
  const real = (c, ...layers) => {
    put(c, ...layers);
    c.duration = c.duration || 10;
    c.parentFolder = c.parentFolder || root;
    c.duplicate = () => {
      const d = real(comp(c.name + " 2"), ...c.layers.map((l) => l.twin()));
      app.project.items.push(d);
      return d;
    };
    return c;
  };
  class ImportOptions { constructor(file) { this.file = file; } }
  ctx.ImportOptions = ImportOptions;
  const set = () => {
    const art = still("art.png", 50, 400, 200);
    const wide = still("wide.png", 51, 800, 100);
    const tall = still("tall.png", 52, 100, 400);
    const clip = Object.assign(sized(footage("clip.mp4", 53), 1920, 1080, { duration: 4 }), { parentFolder: stock });
    const plate = Object.assign(sized(footage("plate.mp4", 54), 1920, 1080, { duration: 10 }), { parentFolder: stock });
    const shared = real(comp("Shared", 30), new AVLayer("art in", art, { at: [300, 200] }));
    const a = real(comp("Master_16x9", 7), new AVLayer("art", art, { at: [300, 200], comment: "◆ logo" }), new AVLayer("pre", shared),
      new AVLayer("bg", plate, { startTime: 2, inPoint: 3, outPoint: 9 }));
    const b = real(comp("Other", 9), new AVLayer("pre", shared), new AVLayer("art", art, { at: [300, 200] }));
    const m = real(comp("DE_Master_16x9", 8), ...a.layers.map((l) => l.twin()));
    m.parentFolder = de;
    fresh({ outputs: [{ id: 7, name: "Master_16x9" }], variables: [{ name: "logo", type: "Footage" }], markets: ["DE"], content: {}, options: {},
      settings: { logo: { forAll: { fit: "Fit" } } }, naming: { place: "prefix", strip: "" } }, [a, b, m, shared, art, wide, tall, clip, plate]);
    app.project.rootFolder = root;
    app.project.importFile = (o) => { const f = Object.assign(footage(o.file.name, nextId++), { parentFolder: root }); app.project.items.push(f); return f; };
    return { art, wide, tall, clip, plate, shared, a, b, m };
  };
  const swap = (...swaps) => call("swapAssets", { swaps });
  const shown = (c) => c.layers.map((l) => l.source.name);
  const listed = (ids, id) => call("assetsIn", { comps: ids }).data.assets.find((x) => x.id === id);

  let p = set();
  is("only what is in the chosen comps", call("assetsIn", { comps: [7] }).data.assets.map((x) => x.name), ["art.png", "Shared", "plate.mp4"]);
  is("and which markets show it too", [listed([7, 9], 50).comps, listed([7], 50).markets], [[7, 9], ["DE"]]);
  is("a shared pre-comp is said first", call("swapPlan", { id: 50, comps: [7] }).data.copies.map((c) => [c.name, c.others]), [["Shared", ["Other", "DE_Master_16x9"]]]);
  is("and is not copied when all of it is chosen", call("swapPlan", { id: 50, comps: [7, 9], markets: true }).data.copies, []);

  let done = swap({ id: 50, to: 51, comps: [7] });
  is("swapped in the chosen comp", [done.error, shown(p.a)], [undefined, ["wide.png", "Shared_swap", "plate.mp4"]]);
  is("inside its own copy of what is shared", [shown(p.a.layers[1].source), shown(p.shared)], [["wide.png"], ["art.png"]]);
  is("the original is where it was", [p.art.name, p.art.parentFolder.name, app.project.items.includes(p.art)], ["art.png", "Stock", true]);
  is("other comps and markets untouched", [shown(p.b), shown(p.m)], [["Shared", "art.png"], ["art.png", "Shared", "plate.mp4"]]);
  is("in the space the first one had", p.a.layers[0].box, [100, 175, 400, 50]);
  is("told", [done.data.done[0].layers, done.data.copies.length], [2, 1]);
  is("what it was is known", listed([7], 51).was, ["art.png"]);

  swap({ id: 51, to: 52, comps: [7] });
  is("a second is measured against the design", p.a.layers[0].box, [275, 100, 50, 200]);
  is("with no second copy", p.a.layers[1].source.name, "Shared_swap");
  done = swap({ id: 52, back: true, comps: [7] });
  is("back to the original", [done.data.done[0].to.name, p.a.layers[0].box, shown(p.a.layers[1].source)], ["art.png", [100, 100, 400, 200], ["art.png"]]);
  is("with nothing left to go back from", [listed([7], 50).was, store().placed], [[], {}]);

  /* where it is used, and going back only where it was swapped */
  p = set();
  is("every comp it ends up in, but no market's", call("swapPlan", { id: 50, comps: [] }).data.usedIn.map((c) => c.name), ["Master_16x9", "Other"]);
  p.shared.layers.push(new AVLayer("own", p.wide, { index: 2 }));
  p.a.layers[1].source = p.shared;
  p.a.layers[0].source = p.tall;
  swap({ id: 52, to: 51, comps: [7] });
  is("which comps it was swapped in", listed([7, 9], 51).swapped, [7]);
  done = swap({ id: 51, back: true, comps: [7] });
  is("what is there by design is not copied", [shown(p.a), done.data.copies, done.data.done[0].originals], [["tall.png", "Shared", "plate.mp4"], [], ["tall.png"]]);

  /* a market made after the swap goes back too */
  p = set();
  swap({ id: 50, to: 51, comps: [7] });
  p.m.layers[0] = p.a.layers[0].twin();
  done = swap({ id: 51, back: true, comps: [7] });
  is("a market made since goes back as well", [p.m.layers[0].source.name, done.data.done[0].markets], ["art.png", ["DE"]]);

  /* two at once that cross over */
  p = set();
  p.b.layers[1].source = p.wide;
  swap({ id: 50, to: 51, comps: [7, 9], markets: true }, { id: 51, to: 50, comps: [7, 9] });
  is("two swapped for each other", [p.a.layers[0].source.name, p.b.layers[1].source.name], ["wide.png", "art.png"]);

  /* a copy made after a swap in the same step keeps that swap */
  p = set();
  p.shared.layers.push(new AVLayer("w", p.tall, { index: 2 }));
  swap({ id: 50, to: 51, comps: [7, 9], markets: true }, { id: 52, to: 53, comps: [7] });
  is("a later copy keeps the earlier swap", [shown(p.a.layers[1].source), shown(p.shared)], [["wide.png", "clip.mp4"], ["wide.png", "tall.png"]]);

  /* markets */
  p = set();
  done = swap({ id: 50, to: 51, comps: [7], markets: true });
  is("markets follow when asked", [done.data.done[0].markets, p.m.layers[0].source.name, p.m.layers[0].box], [["DE"], "wide.png", [100, 175, 400, 50]]);
  call("setFile", { market: "DE", variable: "logo", id: 52 });
  is("a market's own file still fits the design", p.m.layers[0].box, [275, 100, 50, 200]);
  is("and is not swapped with the master", [swap({ id: 51, to: 50, comps: [7], markets: true }).ok, p.m.layers[0].source.name], [true, "tall.png"]);
  p = set();
  swap({ id: 50, to: 51, comps: [7], markets: true });
  call("setFile", { market: "DE", variable: "logo", id: 52 });
  call("setFile", { market: "DE", variable: "logo", path: null });
  is("the master's, for a market, is the swapped one", [p.m.layers[0].source.name, p.m.layers[0].box], ["wide.png", [100, 175, 400, 50]]);
  swap({ id: 51, back: true, comps: [7], markets: true });
  is("and both go back", [p.a.layers[0].source.name, p.m.layers[0].source.name, p.m.layers[0].box], ["art.png", "art.png", [100, 100, 400, 200]]);

  /* time, uploads, refusals */
  p = set();
  done = swap({ id: 54, to: 53, comps: [7] });
  is("a clip stays where it was in time", [p.a.layers[2].startTime, p.a.layers[2].inPoint], [2, 3]);
  is("and a short one is said", done.data.done[0].shortBy, 3);
  swap({ id: 50, path: "/f/new.png", comps: [7] });
  is("an upload is a new item beside the original", [p.a.layers[0].source.name, p.a.layers[0].source.parentFolder.name, p.art.file.name], ["art_swap.png", "Stock", "art.png"]);
  const first = p.a.layers[0].source.id;
  swap({ id: first, path: "/f/other.jpg", comps: [7] });
  is("a swap of a swap is named after the original", p.a.layers[0].source.name, "art_swap2.jpg");
  swap({ id: 50, path: "/f/new.png", comps: [9] });
  is("the same file again is the same item", p.b.layers[1].source.id, first);
  swap({ id: 53, path: "/f/new.png", comps: [7] });
  is("but not as the swap of something else", p.a.layers[2].source.name, "clip_swap.png");
  const before = shown(p.a);
  is("one bad swap stops them all", [swap({ id: 53, to: 54, comps: [7] }, { id: 50, path: "/f/gone.png", comps: [7] }).ok, shown(p.a)], [false, before]);
  p = set();
  is("a comp inside itself refuses", swap({ id: 30, to: 7, comps: [7] }).ok, false);
  is("and is not offered", call("projectComps", { instead: 30, comps: [7] }).data.comps.filter((c) => c.blocked).map((c) => c.name), ["Master_16x9"]);
  const fine = real(comp("Fine", 31));
  app.project.items.push(fine);
  is("a pre-comp is swapped the same way", [swap({ id: 30, to: 31, comps: [9] }).ok, shown(p.b)], [true, ["Fine", "art.png"]]);
}

console.log(fails ? `Host: ${fails} failed` : "Host: all assertions passed");
process.exit(fails ? 1 : 0);
