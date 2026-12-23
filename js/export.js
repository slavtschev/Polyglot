/*
    export.js  -  the Export tab.

    Four screens, as boards D-12 and D-13 draw them, all at 460px:
    choose what to export, the presets, a new preset, and what was sent.

    The tree shows Master beside Localised and carries each row's preset
    on the right. A preset marked Changed is a choice made for that one
    comp rather than inherited from its folder.

    Two lists of what can go. Outputs is what Setup made: the chosen
    comps and their markets. Any comp is every comp in the project, for
    rendering something without setting anything up; ticking there is
    for this export only and changes no output.

    "N flagged in Check" is a warning and never a block: the brief is
    explicit, so Send stays enabled and the warning links to Check.
*/

const Export = (() => {

  const { el, label, button, note, heading, hr, gap, problem, clear, svg, append } = UI;

  let state = {
    data: null,
    error: null,
    screen: "choose",      /* choose | presets | preset | sent */
    editing: null,         /* the preset being written */
    templates: null,
    ticked: new Set(),
    from: null,            /* outputs | any; null until the first look */
    tree: null,            /* every comp in the project, for "any" */
    any: new Set(),        /* the comp ids ticked there */
    selected: new Set(),   /* what was selected in After Effects last time */
    find: "",
    open: new Set(["Master", "Localised"]),
    menuFor: null,
    sent: null,
    busy: false
  };

  async function load() {
    const [answer, project] = await Promise.all([Bridge.call("exportTree"), Bridge.call("projectTree")]);
    readTree(project);
    state.error = answer.ok ? null : answer.error;
    state.data = answer.ok ? answer.data : null;
    if (!state.data) return;
    Check.counted(state.data.flagged);

    /* Everything is ticked to begin with, the master included. */
    if (!state.ticked.size) {
      for (const row of allComps()) state.ticked.add(row.comp);
    }
    if (!allComps().length) state.from = "any";
    else if (!state.from) state.from = "outputs";
  }

  /* Comps selected in After Effects arrive ticked. Only what is newly
     selected: coming back to the panel must not undo what was ticked
     in it, nor tick again what was taken off. */
  function readTree(project) {
    if (!project.ok) { state.tree = null; return; }
    const first = !state.tree;
    state.tree = project.data.tree;
    const all = compsUnder(state.tree, "");
    const here = new Set(all.map((r) => r.id));
    for (const id of [...state.any]) if (!here.has(id)) state.any.delete(id);
    const selected = new Set(all.filter((r) => r.selected).map((r) => r.id));
    for (const id of selected) if (!state.selected.has(id)) state.any.add(id);
    state.selected = selected;
    if (first) {
      for (const node of state.tree) if (node.kind === "folder" && all.length <= 40) openAll(node, "");
    }
  }

  function openAll(node, at) {
    const path = at ? `${at}/${node.name}` : node.name;
    state.open.add(`any/${path}`);
    for (const c of node.children) if (c.kind === "folder") openAll(c, path);
  }

  /* The comps in a branch of the project, as rows like the outputs'. The
     folder is told the way the host tells it, without Output in front,
     so a folder's preset holds for either list. */
  function compsUnder(nodes, at) {
    const out = [];
    for (const n of nodes) {
      if (n.kind === "folder") out.push(...compsUnder(n.children, at ? `${at}/${n.name}` : n.name));
      else {
        out.push({ comp: n.name, id: n.id, folder: at.replace(/^Output(\/|$)/, ""), market: null, any: true,
                   size: `${n.width} × ${n.height}`, selected: !!n.selectedInProject });
      }
    }
    return out;
  }

  function anyMode() {
    return state.from === "any";
  }

  function chosen() {
    return anyMode()
      ? compsUnder(state.tree || [], "").filter((r) => state.any.has(r.id))
      : allComps().filter((r) => state.ticked.has(r.comp));
  }

  async function reload() {
    await load();
    App.repaint();
  }

  function onEnter() {
    if (state.screen !== "sent") state.screen = "choose";
  }

  function allComps() {
    if (!state.data) return [];
    return state.data.master.concat(state.data.localised);
  }

  function render(body) {
    clear(body);
    if (!state.data) {
      append(body, heading("Export", ""), gap(2),
        state.error ? problem(state.error) : note("Reading the project…"));
      return;
    }
    if (state.screen === "sent") { body.appendChild(sent()); return; }
    if (state.screen === "presets") { body.appendChild(presets()); return; }
    if (state.screen === "preset") { body.appendChild(presetForm()); return; }
    body.appendChild(choose());
  }

  /* ---------- choose what to export ---------- */

  function choose() {
    const d = state.data;
    const total = state.tree ? compsUnder(state.tree, "").length : 0;
    if (!allComps().length && !total) {
      return el("div", {}, [
        heading("Choose what to export", "Nothing to export yet."),
        gap(2),
        note("There are no comps in this project yet.")
      ]);
    }
    const from = (id, text) => el("button", { class: state.from === id ? "on" : "", type: "button", text,
      "aria-pressed": state.from === id ? "true" : "false",
      onclick: () => { state.from = id; App.repaint(); } });

    return el("div", {}, [
      heading("Choose what to export", anyMode()
        ? "Any comp in the project. Comps selected in After Effects arrive ticked."
        : "Each folder uses its own preset. A single comp can use another."),
      gap(2),
      state.error ? problem(state.error) : null,
      state.error ? gap(2) : null,
      ...blockers(),
      allComps().length
        ? el("div", { class: "bar" }, [el("div", { class: "sg" }, [from("outputs", "Outputs"), from("any", "Any comp")])])
        : null,
      anyMode() && total > 12
        ? el("div", { class: "bar" }, [el("input", {
            class: "in v", type: "search", placeholder: "Find a comp or a folder", value: state.find,
            "aria-label": "Find a comp", "data-keep-focus": "export:find",
            oninput: (e) => { state.find = e.target.value; App.repaint(); }
          })])
        : null,
      el("div", { style: "display:flex;justify-content:space-between;gap:12px" }, [
        el("div", { style: "display:flex;gap:8px" }, [
          button("All", { small: true, onclick: () => tickAll(true) }),
          button("None", { small: true, onclick: () => tickAll(false) })
        ]),
        button("Presets", { small: true, onclick: () => { state.screen = "presets"; App.repaint(); } })
      ]),
      gap(),
      el("div", { class: "bx", style: "padding:10px 14px" }, anyMode() ? anyRows() : treeRows()),
      gap(3),
      label("Save to"),
      gap(),
      el("div", { style: "display:flex;gap:8px" }, [
        el("div", { class: `in mn${d.saveTo ? " v" : ""}`, style: "flex:1;font-size:12px" }, [
          el("span", { class: "val", text: d.saveTo || "No folder chosen" })
        ]),
        button("Choose", { onclick: chooseFolder })
      ]),
      el("div", { class: "r", style: "margin-top:14px" }, [
        el("button", {
          class: `sw${d.matchFolders ? " on" : ""}`, type: "button", role: "switch",
          "aria-checked": d.matchFolders ? "true" : "false",
          "aria-label": "Match the project's folders",
          onclick: () => setChoice("matchFolders", "", d.matchFolders ? "false" : "true")
        }),
        el("span", { class: "label", text: "Match the project's folders" })
      ]),
      d.flagged && !anyMode()
        ? el("div", { class: "r last" }, [
            el("span", { class: "sq warn" }),
            el("span", { class: "label", text: `${d.flagged} flagged in Check` }),
            el("button", {
              class: "ask",
              type: "button", text: "Review",
              onclick: () => App.goToTab("check")
            })
          ])
        : null
    ]);
  }

  /* What stands between here and a render, said where it can be
     fixed. The two buttons at the bottom used to be off with no
     reason given, which reads as a broken panel rather than as a
     step not done. */
  function blockers() {
    const d = state.data;
    const out = [];

    if (!d.presets.length) {
      out.push(el("div", { class: "msg bad" }, [
        el("b", { text: "No preset yet. " }),
        "A preset is the Render Queue settings a comp is added with — render settings and an output module. Nothing can be queued without one."
      ]));
      out.push(gap());
      out.push(el("div", { class: "chips" }, [
        button(state.busy === "standard" ? "Making…" : "Use a standard preset", {
          small: true, kind: "pri", disabled: !!state.busy, onclick: standardPreset
        }),
        button("Make one", { small: true,
          onclick: () => { state.screen = "presets"; App.repaint(); } })
      ]));
      out.push(gap(2));
    }
    if (!d.saveTo) {
      out.push(el("div", { class: "msg bad" }, [
        el("b", { text: "No folder chosen. " }),
        "The renders need somewhere to go."
      ]));
      out.push(gap());
      out.push(el("div", { class: "chips" }, [button("Choose a folder", { small: true, onclick: chooseFolder })]));
      out.push(gap(2));
    }
    return out;
  }

  /* The preset most people would have made: After Effects' own Best
     Settings, and H.264 where this installation has it. Offered so
     that a first export is not a detour through a settings screen. */
  async function standardPreset() {
    state.busy = "standard";
    App.repaint();

    const templates = await Bridge.call("renderTemplates");
    if (!templates.ok) { state.busy = false; state.error = templates.error; App.repaint(); return; }

    const t = templates.data;
    const render = pick(t.render, ["Best Settings", "Current Settings"]);
    const output = pick(t.output, [
      "H.264 - Match Render Settings - 15 Mbps", "H.264", "Lossless"
    ]);
    if (!render || !output) {
      state.busy = false;
      state.error = "After Effects offered no render templates to make a preset from.";
      App.repaint();
      return;
    }

    const answer = await Bridge.call("savePreset", { name: "Standard", render, output });
    state.busy = false;
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    state.error = null;
    await reload();
  }

  /* The first of `wanted` this installation has, else the first it has
     at all: template names differ between versions and languages. */
  function pick(have, wanted) {
    for (const name of wanted) {
      if (have.includes(name)) return name;
    }
    return have.length ? have[0] : null;
  }

  /* Master and Localised, with each row's preset on the right. */
  function treeRows() {
    const d = state.data;
    const rows = [];

    rows.push(groupRow("Master", d.master));
    if (state.open.has("Master")) {
      for (const folder of foldersOf(d.master)) {
        rows.push(folderRow(folder, d.master.filter((r) => r.folder === folder), 1));
        if (state.open.has("Master/" + folder)) {
          for (const row of d.master.filter((r) => r.folder === folder)) rows.push(compRow(row, 2));
        }
      }
    }

    if (d.localised.length) {
      rows.push(groupRow("Localised", d.localised));
      if (state.open.has("Localised")) {
        for (const market of d.markets) {
          const mine = d.localised.filter((r) => r.market === market);
          if (!mine.length) continue;
          rows.push(marketRow(market, mine));
          if (state.open.has("Localised/" + market)) {
            for (const folder of foldersOf(mine)) {
              rows.push(folderRow(folder, mine.filter((r) => r.folder === folder), 2, "Localised/" + market + "/"));
              if (state.open.has("Localised/" + market + "/" + folder)) {
                for (const row of mine.filter((r) => r.folder === folder)) rows.push(compRow(row, 3));
              }
            }
          }
        }
      }
    }
    return rows;
  }

  /* The project's own folders and every comp in them. */
  function anyRows() {
    const q = state.find.trim().toLowerCase();
    if (q) {
      const hits = compsUnder(state.tree || [], "").filter((r) => `${r.comp} ${r.folder}`.toLowerCase().includes(q));
      return hits.length ? hits.map((r) => anyRow(r, 0)) : [note(`Nothing matches “${state.find.trim()}”.`)];
    }
    const walk = (nodes, at, depth) => nodes.flatMap((n) => {
      if (n.kind !== "folder") return [anyRow(compsUnder([n], at)[0], depth)];
      const path = at ? `${at}/${n.name}` : n.name;
      const inside = compsUnder(n.children, path);
      const on = inside.filter((r) => state.any.has(r.id)).length;
      return [
        row(depth, caretFor(`any/${path}`), on === 0 ? "" : (on === inside.length ? "on" : "part"), n.name + " /",
          el("span", { class: "m", text: on ? `${on} of ${inside.length}` : String(inside.length) }),
          () => {
            for (const r of inside) { if (on === inside.length) state.any.delete(r.id); else state.any.add(r.id); }
            App.repaint();
          }),
        ...(state.open.has(`any/${path}`) ? walk(n.children, path, depth + 1) : [])
      ];
    });
    return walk(state.tree || [], "", 0);
  }

  function anyRow(r, depth) {
    return row(depth, el("span", { class: "cv" }), state.any.has(r.id) ? "on" : "", r.comp, presetButton(r), (e) => {
      if (e && e.shiftKey && anchor) {
        const order = [...document.querySelectorAll("#body [data-comp]")].map((n) => Number(n.dataset.comp));
        for (const id of UI.between(order, anchor, r.id)) state.any.add(id);
      } else if (state.any.has(r.id)) state.any.delete(r.id);
      else state.any.add(r.id);
      anchor = r.id;
      App.repaint();
    }, r.id);
  }

  function foldersOf(list) {
    const seen = [];
    for (const r of list) if (!seen.includes(r.folder)) seen.push(r.folder);
    return seen;
  }

  function row(depth, caret, mark, name, right, onTick, id) {
    const guides = [];
    for (let i = 0; i < depth; i++) guides.push(el("span", { class: "g", style: `left:${6 + i * 18}px` }));
    /* The whole line works: a comp is ticked, a folder opens. */
    return el("div", { class: "tr go", "data-comp": id || null, style: `padding-left:${depth * 18}px;height:30px`,
      onclick: (e) => { if (caret.tagName === "BUTTON") caret.click(); else onTick(e); } }, [
      ...guides,
      caret,
      el("button", { class: `ck ${mark}`.trim(), type: "button", role: "checkbox",
        "aria-checked": mark === "on" ? "true" : (mark === "part" ? "mixed" : "false"),
        "aria-label": name, onclick: (e) => { e.stopPropagation(); onTick(e); } }),
      el("span", { class: "nm comp", style: "color:var(--ink)", text: name }),
      right
    ]);
  }

  function caretFor(key) {
    const open = state.open.has(key);
    return el("button", { class: "cv", type: "button", "aria-label": open ? "Collapse" : "Expand",
      onclick: (e) => { e.stopPropagation(); if (open) state.open.delete(key); else state.open.add(key); App.repaint(); } },
      [svg(9, 9, open ? '<path d="M1 2.5h7L4.5 7z" fill="currentColor"/>' : '<path d="M2.5 1v7L7 4.5z" fill="currentColor"/>')]);
  }

  function markFor(list) {
    const on = list.filter((r) => state.ticked.has(r.comp)).length;
    return on === 0 ? "" : (on === list.length ? "on" : "part");
  }

  function groupRow(name, list) {
    return row(0, caretFor(name), markFor(list), name + " /", null, () => toggleMany(list));
  }

  function marketRow(market, list) {
    return row(1, caretFor("Localised/" + market), markFor(list), market + " /", null, () => toggleMany(list));
  }

  function folderRow(folder, list, depth, prefix = "Master/") {
    const name = folder || "Output";
    const preset = state.data.folderPresets[folder] || defaultPreset();
    return row(depth, caretFor(prefix + folder), markFor(list), name + " /",
      preset ? el("span", { class: "m", text: preset }) : null,
      () => toggleMany(list));
  }

  function presetButton(r) {
    const own = state.data.compPresets[r.comp];
    const preset = own || state.data.folderPresets[r.folder] || defaultPreset();
    return el("button", {
        class: `m preset${own ? " own" : ""}`, type: "button",
        title: own ? `${own}, changed for this comp` : (preset || null),
        onclick: (e) => { e.stopPropagation(); openPresetMenu(r, e.currentTarget); }
      }, [own ? el("em", { text: "Changed" }) : null, el("span", { class: "nm", text: preset || "No preset" }), svg(10, 10, '<path d="M2 3.5l3 3 3-3"/>', { stroke: true })]);
  }

  function compRow(r, depth) {
    return row(depth, el("span", { class: "cv" }), state.ticked.has(r.comp) ? "on" : "", r.comp,
      presetButton(r), (e) => toggleOne(r, e));
  }

  function defaultPreset() {
    const d = state.data;
    return d.folderPresets["*"] || (d.presets.length ? d.presets[0].name : null);
  }

  let anchor = null;

  function toggleOne(r, e) {
    if (e && e.shiftKey && anchor) {
      for (const c of UI.between(allComps().map((x) => x.comp), anchor, r.comp)) state.ticked.add(c);
    } else if (state.ticked.has(r.comp)) state.ticked.delete(r.comp);
    else state.ticked.add(r.comp);
    anchor = r.comp;
    App.repaint();
  }

  function toggleMany(list) {
    const allOn = list.every((r) => state.ticked.has(r.comp));
    for (const r of list) {
      if (allOn) state.ticked.delete(r.comp);
      else state.ticked.add(r.comp);
    }
    App.repaint();
  }

  function tickAll(on) {
    if (anyMode()) {
      state.any = on ? new Set(compsUnder(state.tree || [], "").map((r) => r.id)) : new Set();
      App.repaint();
      return;
    }
    state.ticked = on ? new Set(allComps().map((r) => r.comp)) : new Set();
    App.repaint();
  }

  /* The per-comp override, as a menu of the presets plus the folder's. */
  function openPresetMenu(r, anchor) {
    closeMenu();
    const box = anchor.getBoundingClientRect();
    const own = state.data.compPresets[r.comp];
    const inherited = state.data.folderPresets[r.folder] || defaultPreset();

    const choice = (text, on, value) => el("button", { class: `it${on ? " on" : ""}`, type: "button",
      onclick: () => { closeMenu(); setChoice("comp", r.comp, value); } }, [
      el("span", { class: `rd${on ? " on" : ""}` }), text
    ]);

    const menu = el("div", { class: "mnu", style: `top:${box.bottom + 6}px; right:${window.innerWidth - box.right}px` }, [
      el("div", { class: "l", style: "padding:6px 12px 10px", text: "Preset for this comp" }),
      choice(`Same as the folder · ${inherited || "none"}`, !own, null),
      ...state.data.presets.map((p) => choice(p.name, own === p.name, p.name))
    ]);
    const scrim = el("button", { class: "mnu-scrim", type: "button", "aria-label": "Close menu", onclick: closeMenu });
    document.body.append(scrim, menu);
    state.menuFor = { menu, scrim };
  }

  function closeMenu() {
    if (!state.menuFor) return;
    state.menuFor.menu.remove();
    state.menuFor.scrim.remove();
    state.menuFor = null;
  }

  async function setChoice(what, key, value) {
    const answer = await Bridge.call("setExportChoice", { what, key, value });
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    await reload();
  }

  async function chooseFolder() {
    const answer = await Bridge.call("chooseSaveFolder");
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    if (answer.data.cancelled) return;
    await reload();
  }

  /* ---------- presets ---------- */

  function presets() {
    const d = state.data;
    const folders = d.folders.slice();

    return el("div", {}, [
      el("button", { class: "back", type: "button",
        onclick: () => { state.screen = "choose"; App.repaint(); } }, ["‹ Export"]),
      heading("Presets", "Each one is a name and its Render Queue settings."),
      gap(2),
      label("Presets"),
      gap(),
      d.presets.length
        ? el("div", {}, d.presets.map((p) =>
            el("button", { class: "r named", type: "button", title: `${p.name}: ${p.render} · ${p.output}`, onclick: () => editPreset(p) }, [
              el("span", { class: "label", text: p.name, style: "font-weight:600" }),
              el("span", { class: "m", text: `${p.render} · ${p.output}` })
            ])))
        : note("No presets yet. One is needed before anything can be exported."),
      gap(2),
      button("+ New preset", { small: true, onclick: () => editPreset(null) }),
      gap(3),
      label("Used for each folder"),
      gap(),
      ...folders.map((folder) => presetPicker(folder || "Output", folder)),
      presetPicker("Other folders", "*"),
      hr(),
      note("The folder names come from your Output folder. They apply in every market.")
    ]);
  }

  function presetPicker(labelText, key) {
    const current = state.data.folderPresets[key] || "";
    const select = el("select", { class: "in v", style: "height:32px;width:100%",
      onchange: (e) => setChoice("folder", key, e.target.value || null) }, [
      el("option", { value: "", text: key === "*" ? "First preset" : "Same as other folders" }),
      ...state.data.presets.map((p) => el("option", { value: p.name, text: p.name, selected: p.name === current || undefined }))
    ]);
    select.value = current;
    return el("div", { class: "r" }, [
      el("span", { class: "mn", style: "font-size:12.5px", text: labelText + (key === "*" ? "" : " /") }),
      el("span", { style: "margin-left:auto;width:190px" }, [select])
    ]);
  }

  function editPreset(p) {
    state.editing = p
      ? { was: p.name, name: p.name, render: p.render, output: p.output, error: null }
      : { was: null, name: "", render: "", output: "", error: null };
    state.screen = "preset";
    App.repaint();
    loadTemplates();
  }

  async function loadTemplates() {
    if (state.templates) return;
    const answer = await Bridge.call("renderTemplates");
    state.templates = answer.ok ? answer.data : { render: [], output: [] };
    if (!answer.ok && state.editing) state.editing.error = answer.error;
    App.repaint();
  }

  function presetForm() {
    const e = state.editing;
    const t = state.templates;

    const pick = (labelText, key, options) => el("div", {}, [
      label(labelText), gap(),
      options && options.length
        ? (() => {
            const sel = el("select", { class: "in v", onchange: (ev) => { e[key] = ev.target.value; } },
              [el("option", { value: "", text: "Choose" }),
               ...options.map((o) => el("option", { value: o, text: o }))]);
            sel.value = e[key] || "";
            return sel;
          })()
        : note("Reading the templates from After Effects…"),
      gap(2)
    ]);

    const name = el("input", { class: "in v f", type: "text", value: e.name, placeholder: "Name",
      "aria-label": "Preset name", oninput: (ev) => { e.name = ev.target.value; } });

    return el("div", {}, [
      el("button", { class: "back", type: "button",
        onclick: () => { state.screen = "presets"; App.repaint(); } }, ["‹ Presets"]),
      heading(e.was ? "Edit preset" : "New preset", "The settings used when exporting."),
      gap(2),
      e.error ? problem(e.error) : null,
      e.error ? gap(2) : null,
      label("Name"), gap(), name, gap(2),
      pick("Render settings", "render", t && t.render),
      pick("Output module", "output", t && t.output),
      note("Export adds each comp to the Render Queue with these settings, then sends the queue to Media Encoder."),
      e.was ? gap(3) : null,
      e.was ? button("Delete this preset", { small: true, kind: "gh", onclick: () => removePreset(e.was) }) : null
    ]);
  }

  async function savePreset() {
    const e = state.editing;
    const answer = await Bridge.call("savePreset", { name: e.name, render: e.render, output: e.output, was: e.was });
    if (!answer.ok) { e.error = answer.error; App.repaint(); return; }
    state.screen = "presets";
    await reload();
  }

  async function removePreset(name) {
    const answer = await Bridge.call("deletePreset", { name });
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    state.screen = "presets";
    await reload();
  }

  /* ---------- sending ----------

     Two ways out, and the Render Queue is the one that holds still:
     the items land in After Effects' own queue with the templates and
     the output files Polyglot set, and the person presses Render.
     Media Encoder renders in the background instead, through Dynamic
     Link, which is the part that goes wrong quietly. */

  async function send(where) {
    const comps = chosen();
    state.busy = where;
    App.repaint();
    const answer = await Bridge.call(
      where === "ame" ? "sendToMediaEncoder" : "addToRenderQueue", { comps });
    state.busy = false;

    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    state.error = null;
    state.sent = answer.data;
    state.sent.where = where;
    state.screen = "sent";
    App.repaint();
  }

  function sent() {
    const s = state.sent;
    const ame = s.where === "ame";
    return el("div", {}, [
      el("div", { class: "big" }, [String(s.queued), el("span", { text: `comp${s.queued === 1 ? "" : "s"} ${ame ? "sent to Media Encoder" : "in the Render Queue"}` })]),
      gap(3),
      el("div", { class: "r" }, [
        el("span", { class: "sq ok" }),
        el("span", { class: "label", text: "Presets" }),
        el("span", { class: "m", text: s.presets.join(", ") || "—" })
      ]),
      el("div", { class: "r" }, [
        el("span", { class: "sq ok" }),
        el("span", { class: "label", text: "Folder structure" }),
        el("span", { class: "m", text: s.matchFolders ? "Same as project" : "All in one folder" })
      ]),
      el("div", { class: "r last" }, [
        el("span", { class: "sq ok" }),
        el("span", { class: "label", text: "Save to" }),
        el("span", { class: "m", text: s.saveTo })
      ]),
      s.problems && s.problems.length ? gap(2) : null,
      s.problems && s.problems.length
        ? el("div", { class: "msg bad" }, [
            el("b", { text: `${s.problems.length} did not go. ` }), s.problems.slice(0, 3).join("; ")
          ])
        : null,
      gap(2),
      note(ame
        ? "Media Encoder renders in the background. After Effects is free to use."
        : "Press Render in the Render Queue when you are ready. After Effects is busy while it renders."),
      s.existingLeftAlone
        ? note(`${s.existingLeftAlone} item${s.existingLeftAlone === 1 ? "" : "s"} already in the Render Queue ${ame ? "were left as they were" : "are still there, untouched"}.`)
        : null
    ]);
  }

  /* ---------- footer ---------- */

  function footer() {
    if (!state.data) return { status: null, actions: [] };

    if (state.screen === "sent") {
      const ame = state.sent.where === "ame";
      return {
        status: { state: "ok", text: `${state.sent.queued} queued` },
        actions: [
          ame
            ? button("Media Encoder", { kind: "twin", title: "Open Media Encoder", onclick: () => Bridge.call("openMediaEncoder") })
            : button("Render Queue", { kind: "twin", title: "Show the Render Queue", onclick: () => Bridge.call("showRenderQueue") }),
          button("Export again", { kind: "pri twin", onclick: () => { state.screen = "choose"; App.repaint(); } })
        ]
      };
    }
    if (state.screen === "presets") {
      return { status: null, actions: [button("Done", { onclick: () => { state.screen = "choose"; App.repaint(); } })] };
    }
    if (state.screen === "preset") {
      return {
        status: null,
        actions: [
          button("Cancel", { onclick: () => { state.screen = "presets"; App.repaint(); } }),
          button("Save preset", { kind: "pri", onclick: savePreset })
        ]
      };
    }

    const n = chosen().length;
    const ready = n > 0 && state.data.presets.length > 0 && state.data.saveTo;
    /* The reason the buttons are off, where the buttons are. */
    const why = !n
      ? "Nothing ticked"
      : (!state.data.presets.length
          ? "No preset yet"
          : (!state.data.saveTo ? "No folder chosen" : null));
    return {
      status: { state: ready ? "ink" : "todo", text: why || `${n} comp${n === 1 ? "" : "s"}` },
      actions: [
        /* two places the same comps can go: one size, one line, and
           lime on the one that holds still */
        button(state.busy === "ame" ? "Sending…" : "Media Encoder", {
          kind: "twin", title: "Send to the Media Encoder queue",
          disabled: !ready || !!state.busy, onclick: () => send("ame")
        }),
        button(state.busy === "rq" ? "Adding…" : "Render Queue", {
          kind: "pri twin", title: "Add to After Effects' Render Queue",
          disabled: !ready || !!state.busy, onclick: () => send("rq")
        })
      ]
    };
  }

  return { load, render, footer, onEnter, title: "Export" };
})();
