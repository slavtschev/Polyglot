/*
    sample.js  -  what the panel shows when there is no After Effects.

    Only for looking at the design in a browser. The numbers are the ones on
    the design board, so a screenshot from here matches the board.
*/

const Sample = (() => {
  const answers = {
    projectInfo: {
      aeVersion: "26.0 (sample)",
      file: "BlackFriday.aep",
      saved: true,
      items: 27,
      comps: 12,
      folders: 4,
      footage: 11
    },
    organiseChecks: {
      inFolders: { passed: false, loose: 3, items: ["background.png", "scene.mp4", "grain"] },
      clearNames: { passed: false, count: 2, items: ["Comp 1", "Comp 2"] }
    },
    /* ?fonts=none pretends to be After Effects 2023, where app.fonts
       does not exist: no list, and the font has to be named by hand.
       It is the only way to see that path outside an old host. */
    installedFonts: (typeof location !== "undefined" &&
                     /[?&]fonts=none\b/.test(location.search))
      ? {
          available: false,
          byName: true,
          why: "After Effects 23.6x1 cannot list installed fonts from a script. " +
               "That arrived in After Effects 24.0.",
          families: []
        }
      : {
      available: true,
      why: "",
      families: [
        "Neue Haas Grotesk Display", "Noto Sans", "Noto Sans JP", "Noto Serif",
        "PT Sans", "Roboto", "Arial", "Helvetica Neue", "Source Serif 4"
      ].map((family) => ({ family, postScriptName: family.replace(/\s/g, ""), style: "Regular" }))
    },
    fontSettings: {
      defaultFont: "Neue Haas Grotesk Display",
      marketFonts: { BG: "Noto Sans", JP: "Noto Sans JP" },
      markets: ["BG", "DE", "JP", "SE"]
    },
    fontInstalled: { known: true, installed: true, why: "" },

    /* The tree on the design board: Output holds Digital, TVC and Old
       versions; the five Digital comps are the ones selected in the
       Project panel, which is why the footer reads 5 comps selected. */
    projectTree: {
      comps: 10,
      selectedInProject: 5,
      tree: [
        folder(1, "Output", [
          folder(2, "Digital", [
            comp(10, "BlackFriday_16x9", 1920, 1080, true),
            comp(11, "BlackFriday_9x16", 1080, 1920, true),
            comp(12, "BlackFriday_1x1", 1080, 1080, true),
            comp(13, "BlackFriday_4x5", 1080, 1350, true),
            comp(14, "BlackFriday_1.91x1", 1200, 628, true)
          ]),
          folder(3, "TVC", [
            comp(20, "BlackFriday_TVC_30s", 1920, 1080),
            comp(21, "BlackFriday_TVC_15s", 1920, 1080)
          ]),
          folder(4, "Old versions", [
            comp(30, "BlackFriday_v1", 1920, 1080)
          ])
        ]),
        folder(5, "Precomps", [
          comp(40, "bg_loop", 1600, 1600),
          comp(41, "grain", 1600, 1600)
        ])
      ]
    },
    getOutputs: { outputs: [] },

    /* The six on the design board, with the marks Connect would have made. */
    getVariables: {
      types: ["Text", "Footage", "Pre-comp"],
      variables: [
        /* Two in a group and three loose, so the headings and the
           "not in a group" section are both on screen in the preview. */
        { name: "title",      type: "Text",    marks: 5, group: "Headline" },
        { name: "tagline",    type: "Text",    marks: 5, group: "Headline" },
        { name: "cta",        type: "Text",    marks: 4, group: "" },
        { name: "background", type: "Footage", marks: 5, group: "" },
        { name: "scene",      type: "Footage", marks: 0, group: "" },
        { name: "logo",       type: "Footage", marks: 0, group: "" },
        { name: "endcard",    type: "Pre-comp", marks: 5, group: "" }
      ]
    }
  };

  function folder(id, name, children) {
    return { id, name, kind: "folder", children };
  }

  function comp(id, name, width, height, selectedInProject = false) {
    return { id, name, kind: "comp", width, height, duration: 5, selectedInProject, children: [] };
  }

  /* The Connect board: title/tagline/background in all five, cta in four,
     scene and logo in none. */
  const OUTPUTS = ["BlackFriday_16x9", "BlackFriday_9x16", "BlackFriday_1x1",
                   "BlackFriday_4x5", "BlackFriday_1.91x1"];

  function connectedIn(n, variable) {
    return OUTPUTS.map((comp, i) => ({
      comp,
      id: 10 + i,
      connected: i < n,
      layers: i < n ? [{ layer: variable, index: 1, comp, inPrecomp: false, path: "" }] : []
    }));
  }

  answers.connectState = {
    outputs: OUTPUTS.length,
    get variables() {
      /* scene stays at 0 so Connect still shows the hollow square and the
         "not connected" column; logo is connected so its settings, which
         are a third variant of that screen, can be reached in the
         preview. */
      const howMany = { title: 5, tagline: 5, cta: 4, background: 5, scene: 0, logo: 5, endcard: 5 };
      return answers.getVariables.variables.map((v) => {
        const n = howMany[v.name] ?? 0;
        return { name: v.name, type: v.type, group: v.group || "", outputs: connectedIn(n, v.name), connected: n, total: OUTPUTS.length };
      });
    }
  };

  answers.selectedLayer = {
    any: true,
    comp: "BlackFriday_16x9",
    layers: [{ name: "scene.mp4", index: 5, comp: "BlackFriday_16x9", label: 6, isText: false, mark: null }]
  };

  /* Settings, as the D-05 board draws them: title is Text with five
     layers one of which is point text and so cannot scale; background is
     Footage with a focus point of its own on 9x16; logo is on Fit, with
     per-layer positions. */
  const FORMATS = ["16x9", "9x16", "1x1", "4x5", "1.91x1"];

  const SETTINGS = {
    title: {
      type: "Text",
      forAll: { autoScale: true },
      layers: FORMATS.map((f, i) => ({
        ref: `1${i}:1`, output: `BlackFriday_${f}`, format: f,
        layer: "TitleText", path: i === 3 ? "Titles" : "", inPrecomp: i === 3,
        kind: i === 4 ? "point" : "paragraph", exception: null
      }))
    },
    background: {
      type: "Footage",
      forAll: { fit: "Fill", length: "Trim" },
      layers: FORMATS.map((f, i) => ({
        ref: `2${i}:6`, output: `BlackFriday_${f}`, format: f,
        layer: "background.png", path: "", inPrecomp: false, kind: "",
        shows: { path: "/Users/you/BlackFriday/Assets/background.jpg", width: 1920, height: 1080 },
        exception: i === 1 ? { focus: { x: 0.38, y: 0.42 } } : null
      }))
    },
    logo: {
      type: "Footage",
      fitChosen: true,
      forAll: { fit: "Fit", length: "Keep" },
      layers: FORMATS.map((f, i) => ({
        ref: `3${i}:4`, output: `BlackFriday_${f}`, format: f,
        layer: "LogoMark", path: "", inPrecomp: false, kind: "",
        shows: { path: "/Users/you/BlackFriday/Assets/logo.png", width: 1200, height: 600 },
        exception: i === 0 ? { position: "middle left" } : null
      }))
    },
    endcard: {
      type: "Pre-comp",
      forAll: { fit: "Fit" },
      layers: FORMATS.map((f, i) => ({
        ref: `4${i}:2`, output: `BlackFriday_${f}`, format: f,
        layer: "EndCard", path: "", inPrecomp: false, kind: "", exception: null
      }))
    }
  };

  /* rows is the truth here, as the project is in the host: markets,
     chosen, gone and complete are all counted from it. */
  answers.localised = { markets: [], chosen: [], gone: [], outputs: OUTPUTS, rows: [], complete: false };

  function recount() {
    const l = answers.localised;
    for (const r of l.rows) {
      r.present = r.cells.filter(Boolean).length;
      r.of = r.cells.length;
      r.state = r.present === 0 ? "gone" : (r.present === r.of ? "ok" : "partial");
    }
    l.chosen = l.rows.map((r) => r.market);
    l.markets = l.rows.filter((r) => r.present > 0).map((r) => r.market);
    l.gone = l.rows.filter((r) => r.present === 0).map((r) => r.market);
    l.complete = l.rows.length > 0 && l.rows.every((r) => r.present === r.of);
    return l;
  }

  /* Sample only: a project file carrying another project's data, which
     is what the strip above the tabs is for.
       Sample.pretendForeign()  - then Refresh */
  /* the footage a project like this one has, in its own folders */
  const FOOTAGE = [
    { id: 901, name: "bg-loop.mp4", path: "/Users/you/BlackFriday/Footage/bg-loop.mp4", folder: "Footage", width: 1920, height: 1080, still: false, missing: false },
    { id: 902, name: "confetti.mov", path: "/Users/you/BlackFriday/Footage/confetti.mov", folder: "Footage/Overlays", width: 1920, height: 1080, still: false, missing: false },
    { id: 906, name: "sparkle.mov", path: "/Users/you/BlackFriday/Footage/sparkle.mov", folder: "Footage/Overlays", width: 1920, height: 1080, still: false, missing: false },
    { id: 907, name: "street-plate.mp4", path: "/Users/you/BlackFriday/Footage/Plates/street.mp4", folder: "Footage/Plates", width: 1920, height: 1080, still: false, missing: false },
    { id: 903, name: "product-01.jpg", path: "/Users/you/BlackFriday/Stills/product-01.jpg", folder: "Stills", width: 1920, height: 1080, still: false, missing: false },
    { id: 904, name: "product-02.jpg", path: "/Users/you/BlackFriday/Stills/product-02.jpg", folder: "Stills", width: 1920, height: 1080, still: false, missing: false },
    { id: 908, name: "key-art.psd", path: "/Users/you/BlackFriday/key-art.psd", folder: "", width: 1920, height: 1080, still: false, missing: false },
    { id: 905, name: "old-cutdown.mov", path: "/Users/you/Archive/old-cutdown.mov", folder: "Archive", width: 1920, height: 1080, still: false, missing: true }
  ];

  /* comps to swap in; words: something in it is connected */
  const COMPS = [
    { id: 71, name: "EndCard", folder: "Precomps/End cards", width: 1920, height: 1080, seconds: 5, words: true },
    { id: 72, name: "EndCard_promo", folder: "Precomps/End cards", width: 1920, height: 1080, seconds: 5, words: true },
    { id: 73, name: "EndCard_legal", folder: "Precomps/End cards", width: 1920, height: 1080, seconds: 3, words: false },
    { id: 74, name: "Offer_square", folder: "Precomps", width: 1080, height: 1080, seconds: 5, words: false },
    { id: 40, name: "bg_loop", folder: "Precomps", width: 1600, height: 1600, seconds: 5, words: false },
    { id: 10, name: "BlackFriday_16x9", folder: "Output/Digital", width: 1920, height: 1080, seconds: 15, words: true }
  ];

  /* What each output shows: [asset id, what it was swapped from]. */
  const SCREENS = answers.projectTree.tree[0].children.flatMap((f) => f.children);
  const USES = Object.fromEntries(SCREENS.map((c, i) => [c.id, [[901], [902], [40]]
    .concat(i < 5 ? [[71], [908]] : []).concat(i < 2 ? [[907]] : []).concat(i === 0 ? [[903], [905]] : [])]));
  const thing = (id) => FOOTAGE.find((f) => f.id === id) || COMPS.find((c) => c.id === id);

  /* A project nothing was set up in: no variables, no outputs. */
  let bare = false;
  function pretendBare() {
    bare = true;
    answers.getVariables.variables = [];
  }

  function pretendForeign() {
    answers.foreign = {
      variables: 4,
      outputs: 3,
      comps: ["Xmas_16x9", "Xmas_9x16", "Xmas_1x1"],
      markets: ["FI", "NO"]
    };
    return true;
  }

  /* Sample only, and the reason the sample exists: deleting a market's
     comps by hand in After Effects is the state this whole pass is
     about, and there is no After Effects in the browser.
       Sample.pretendDeleted("SE")      - all of SE's comps
       Sample.pretendDeleted("SE", 2)   - two of them */
  function pretendDeleted(market, howMany) {
    const row = answers.localised.rows.find((r) => r.market === market);
    if (!row) return false;
    let left = (howMany === undefined) ? row.cells.length : howMany;
    for (let i = 0; i < row.cells.length && left > 0; i++) {
      if (row.cells[i]) { row.cells[i] = false; left--; }
    }
    recount();
    return true;
  }
  answers.customMarkets = [];
  answers.forgotOutputs = [];
  answers.naming = null;
  answers.content = {};
  answers.accepted = {};
  answers.presets = [
    { name: "Digital", render: "Best Settings", output: "H.264 - Match Render Settings - 15 Mbps" },
    { name: "TVC", render: "Best Settings", output: "ProRes 422 HQ" },
    { name: "Social", render: "Draft Settings", output: "H.264 - Match Render Settings - 15 Mbps" }
  ];
  answers.folderPresets = { Digital: "Digital", TVC: "TVC" };
  answers.compPresets = {};
  answers.saveTo = "";
  answers.matchFolders = true;

  /* the same rule as host/naming.jsx, so the sample names comps the way
     After Effects would */
  function nameFor(base, market, how) {
    let stem = String(base);
    const what = String(how.strip || "");
    if (what && stem.length > what.length &&
        stem.substring(0, what.length).toLowerCase() === what.toLowerCase()) {
      stem = stem.substring(what.length);
    }
    return how.place === "suffix" ? `${stem}_${market}` : `${market}_${stem}`;
  }

  /* What the host works out from the master's layers: whether the
     variable is set to shrink, and whether any of its layers is
     paragraph text and so has a box to shrink into. */
  function fitStateOf(name) {
    const known = SETTINGS[name];
    const layers = known ? known.layers : [];
    let paragraph = layers.filter((l) => l.kind === "paragraph").length;
    const point = layers.filter((l) => l.kind === "point").length;
    /* A variable the fixture has no settings for, but that Connect says
       is on layers, is ordinary paragraph text. Without this the sample
       showed three of its six variables as unconnected. */
    if (!known) {
      const v = answers.getVariables.variables.find((x) => x.name === name);
      paragraph = (v && v.marks) || 0;
    }
    return {
      on: !known || known.forAll.autoScale !== false,
      paragraph, point, can: paragraph > 0
    };
  }

  /* a market's comps beside the master's, as host/localise.jsx */
  function framesOf(row) {
    const size = Object.fromEntries(SCREENS.map((c) => [c.name, c]));
    const at = answers.localised.rows.indexOf(row);
    return OUTPUTS.map((c, i) => ({ comp: nameFor(c, row.market, schemeNow()), id: 5000 + at * 100 + i,
      width: size[c].width, height: size[c].height,
      master: { comp: c, id: 10 + i, width: size[c].width, height: size[c].height } })).filter((f, i) => row.cells[i]);
  }

  function schemeNow() {
    return answers.naming || {
      place: answers.localised.chosen.length ? "suffix" : "prefix",
      strip: ""
    };
  }

  function localiseOne(args) {
    /* as the host does: the first market settles the scheme */
    if (!answers.naming) {
      answers.naming = { place: schemeNow().place, strip: schemeNow().strip, set: true };
    }
    const row = answers.localised.rows.find((r) => r.market === args.market);
    if (row) {
      /* localising again makes only the comps that are missing */
      row.cells = row.cells.map(() => true);
    } else {
      answers.localised.rows.push({ market: args.market, cells: [true, true, true, true, true] });
    }
    recount();
    return { ok: true, data: { market: args.market, comps: OUTPUTS, precomps: ["bg_loop", "grain"], created: 7 } };
  }

  /* Nothing is downloaded outside After Effects either: the sample
     answers with the path the file would have had, so the rest of the
     flow - placing it, the enlargement warning - can be walked
     through. */
  function fetchLink(url, intoFolder) {
    let name = "download.jpg";
    try {
      const last = new URL(url).pathname.split("/").filter(Boolean).pop();
      if (last) name = /\.[A-Za-z0-9]{2,5}$/.test(last) ? last : last + ".jpg";
    } catch (e) {
      return Promise.resolve({ ok: false, error: "That is not a web address." });
    }
    return Promise.resolve({ ok: true, path: `${intoFolder}/${name}` });
  }

  /* There is no file dialog outside After Effects, so the sample makes
     up a plausible path. The hint carries the market and variable, which
     is all a realistic filename needs. */
  function chooseFile({ hint }) {
    const h = hint || {};
    if (h.csv) return { ok: true, path: "/Users/you/Downloads/translations.csv" };
    const market = (h.market || "xx").toLowerCase();
    const ext = h.variable === "logo" ? "png" : (h.variable === "scene" ? "mp4" : "jpg");
    return { ok: true, path: `/Users/you/BlackFriday/Assets/${h.variable || "file"}_${market}.${ext}` };
  }

  /* What a translator might send back: semicolons, a market this project
     does not have, and some of it not done yet. */
  const saved = {};

  function fileBytes(path) {
    const made = saved[path] || ["Variable;Master;SE;DK;FR",
      "title;Black Friday Deals;Black Friday-deals;Black Friday-tilbud;Offres Black Friday",
      "tagline;Up to 50% off. Today only.;Upp till 50 % rabatt. Bara idag.;;Jusqu'à -50 %",
      "cta;Shop now;Handla nu;Køb nu;Acheter", "disclaimer;Terms apply;Villkor gäller;;"].join("\n");
    return new TextEncoder().encode(made);
  }

  function saveText({ name, text }) {
    saved[`/Users/you/BlackFriday/${name}`] = text;
    return { ok: true, path: `/Users/you/BlackFriday/${name}` };
  }

  /* Three versions of the same thing, named the way a person would
     name them, so the pick-list has something to show. */
  function chooseFiles({ hint, one }) {
    const h = hint || {};
    const ext = h.variable === "logo" ? "png" : (h.variable === "scene" ? "mp4" : "jpg");
    return {
      ok: true,
      paths: (one ? ["forest"] : ["forest", "city", "studio"]).map((v) =>
        `/Users/you/BlackFriday/Assets/${h.variable || "file"}-${v}.${ext}`)
    };
  }

  /* the options a file variable can be set to, as the host keeps them */
  const OPTIONS = {};

  function nameFromPath(path) {
    const last = String(path).split("/").pop();
    const dot = last.lastIndexOf(".");
    return dot > 0 ? last.slice(0, dot) : last;
  }

  function remember(variable, path) {
    OPTIONS[variable] = OPTIONS[variable] || [];
    if (!OPTIONS[variable].some((o) => o.path === path)) {
      OPTIONS[variable].push({ name: nameFromPath(path), path });
    }
  }

  function optionsOf(variable) {
    return (OPTIONS[variable] || []).map((o) => ({
      name: o.name,
      path: o.path,
      usedBy: answers.localised.markets.filter((m) =>
        answers.content[m] && answers.content[m][variable] && answers.content[m][variable].file === o.path)
    }));
  }

  /* A stand-in for a picture on disk, always the same for a file and
     different between files, so tiles can be told apart. */
  function picture(path) {
    let n = 0;
    for (const c of String(path)) n = (n * 31 + c.charCodeAt(0)) % 9973;
    const hue = n % 360;
    const x = 20 + (n % 60);
    return "data:image/svg+xml," + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90">` +
      `<rect width="160" height="90" fill="hsl(${hue},28%,38%)"/>` +
      `<circle cx="${x + 40}" cy="30" r="13" fill="hsl(${(hue + 40) % 360},60%,80%)"/>` +
      `<path d="M0 90V62l${x} -22 40 26 30 -14 ${90 - x} 20V90z" fill="hsl(${hue},32%,24%)"/></svg>`);
  }

  /* as host/variables.jsx: a copy of "title 2" is "title 3" */
  function nextName(list, from) {
    const stem = from.replace(/ \d+$/, "");
    let n = 2;
    while (list.some((v) => v.name === `${stem} ${n}`)) n++;
    return `${stem} ${n}`;
  }

  /* as host/organise.jsx lists them, for the kinds the sample has */
  function storedItems() {
    const out = [];
    const add = (kind, key, label, detail) => out.push({ kind, key, label, detail: detail || "" });
    const many = (n, what) => `${n} ${what}${n === 1 ? "" : "s"}`;
    for (const v of answers.getVariables.variables) add("variable", v.name, v.name, v.type + (v.marks ? `, on ${many(v.marks, "layer")}` : ""));
    for (const o of OUTPUTS) if (!answers.forgotOutputs.includes(o)) add("output", o, o);
    for (const m of Object.keys(answers.content)) {
      const n = Object.keys(answers.content[m]).length;
      const readers = Object.keys(answers.content).filter((x) => x !== m && Object.values(answers.content[x]).some((c) => c.from === m));
      if (n) add("content", m, m, many(n, "field") + (readers.length ? `, read by ${readers.join(", ")}` : ""));
    }
    if (answers.fontSettings.defaultFont) add("font", "", "Default font", answers.fontSettings.defaultFont);
    for (const m of Object.keys(answers.fontSettings.marketFonts)) add("font", m, m, answers.fontSettings.marketFonts[m]);
    for (const k of Object.keys(OPTIONS)) if (OPTIONS[k].length) add("files", k, k, many(OPTIONS[k].length, "file"));
    for (const p of answers.presets) add("preset", p.name, p.name);
    for (const m of answers.customMarkets) if (!answers.localised.markets.includes(m.code)) add("market", m.code, m.code, m.name);
    const n = Object.keys(answers.accepted).length;
    if (n) add("accepted", "", "Items accepted in Check", String(n));
    return out;
  }

  function forgetOne({ kind, key }) {
    if (kind === "variable") {
      answers.getVariables.variables = answers.getVariables.variables.filter((v) => v.name !== key);
      for (const m of Object.keys(answers.content)) delete answers.content[m][key];
      delete OPTIONS[key];
    }
    if (kind === "output") answers.forgotOutputs.push(key);
    if (kind === "content") delete answers.content[key];
    if (kind === "font") { if (key) delete answers.fontSettings.marketFonts[key]; else answers.fontSettings.defaultFont = null; }
    if (kind === "files") delete OPTIONS[key];
    if (kind === "preset") answers.presets = answers.presets.filter((p) => p.name !== key);
    if (kind === "market") answers.customMarkets = answers.customMarkets.filter((m) => m.code !== key);
    if (kind === "accepted") answers.accepted = {};
  }

  function answer(name, args) {
    /* The same rules the host applies, so the sample cannot be laxer
       than After Effects: with no font list the PostScript name is
       required, and After Effects refuses anything with a space in it. */
    const chooseFont = (a) => {
      if (answers.installedFonts.available) {
        return a.family
          ? { label: a.family }
          : { error: "Polyglot was not told which font to use." };
      }
      const typed = (a.postScriptName || "").trim();
      if (!typed) {
        return { error: "This version of After Effects cannot list fonts, so Polyglot needs the font's PostScript name." };
      }
      if (/\s/.test(typed)) {
        return {
          error: "After Effects will not take '" + typed + "' as a font name. " +
                 "It wants the PostScript name, which has no spaces in it - Arial's is ArialMT."
        };
      }
      return { label: typed };
    };

    /* Footage takes a file. The sample cannot measure anything,
       so the scale is a stand-in: 100% normally, and a basename starting
       "small" stands for a file smaller than the layer, which is the
       state Check cares about. The rules around it are the host's. */
    if (name === "projectComps") {
      return { ok: true, data: { comps: COMPS.map((c) => ({ ...c, blocked: c.name.startsWith("BlackFriday") })) } };
    }
    if (name === "assetsIn") {
      const live = answers.localised.markets;
      const comps = args.comps.map((id) => SCREENS.find((c) => c.id === id)).filter(Boolean);
      const all = new Map();
      for (const c of comps) for (const [id, from] of USES[c.id] || []) {
        const x = thing(id);
        if (!all.has(id)) all.set(id, { id, name: x.name, whole: !x.path, path: x.path || null, folder: x.folder, width: x.width, height: x.height,
          missing: !!x.missing, comps: [], markets: x.words ? [] : live.slice(0, 2), was: [], swapped: [] });
        all.get(id).comps.push(c.id);
        if (from) all.get(id).swapped.push(c.id);
        if (from && !all.get(id).was.includes(thing(from).name)) all.get(id).was.push(thing(from).name);
      }
      return { ok: true, data: { project: "/BlackFriday.aep", localised: live, assets: [...all.values()],
        comps: comps.map((c) => ({ id: c.id, name: c.name, width: c.width, height: c.height })) } };
    }
    if (name === "swapPlan") {
      /* confetti sits in a pre-comp every output uses */
      const rest = SCREENS.filter((c) => (USES[c.id] || []).some((u) => u[0] === 902) && !args.comps.includes(c.id));
      return { ok: true, data: { copies: args.id === 902 && args.comps.length && rest.length ? [{ id: 40, name: "bg_loop", others: rest.map((c) => c.name) }] : [],
        usedIn: SCREENS.filter((c) => (USES[c.id] || []).some((u) => u[0] === args.id)).map((c) => ({ id: c.id, name: c.name })) } };
    }
    if (name === "swapAssets") {
      const done = args.swaps.map((s) => {
        let to = s.to ? thing(s.to) : null;
        const old = thing(s.id);
        if (s.path) {
          to = FOOTAGE.find((f) => f.path === s.path);
          if (!to) {
            to = { ...old, id: 2000 + FOOTAGE.length, path: s.path, name: old.name.replace(/(_swap\d*)?(\.\w+)?$/, `_swap${s.path.match(/\.\w+$/) || ""}`), missing: false };
            FOOTAGE.push(to);
          }
        }
        let layers = 0;
        for (const c of s.comps) for (const u of USES[c] || []) {
          if (u[0] !== s.id || (s.back && !u[1])) continue;
          layers++;
          if (s.back) { to = thing(u[1]); u[0] = u[1]; u.length = 1; } else { u[1] = u[1] || u[0]; u[0] = to.id; if (u[0] === u[1]) u.length = 1; }
        }
        return { id: s.id, name: old.name, back: !!s.back, to: to && { id: to.id, name: to.name }, layers, comps: s.comps.map((c) => SCREENS.find((x) => x.id === c).name), markets: [],
          originals: s.back && to ? [to.name] : [],
          resized: null, shortBy: to && to.seconds < 5 ? 5 - to.seconds : 0, enlarged: [], animated: [], fitted: 0,
          lost: old.words && to && !to.words ? ["title"] : [] };
      });
      const copies = args.swaps.flatMap((s) => answer("swapPlan", s).data.copies.map((c) => ({ name: c.name, copy: `${c.name}_swap` })));
      return { ok: true, data: { done, copies } };
    }
    if (name === "setPrecomp") {
      const c = COMPS.find((x) => x.id === args.id);
      if (args.id && !c) return { ok: false, error: "That comp is not in this project any more." };
      for (const m of args.markets) {
        answers.content[m] = answers.content[m] || {};
        if (c) answers.content[m][args.variable] = { comp: c.id, name: c.name };
        else delete answers.content[m][args.variable];
      }
      return { ok: true, data: { markets: args.markets, variable: args.variable, name: c ? c.name : null, cleared: !c,
        layers: OUTPUTS.length * args.markets.length, enlarged: [], animated: [], scaled: [],
        resized: c && c.width !== 1920 ? { from: { w: 1920, h: 1080 }, to: { w: c.width, h: c.height } } : null,
        shortBy: c && c.seconds < 5 ? 5 - c.seconds : 0,
        copied: c && c.words ? args.markets.map((m) => nameFor(c.name, m, schemeNow())) : [] } };
    }
    if (name === "setFile") {
      const v = answers.getVariables.variables.find((x) => x.name === args.variable);
      if (!v) return { ok: false, error: `There is no variable called '${args.variable}'.` };
      if (args.id) {
        /* as the host: an item already in the project is used where it
           stands, and the store keeps the path it points at */
        const inProject = answer("projectFootage", {}).data.footage.find((f) => f.id === args.id);
        if (!inProject) return { ok: false, error: "That footage is not in this project any more." };
        args = { ...args, path: inProject.path };
      }
      if (v.type !== "Footage") return { ok: false, error: `'${args.variable}' takes ${v.type === "Text" ? "words" : "a pre-comp"}, not a file.` };
      const markets = args.markets || [args.market];
      const not = markets.find((m) => !answers.localised.markets.includes(m));
      if (not) return { ok: false, error: `'${not}' has not been localised yet.` };
      for (const m of markets) answers.content[m] = answers.content[m] || {};
      if (!args.path) {
        for (const m of markets) delete answers.content[m][args.variable];
        return { ok: true, data: { markets, variable: args.variable, file: null, cleared: true, layers: 0, enlarged: [], animated: [] } };
      }
      const base = String(args.path).split("/").pop();
      const big = /^small/i.test(base);
      const enlarged = [];
      for (const m of markets) {
        const scale = {};
        OUTPUTS.forEach((c) => {
          const comp = nameFor(c, m, schemeNow());
          scale[comp] = big ? 134 : 100;
          if (big) enlarged.push({ comp, layer: args.variable, percent: 134 });
        });
        answers.content[m][args.variable] = { file: args.path, scale };
      }
      remember(args.variable, args.path);
      return { ok: true, data: { markets, variable: args.variable, file: args.path, cleared: false, layers: OUTPUTS.length * markets.length, enlarged, animated: [] } };
    }

    if (name === "setDefaultFont") {
      /* no font at all means forget the one that is set, the same as
         for a market */
      if (!args.family && !args.postScriptName) {
        answers.fontSettings.defaultFont = null;
        return { ok: true, data: { defaultFont: null } };
      }
      const choice = chooseFont(args);
      if (choice.error) { return { ok: false, error: choice.error }; }
      answers.fontSettings.defaultFont = choice.label;
      return { ok: true, data: { defaultFont: choice.label } };
    }
    if (name === "setMarketFont") {
      if (!args.family && !args.postScriptName) {
        delete answers.fontSettings.marketFonts[args.market];
        return { ok: true, data: { marketFonts: answers.fontSettings.marketFonts } };
      }
      const choice = chooseFont(args);
      if (choice.error) { return { ok: false, error: choice.error }; }
      answers.fontSettings.marketFonts[args.market] = choice.label;
      return { ok: true, data: { marketFonts: answers.fontSettings.marketFonts } };
    }
    const vars = () => answers.getVariables.variables;

    /* The same rules host/variables.jsx applies. A sample that accepts
       what the host refuses is worse than no sample: the panel looks like
       it works, then fails in After Effects. Verified against the host. */
    function checkName(raw, allowSame) {
      const n = String(raw ?? "").trim();
      if (!n.length) return { ok: false, error: "A variable needs a name." };
      if (n.includes("\u25c6")) {
        return { ok: false, error: "A variable name cannot contain \u25c6, because that is how a mark starts." };
      }
      if (n.length > 64) return { ok: false, error: "That name is too long. Keep it under 64 characters." };
      if (vars().some((v) => v.name === n && n !== allowSame)) {
        return { ok: false, error: `There is already a variable called '${n}'.` };
      }
      return { ok: true, name: n };
    }

    if (name === "addVariable") {
      if (!["Text", "Footage", "Pre-comp"].includes(args.type)) {
        return { ok: false, error: `'${args.type}' is not a variable type. Use Text, Footage or Pre-comp.` };
      }
      const checked = checkName(args.name, null);
      if (!checked.ok) return { ok: false, error: checked.error };
      vars().push({ name: checked.name, type: args.type, marks: 0, group: (args.group || "").trim() });
      return { ok: true, data: { variables: vars() } };
    }
    if (name === "renameVariable") {
      const v = vars().find((x) => x.name === args.from);
      if (!v) return { ok: false, error: `There is no variable called '${args.from}'.` };
      const checked = checkName(args.to, args.from);
      if (!checked.ok) return { ok: false, error: checked.error };
      const marksChanged = checked.name === args.from ? 0 : v.marks;
      v.name = checked.name;
      if (checked.name !== args.from) {
        for (const m of [OPTIONS, ...Object.values(answers.content)]) {
          if (m[args.from]) { m[checked.name] = m[args.from]; delete m[args.from]; }
        }
      }
      return { ok: true, data: { variables: vars(), marksChanged } };
    }
    if (name === "deleteVariable") {
      const names = args.names || [args.name];
      const not = names.find((n) => !vars().some((v) => v.name === n));
      if (not !== undefined) return { ok: false, error: `There is no variable called '${not}'.` };
      const cleared = vars().filter((v) => names.includes(v.name)).reduce((n, v) => n + v.marks, 0);
      answers.getVariables.variables = vars().filter((v) => !names.includes(v.name));
      return { ok: true, data: { variables: vars(), marksCleared: cleared } };
    }
    if (name === "reorderVariables") {
      const next = args.order.map((n) => vars().find((v) => v.name === n));
      if (next.some((v) => !v) || next.length !== vars().length) {
        return { ok: false, error: "Polyglot could not reorder the variables: the list it was given does not match the project." };
      }
      answers.getVariables.variables = next;
      return { ok: true, data: { variables: next } };
    }
    if (name === "storedData") {
      const markets = Object.keys(answers.content || {});
      let entries = 0, files = 0;
      for (const m of markets) {
        for (const k of Object.keys(answers.content[m])) {
          entries++;
          if (answers.content[m][k].file) files++;
        }
      }
      return { ok: true, data: {
        project: "BlackFriday.aep",
        foreign: answers.foreign || null,
        variables: answers.getVariables.variables.length,
        outputs: OUTPUTS.length,
        markets: markets.sort(),
        entries, files,
        options: Object.keys(OPTIONS).reduce((n, k) => n + OPTIONS[k].length, 0),
        live: [...answers.localised.markets],
        items: storedItems()
      } };
    }
    if (name === "claimStoredData") {
      answers.foreign = null;
      return { ok: true, data: { claimed: true } };
    }
    if (name === "forgetForeign") {
      answers.foreign = null;
      return { ok: true, data: { forgotten: true } };
    }
    if (name === "forgetStored") {
      if (!args.items.length) return { ok: false, error: "Nothing is chosen to forget." };
      args.items.forEach(forgetOne);
      return { ok: true, data: { forgotten: args.items.length } };
    }
    if (name === "forgetEverything") {
      answers.getVariables.variables = [];
      answers.presets = [];
      answers.forgotOutputs = OUTPUTS.slice();
      answers.fontSettings.defaultFont = null;
      answers.fontSettings.marketFonts = {};
      answers.content = {};
      answers.accepted = {};
      for (const k of Object.keys(OPTIONS)) delete OPTIONS[k];
      return { ok: true, data: { forgotten: true } };
    }
    if (name === "projectFootage") {
      /* the kind of thing a real project has: the master's own footage,
         in the folders somebody made for it */
      return { ok: true, data: { footage: FOOTAGE.map((f) => ({ ...f })) } };
    }
    if (name === "replaceFootage") {
      const f = FOOTAGE.find((x) => x.id === args.id);
      if (!f.missing) return { ok: false, error: `'${f.name}' is not missing. Swap it instead, and the original is kept.` };
      const was = f.name;
      const shape = { width: f.width, height: f.height, seconds: 12 };
      Object.assign(f, { path: args.path, name: args.path.split("/").pop(), missing: false });
      return { ok: true, data: { id: f.id, was, path: args.path, comps: [], markets: [], before: shape, after: shape } };
    }
    if (name === "addOptions") {
      const v = answers.getVariables.variables.find((x) => x.name === args.variable);
      if (!v) return { ok: false, error: `There is no variable called '${args.variable}'.` };
      if (v.type === "Text") return { ok: false, error: `'${args.variable}' takes words, not files.` };
      const was = (OPTIONS[args.variable] || []).length;
      for (const p of args.paths) remember(args.variable, p);
      const now = optionsOf(args.variable);
      return { ok: true, data: { variable: args.variable, options: now, added: now.length - was } };
    }
    if (name === "renameOption") {
      const list = OPTIONS[args.variable] || [];
      const o = list.find((x) => x.path === args.path);
      if (!o) return { ok: false, error: `'${args.variable}' has no option for that file.` };
      const to = String(args.name || "").trim();
      if (!to) return { ok: false, error: "An option needs a name." };
      if (list.some((x) => x !== o && x.name === to)) {
        return { ok: false, error: `'${args.variable}' already has an option called '${to}'.` };
      }
      o.name = to;
      return { ok: true, data: { variable: args.variable, options: optionsOf(args.variable) } };
    }
    if (name === "forgetOption") {
      const list = OPTIONS[args.variable] || [];
      const at = list.findIndex((x) => x.path === args.path);
      if (at === -1) return { ok: false, error: `'${args.variable}' has no option for that file.` };
      const stillUsedBy = optionsOf(args.variable)[at].usedBy;
      list.splice(at, 1);
      return { ok: true, data: { variable: args.variable, options: optionsOf(args.variable), stillUsedBy } };
    }
    if (name === "setVariableGroup") {
      const names = args.names || [args.name];
      const found = names.map((n) => vars().find((x) => x.name === n));
      const missing = names[found.findIndex((x) => !x)];
      if (missing !== undefined) return { ok: false, error: `There is no variable called '${missing}'.` };
      for (const v of found) v.group = (args.group || "").trim();
      if (args.order) {
        const next = args.order.map((n) => vars().find((x) => x.name === n));
        if (next.some((x) => !x) || next.length !== vars().length) {
          return { ok: false, error: "Polyglot could not reorder the variables: the list it was given does not match the project." };
        }
        answers.getVariables.variables = next;
      }
      return { ok: true, data: { variables: vars(), moved: names.length } };
    }
    if (name === "duplicateVariable") {
      const names = args.names || [args.name];
      const not = names.find((n) => !vars().some((v) => v.name === n));
      if (not !== undefined) return { ok: false, error: `There is no variable called '${not}'.` };
      const made = names.map((n) => {
        const at = vars().findIndex((x) => x.name === n);
        const to = nextName(vars(), n);
        vars().splice(at + 1, 0, { name: to, type: vars()[at].type, group: vars()[at].group || "", marks: 0 });
        if (SETTINGS[n]) SETTINGS[to] = JSON.parse(JSON.stringify(SETTINGS[n]));
        return to;
      });
      return { ok: true, data: { variables: vars(), names: made } };
    }
    if (name === "renameGroup") {
      let moved = 0;
      for (const v of vars()) {
        if ((v.group || "") === args.from) { v.group = (args.to || "").trim(); moved++; }
      }
      return { ok: true, data: { variables: vars(), moved } };
    }
    if (name === "setOutputs") {
      answers.getOutputs.outputs = args.outputs;
      return { ok: true, data: { outputs: args.outputs, dropped: 0 } };
    }
    if (name === "variableSettings") {
      const v = answers.getVariables.variables.find((x) => x.name === args.variable);
      if (!v) return { ok: false, error: `There is no variable called '${args.variable}'.` };
      const known = SETTINGS[args.variable];
      const type = v.type;
      const layers = known ? known.layers : [];
      const defaults = { Text: { autoScale: true }, Footage: { fit: "Fill", length: "Trim" }, "Pre-comp": { fit: "Fit" } };
      return { ok: true, data: {
        variable: args.variable,
        type,
        connected: layers.length ? FORMATS.length : 0,
        total: FORMATS.length,
        layerCount: layers.length,
        forAll: (known && known.forAll) || defaults[type] || {},
        fitChosen: !!(known && known.fitChosen),
        layers,
        choices: {
          fit: ["Fill", "Fit", "Width", "Height", "None"],
          length: ["Keep", "Trim", "Loop"],
          positions: ["top left", "top centre", "top right", "middle left", "middle centre",
                      "middle right", "bottom left", "bottom centre", "bottom right"]
        }
      } };
    }
    if (name === "setTextFit") {
      const v = answers.getVariables.variables.find((x) => x.name === args.variable);
      if (!v) return { ok: false, error: `There is no variable called '${args.variable}'.` };
      if (v.type !== "Text") return { ok: false, error: "Only text is scaled to fit." };

      const known = SETTINGS[args.variable];
      if (known) known.forAll.autoScale = args.on;

      /* as the host does: every market that has text for it is written
         again, because the fit is worked out as the text is written */
      const markets = [];
      const scaled = [];
      for (const m of answers.localised.markets) {
        const cell = answers.content[m] && answers.content[m][args.variable];
        const text = cell && (cell.text || cell.from);
        if (!text) continue;
        markets.push(m);
        if (args.on) {
          cell.fit = {};
          OUTPUTS.forEach((c, i) => {
            const percent = Math.max(62, 100 - String(cell.text || "").length * 2 - i * 5);
            const comp = nameFor(c, m, schemeNow());
            cell.fit[comp] = percent;
            if (percent < 100) scaled.push({ comp, percent });
          });
        } else {
          cell.fit = {};
        }
      }
      return { ok: true, data: { variable: args.variable, on: args.on, markets, scaled } };
    }
    if (name === "setVariableSettings") {
      const known = SETTINGS[args.variable];
      if (known) Object.assign(known.forAll, args.forAll);
      if (known && args.forAll.fit) known.fitChosen = true;
      return { ok: true, data: { forAll: known ? known.forAll : args.forAll } };
    }
    if (name === "setLayerException") {
      const known = SETTINGS[args.variable];
      const l = known && known.layers.find((x) => x.ref === args.ref);
      if (l) l.exception = args.exception;
      return { ok: true, data: { perLayer: {} } };
    }
    if (name === "contentTable") {
      const vars = answers.getVariables.variables;
      const content = answers.content;
      const master = { market: null, label: "Master", cells: vars.map((v) => ({
        variable: v.name, type: v.type, group: v.group || "", from: null, set: true,
        comp: v.type === "Pre-comp" ? { id: 71, name: "EndCard", shows: 71 } : null,
        file: v.type !== "Footage" ? null : `/Users/you/BlackFriday/Assets/${v.name}.${v.name === "logo" ? "png" : "jpg"}`,
        text: v.type === "Text" ? ({ title: "Black Friday Deals", tagline: "Up to 50% off. Today only.", cta: "Shop now" }[v.name] || "") : ""
      })) };
      const resolve = (market, name2, depth = 0) => {
        const cell = content[market] && content[market][name2];
        if (!cell || depth > 8) return { text: "", from: null };
        if (cell.from) { const n = resolve(cell.from, name2, depth + 1); return { text: n.text, from: cell.from }; }
        return { text: cell.text || "", from: null };
      };
      const items = answer("checkItems", {}).data.items;
      const rows = answers.localised.markets.map((m) => {
        const cells = vars.map((v) => {
          const r = resolve(m, v.name);
          /* the host carries the worst fit per cell; the sample has to
             as well, or the panel cannot be seen in the state the
             design board draws */
          const cellNow = (content[m] && content[m][v.name]) || null;
          const fit = (cellNow && cellNow.fit) || null;
          const worst = fit ? Math.min(...Object.values(fit)) : null;
          const scale = (cellNow && cellNow.scale) || null;
          const most = scale ? Math.max(...Object.values(scale)) : null;
          const file = (cellNow && cellNow.file) || null;
          return {
            variable: v.name, type: v.type, group: v.group || "", text: r.text, from: r.from,
            set: v.type === "Text" ? !!r.text : (v.type === "Pre-comp" || !!file),
            comp: v.type !== "Pre-comp" ? null
              : { id: (cellNow && cellNow.comp) || null, name: (cellNow && cellNow.name) || null, shows: (cellNow && cellNow.comp) || 71, gone: false },
            file,
            flag: (items.find((i) => i.key === `${m}/${v.name}` && !i.accepted) || {}).issue || null,
            scaledTo: worst !== null && worst < 100 ? worst : null,
            enlargedTo: most !== null && most > 100 ? most : null,
            fit: v.type === "Text" ? fitStateOf(v.name) : null,
            options: v.type === "Footage" ? optionsOf(v.name) : null
          };
        });
        return { market: m, cells, flagged: cells.filter((c) => c.flag).length, comps: 5 };
      });
      return { ok: true, data: { variables: vars, master, rows, flagged: items.filter((i) => !i.accepted).length } };
    }
    if (name === "setContent") {
      const v = answers.getVariables.variables.find((x) => x.name === args.variable);
      if (!v) return { ok: false, error: `There is no variable called '${args.variable}'.` };
      if (v.type !== "Text") {
        return { ok: false, error: `Only text is typed here. ${v.type} takes a file, which is not built yet.` };
      }
      if (!answers.localised.markets.includes(args.market)) {
        return { ok: false, error: `'${args.market}' has not been localised yet.` };
      }
      if (args.from === args.market) return { ok: false, error: "A market cannot take its text from itself." };
      answers.content[args.market] = answers.content[args.market] || {};
      if (args.from) answers.content[args.market][args.variable] = { from: args.from };
      else if (!args.text) delete answers.content[args.market][args.variable];
      else answers.content[args.market][args.variable] = { text: args.text };
      const text = args.from ? "" : (args.text || "");
      /* long text gets scaled, as the host would report */
      const scaled = text.length > 40
        ? [{ comp: "BlackFriday_16x9_" + args.market, layer: args.variable, percent: 64 }]
        : [];
      /* the host records what the fit came out at, per comp */
      if (!args.from && text) {
        const base = text.length > 40 ? 64 : 100;
        const cell = answers.content[args.market][args.variable];
        cell.fit = {};
        OUTPUTS.forEach((c, i) => { cell.fit[nameFor(c, args.market, schemeNow())] = Math.min(100, base + i * 7); });
      }
      return { ok: true, data: { market: args.market, variable: args.variable, text, from: args.from || null, layers: 5, scaled } };
    }
    if (name === "exportTree") {
      const outs = bare ? [] : OUTPUTS.map((c, i) => ({ comp: c, id: 10 + i, folder: i < 3 ? "Digital" : "TVC", market: null }));
      const loc = [];
      /* the comps that exist, as the host does it: a market missing two
         of its five offers three, not five */
      for (const row of answers.localised.rows) {
        OUTPUTS.forEach((c, i) => {
          if (!row.cells[i]) return;
          loc.push({ comp: nameFor(c, row.market, schemeNow()), id: 1000 + loc.length, folder: i < 3 ? "Digital" : "TVC", market: row.market });
        });
      }
      const open = (answers.checkCache || []).length;
      return { ok: true, data: {
        master: outs, localised: loc, markets: answers.localised.markets,
        folders: ["Digital", "TVC"],
        presets: answers.presets, folderPresets: answers.folderPresets, compPresets: answers.compPresets,
        saveTo: answers.saveTo, matchFolders: answers.matchFolders,
        flagged: answer("flagged", {}).data.flagged
      } };
    }
    if (name === "renderTemplates") {
      return { ok: true, data: {
        render: ["Best Settings", "Current Settings", "Draft Settings", "DV Settings"],
        output: ["H.264 - Match Render Settings - 15 Mbps", "Lossless", "ProRes 422 HQ", "High Quality", "Photoshop"]
      } };
    }
    if (name === "savePreset") {
      const n = String(args.name || "").trim();
      if (!n) return { ok: false, error: "A preset needs a name." };
      if (!args.render || !args.output) {
        return { ok: false, error: "A preset needs a render settings template and an output module template." };
      }
      if (answers.presets.some((p) => p.name === n && n !== args.was)) {
        return { ok: false, error: `There is already a preset called '${n}'.` };
      }
      const at = answers.presets.findIndex((p) => p.name === args.was);
      const entry = { name: n, render: args.render, output: args.output };
      if (at === -1) answers.presets.push(entry); else answers.presets[at] = entry;
      return { ok: true, data: { presets: answers.presets } };
    }
    if (name === "deletePreset") {
      answers.presets = answers.presets.filter((p) => p.name !== args.name);
      for (const k of Object.keys(answers.folderPresets)) if (answers.folderPresets[k] === args.name) delete answers.folderPresets[k];
      for (const k of Object.keys(answers.compPresets)) if (answers.compPresets[k] === args.name) delete answers.compPresets[k];
      return { ok: true, data: { presets: answers.presets } };
    }
    if (name === "setExportChoice") {
      const { what, key, value } = args;
      if (what === "folder") { if (value) answers.folderPresets[key] = value; else delete answers.folderPresets[key]; }
      if (what === "comp") { if (value) answers.compPresets[key] = value; else delete answers.compPresets[key]; }
      if (what === "saveTo") answers.saveTo = value || "";
      if (what === "matchFolders") answers.matchFolders = value === "true";
      return { ok: true, data: { folderPresets: answers.folderPresets, compPresets: answers.compPresets,
        saveTo: answers.saveTo, matchFolders: answers.matchFolders } };
    }
    if (name === "chooseSaveFolder") {
      answers.saveTo = "~/BlackFriday/Exports";
      return { ok: true, data: { saveTo: answers.saveTo } };
    }
    if (name === "sendToMediaEncoder" || name === "addToRenderQueue") {
      if (!args.comps.length) return { ok: false, error: "Nothing is ticked to export." };
      if (!answers.saveTo) return { ok: false, error: "Choose a folder to save the exports into first." };
      if (!answers.presets.length) return { ok: false, error: "No preset is set for it" };
      const used = [...new Set(args.comps.map((c) =>
        answers.compPresets[c.comp] || answers.folderPresets[c.folder] || answers.folderPresets["*"] || answers.presets[0].name))];
      return { ok: true, data: { queued: args.comps.length, ready: args.comps.length, comps: args.comps,
        presets: used, saveTo: answers.saveTo, matchFolders: answers.matchFolders,
        problems: [], existingLeftAlone: 2 } };
    }
    if (name === "openMediaEncoder") return { ok: true, data: { opened: true } };
    if (name === "showRenderQueue") return { ok: true, data: { opened: true } };
    if (name === "downloadFolder") {
      return { ok: true, data: { path: "/Users/you/BlackFriday/Polyglot downloads" } };
    }
    if (name === "marketFrames") {
      const row = answers.localised.rows.find((r) => r.market === args.market);
      return { ok: true, data: { frames: row ? framesOf(row) : [] } };
    }
    if (name === "flagged") {
      return { ok: true, data: { flagged: answer("checkItems", {}).data.items.filter((i) => !i.accepted).length } };
    }
    if (name === "checkItems") {
      const vars = answers.getVariables.variables;
      const content = answers.content;
      const accepted = answers.accepted;
      const items = [];
      const resolve = (m, n, d = 0) => {
        const cell = content[m] && content[m][n];
        if (!cell || d > 8) return { text: "", from: null };
        if (cell.from) { const x = resolve(cell.from, n, d + 1); return { text: x.text, from: cell.from }; }
        return { text: cell.text || "", from: null };
      };
      for (const market of answers.localised.markets) {
        /* the comps the market has, so Open comp has one even where
           nothing was scaled - as the host now gives */
        /* the comps a variable is actually in, as the host works out
           from the marks: cta is missing from one format */
        const compsFor = (v) => OUTPUTS
          .filter((c) => !(v === "cta" && /1x1$/.test(c)))
          .map((c) => nameFor(c, market, schemeNow()));
        for (const v of vars) {
          const key = `${market}/${v.name}`;
          const cell = (content[market] && content[market][v.name]) || null;
          if (v.type !== "Text" && cell && cell.file) {
            const worst = Object.entries(cell.scale || {}).sort((a, b) => b[1] - a[1])[0];
            if (worst && worst[1] > 120) {
              items.push({ key, market, variable: v.name, type: v.type, issue: "enlarged",
                says: `Enlarged to ${worst[1]}%.`, percent: worst[1], worstComp: worst[0], fit: cell.scale,
                file: cell.file, against: cell.file, comps: compsFor(v.name), accepted: accepted[key] === cell.file });
            }
            continue;
          }
          if (v.type === "Pre-comp") continue;
          if (v.type !== "Text") {
            items.push({ key, market, variable: v.name, type: v.type, issue: "missing-file",
              says: "File is missing. The master's is used.", against: "", comps: compsFor(v.name),
              accepted: accepted[key] === "" });
            continue;
          }
          const r = resolve(market, v.name);
          if (!r.text) {
            items.push({ key, market, variable: v.name, type: v.type, issue: "missing",
              says: "Text is missing. The master's is used.", against: "", comps: compsFor(v.name),
              accepted: accepted[key] === "" });
            continue;
          }
          const fit = (cell && cell.fit) || null;
          if (fit) {
            const worst = Object.entries(fit).sort((a, b) => a[1] - b[1])[0];
            if (worst && worst[1] < 70) {
              items.push({ key, market, variable: v.name, type: v.type, issue: "scaled",
                says: `Scaled to ${Math.round(worst[1])}%.`, percent: worst[1],
                worstComp: worst[0], fit, text: r.text, from: r.from, comps: compsFor(v.name),
                against: r.text, accepted: accepted[key] === r.text });
            }
          }
        }
      }
      const order = { missing: 0, "missing-file": 1, scaled: 2, enlarged: 3 };
      items.sort((a, b) => order[a.issue] - order[b.issue]);
      return { ok: true, data: {
        items,
        markets: answers.localised.markets.length,
        masterText: { title: "Black Friday Deals", tagline: "Up to 50% off. Today only.", cta: "Shop now" },
        frames: Object.fromEntries(answers.localised.rows.map((row) => [row.market, framesOf(row)])),
        passed: [
          { name: "Fonts", passed: true, says: "All installed" },
          { name: "Comp names", passed: true, says: "No duplicates" },
          { name: "Files", passed: true, says: "All found" }
        ],
        thresholds: { text: 70, footage: 120 }
      } };
    }
    if (name === "acceptCheckItem") {
      if (args.undo) delete answers.accepted[args.key];
      else answers.accepted[args.key] = args.against || "";
      return { ok: true, data: { accepted: answers.accepted } };
    }
    if (name === "openComp") {
      /* as the host: a variable that lives in a precomp opens the
         precomp, with the output comp behind it */
      const deep = args.variable === "logo";
      return { ok: true, data: {
        comp: deep ? "Logo_lockup" : args.comp,
        inside: deep ? args.comp : null,
        selected: 1
      } };
    }
    if (name === "localisedState") {
      return { ok: true, data: recount() };
    }
    if (name === "forgetMarkets") {
      const wanted = args.markets || [];
      const held = answers.localised.rows.filter((r) => wanted.includes(r.market) && r.present > 0);
      if (held.length) {
        return { ok: false, error: `${held.map((r) => r.market).join(", ")} still ${held.length === 1 ? "has comps" : "have comps"} in the project. Use Remove to delete them.` };
      }
      answers.localised.rows = answers.localised.rows.filter((r) => !wanted.includes(r.market));
      for (const code of wanted) delete answers.content[code];
      recount();
      return { ok: true, data: { markets: wanted } };
    }
    if (name === "forgetMissingOutputs") {
      return { ok: true, data: { dropped: [] } };
    }
    if (name === "namingSettings") {
      const names = OUTPUTS.slice(0, 3);
      const how = answers.naming || { place: answers.localised.chosen.length ? "suffix" : "prefix", strip: "", set: false };
      const market = answers.localised.chosen[0] || "SE";
      const made = answers.localised.rows.reduce((n, r) => n + r.cells.filter(Boolean).length, 0);
      return { ok: true, data: {
        place: how.place, strip: how.strip, chosen: !!how.set,
        preview: names.map((f) => ({ from: f, to: nameFor(f, market, how) })),
        market, outputs: OUTPUTS.length,
        localised: made
      } };
    }
    if (name === "setNaming") {
      const was = answers.naming || { place: answers.localised.chosen.length ? "suffix" : "prefix", strip: "" };
      answers.naming = { place: args.place, strip: args.strip || "", set: true };
      const renamed = (was.place === args.place && was.strip === (args.strip || ""))
        ? 0
        : answers.localised.rows.reduce((n, r) => n + r.cells.filter(Boolean).length, 0);
      return { ok: true, data: { renamed, place: args.place, strip: args.strip || "" } };
    }
    if (name === "getCustomMarkets") {
      return { ok: true, data: { markets: answers.customMarkets } };
    }
    if (name === "addCustomMarket") {
      const code = String(args.code || "").trim();
      const taken = answers.customMarkets.some((m) => m.code.toLowerCase() === code.toLowerCase());
      if (taken) return { ok: false, error: `${code} is already a market in this project.` };
      if (!/^[A-Za-z0-9_-]{1,12}$/.test(code)) {
        return { ok: false, error: `'${code}' is not a market code Polyglot can use in a comp name.` };
      }
      answers.customMarkets.push({ code, name: String(args.name || "").trim() });
      return { ok: true, data: { markets: answers.customMarkets } };
    }
    if (name === "forgetCustomMarket") {
      if (answers.localised.chosen.includes(args.code)) {
        return { ok: false, error: `${args.code} has been localised. Remove its comps first.` };
      }
      answers.customMarkets = answers.customMarkets.filter((m) => m.code !== args.code);
      delete answers.fontSettings.marketFonts[args.code];
      return { ok: true, data: { markets: answers.customMarkets } };
    }
    if (name === "localisePlan") {
      const outputs = 5;
      /* as the host does: only the comps that are not there yet */
      let already = 0;
      let fresh = 0;
      for (const market of args.markets) {
        const row = answers.localised.rows.find((r) => r.market === market);
        const have = row ? row.cells.filter(Boolean).length : 0;
        already += have;
        if (!have) fresh++;
      }
      const comps = args.markets.length * outputs - already;
      return { ok: true, data: {
        markets: args.markets.length, outputs, comps, already,
        precompsPerMarket: 2,
        precomps: fresh * 2,
        totalItems: comps + fresh * 2,
        outputNames: OUTPUTS
      } };
    }
    if (name === "localiseMarket") {
      /* Real markets take a second or so each. Answering instantly would
         make the progress state unreviewable in the browser. */
      return new Promise((resolve) => setTimeout(() => resolve(localiseOne(args)), 350));
    }
    if (name === "rebuildMarket") {
      return new Promise((resolve) => setTimeout(() => {
        const row = answers.localised.rows.find((r) => r.market === args.market);
        if (!row) return resolve({ ok: false, error: `'${args.market}' has not been localised yet.` });
        localiseOne(args);
        resolve({ ok: true, data: { market: args.market, comps: 5, precomps: 2, words: 2, files: 1, missing: [], left: [] } });
      }, 350));
    }
    if (name === "removeLocalised") {
      /* the host takes a list and leaves the markets it was not given,
         so the sample does the same */
      const asked = (args && args.markets && args.markets.length)
        ? args.markets
        : answers.localised.chosen.slice();
      const going = answers.localised.rows.filter((r) => asked.includes(r.market));
      const removed = going.reduce((t, r) => t + r.present, 0);

      answers.localised.rows = answers.localised.rows.filter((r) => !asked.includes(r.market));
      recount();

      /* The host keeps the text: the comps can be made again, and
         somebody was paid to write it. The sample used to delete it,
         which made the panel look right for the wrong reason. */
      return { ok: true, data: { removed, markets: asked } };
    }
    if (name === "connectSelected") {
      return { ok: true, data: { connected: [{ layer: "scene.mp4", comp: "BlackFriday_16x9" }], replaced: [] } };
    }
    if (name === "connectByName") {
      const found = args.layerName === "scene.mp4" ? OUTPUTS.length : 0;
      return { ok: true, data: {
        connected: found,
        outputs: OUTPUTS.map((c) => ({ comp: c, found: found ? 1 : 0 })),
        missedIn: found ? [] : OUTPUTS,
        replaced: []
      } };
    }
    if (name === "revealLayer") {
      return { ok: true, data: { comp: args.comp, layer: "sample" } };
    }
    if (name === "disconnect") {
      return { ok: true, data: { cleared: 1 } };
    }
    if (!(name in answers)) {
      return { ok: false, error: `No sample for "${name}".` };
    }
    return { ok: true, data: answers[name] };
  }

  return { picture, chooseFile, chooseFiles, fileBytes, saveText, fetchLink, answer, pretendDeleted, pretendForeign, pretendBare };
})();
