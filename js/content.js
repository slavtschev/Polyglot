/*
    content.js  -  the Content tab.

    One table, read two ways, because there are two jobs:

      Assets       what the comps somebody chose use, swapped in those
                   comps. It needs no variable and no market, so it is
                   the whole tab until there are some. See assets.js.
      By market    one market as a form - what a translator's delivery
                   for Denmark fills in, top to bottom.
      Grid         every market down the side and every variable across,
                   like a sheet: words are typed in the cell, files are
                   pictures in it. The names, the headings and the master
                   stay put while the rest scrolls.

    A file is changed in two clicks from either: the picture, then the
    file it should be. Everything it could be is on one screen - what
    this variable has used before, everything in the project, a file from
    disk, a link - and the markets it goes to are ticked on the same
    screen. Letting go of a file from the Finder on a picture is one
    step.

    Words are different: nothing typed is written into the comps until
    Apply, or Enter in the field.
*/

const Content = (() => {

  const { el, label, button, note, heading, gap, problem, clear, svg, append, tool } = UI;

  let state = {
    table: null,
    error: null,
    view: "grid",      /* grid | market | project */
    market: null,      /* the market being edited, or null for the list */
    filter: "all",     /* all | flagged */
    find: "",          /* the search over the grid */
    flaggedOnly: false,
    show: "all",       /* all | words | files, over the same */
    busy: null,
    placing: null,     /* {variable, markets} while a file goes in */
    fresh: null,       /* the same, just after: lit up once */
    message: null,
    good: false,
    /* What has been typed and not yet written into the comps, keyed by
       market and variable. Typing used to go into After Effects the
       moment a field lost focus, which meant every half-written line
       was an edit to the project and an undo step of its own. */
    drafts: {},
    fitting: null,     /* the variable whose fit switch is working */
    collapsed: {},     /* groups and variables folded away */
    picked: { variable: null, markets: new Set(), anchor: null },
    library: null,     /* the file picker: see openLibrary */
    renameOption: null,/* {path, to} while one is being renamed */
    highlight: null,   /* the variable another tab sent us to */
    focusOn: null,     /* the same, until its field has the cursor */
    sharing: null,     /* the market whose word-sharing list is open */
    preview: true,     /* whether a market's comps are shown over its form */
    frames: null,      /* {market, list}: those comps, beside the master's */
    format: null       /* the one shown large, kept from market to market */
  };

  function keyOf(market, variable) {
    return `${market}\u0000${variable}`;
  }

  function draftOf(market, cell) {
    const key = keyOf(market, cell.variable);
    return Object.prototype.hasOwnProperty.call(state.drafts, key) ? state.drafts[key] : null;
  }

  /* What has been typed in one market, or in all of them, that differs
     from what is stored. Typing a word and putting it back is not a
     change. */
  function draftsFor(market) {
    return Object.keys(state.drafts)
      .map((key) => ({ key, market: key.split("\u0000")[0], variable: key.split("\u0000")[1], text: state.drafts[key] }))
      .filter((d) => !market || d.market === market)
      .filter((d) => {
        const cell = cellOf(d.market, d.variable);
        return cell && d.text !== cell.text;
      });
  }

  function cellOf(market, variable) {
    const row = state.table && state.table.rows.find((r) => r.market === market);
    return (row && row.cells.find((c) => c.variable === variable)) || null;
  }

  function masterOf(variable) {
    return (state.table && state.table.master.cells.find((c) => c.variable === variable)) || {};
  }

  async function load() {
    const answer = await Bridge.call("contentTable");
    state.error = answer.ok ? null : answer.error;
    state.table = answer.ok ? answer.data : null;
    if (state.table) {
      for (const cell of state.table.master.cells) pictured(cell);
      for (const row of state.table.rows) for (const cell of row.cells) pictured(cell);
      Check.counted(state.table.flagged);
    }
    if (state.market) await loadFrames();
    if (onProject()) await Assets.load();
  }

  async function loadFrames() {
    const market = state.market;
    const answer = await Bridge.call("marketFrames", { market });
    /* another market may have been opened while this one was asked for */
    if (market === state.market) state.frames = { market, list: answer.ok ? answer.data.frames : [] };
  }

  /* What a cell shows and what it is called, the same way for a file
     and for a pre-comp, which is written "comp:12". */
  function pictured(cell) {
    cell.whole = cell.type === "Pre-comp";
    if (cell.whole) {
      const c = cell.comp || {};
      cell.file = c.id || c.name ? `comp:${c.id || c.shows || 0}` : null;
      cell.pic = c.shows ? `comp:${c.shows}` : null;
      cell.called = c.name || "";
    } else if (cell.type !== "Text") {
      cell.pic = cell.file;
      cell.called = cell.file ? Pics.nameOf(cell.file) : "";
    }
    /* a file is asked for; a pre-comp is the master's until one is chosen */
    cell.lacks = !cell.set;
  }

  /* Whether the project's own files are what is showing: chosen, or all
     there is to show. */
  function onProject() {
    return !!state.table && (state.view === "project" || !state.table.rows.length);
  }

  async function reload() {
    await load();
    App.repaint();
  }

  function onEnter() {
    /* Unless somebody sent us to a particular market - Check's Add
       file and Edit text do - the tab opens on the list. */
    state.market = null;
    state.message = null;
    state.highlight = null;
    state.focusOn = null;
    shut();
    unpick();
    Pics.forget();
    if (wanted) {
      state.market = wanted.market;
      state.highlight = wanted.variable;
      state.focusOn = wanted.variable;
      wanted = null;
    }
  }

  /* Where to open, set by another tab before it sends a person here. */
  let wanted = null;

  function openAt(market, variable) {
    wanted = { market, variable };
  }

  /* Everything that is open about one field, shut: leaving a market and
     coming back should not find a half-open form belonging to the
     market before it. */
  function shut() {
    state.sharing = null;
    state.library = null;
    state.renameOption = null;
  }

  /* Which screen this is, so the shell can keep each one's scroll. */
  function screen() {
    if (state.library) return `library:${state.library.variable || state.library.item.id}`;
    if (onProject()) return "project";
    return state.market ? `market:${state.market}` : state.view;
  }

  function render(body) {
    clear(body);
    if (!state.table) {
      append(body, heading("Content", ""), gap(2),
        state.error ? problem(state.error) : note("Reading the project…"));
      return;
    }
    if (state.focusOn) goToField();
    body.appendChild(state.library ? library()
      : onProject() && !state.market ? assets()
      : (state.market ? oneMarket() : (state.view === "grid" ? grid() : marketList())));
    state.fresh = null;
  }

  /* ---------- the assets of some comps ---------- */

  function assets() {
    const alone = !state.table.rows.length;
    const top = Assets.picking() ? null : heading("Assets", "What your comps use. Click a picture to swap it. The original stays in the project, and one click restores it.");
    return el("div", {}, [
      alone ? top : topBar(),
      alone && top ? gap(2) : null,
      said(),
      Assets.view(openSwap, takesFiles, say),
      alone && !Assets.picking() ? note("Words and files per market appear here once a market is localised, in Setup.") : null
    ]);
  }

  /* The library, for something in those comps rather than a variable.
     It starts on the comps with no swap waiting yet: the same picture
     is often another file in another format. */
  function openSwap(item, dropped) {
    const spoken = new Set(Assets.waitingFor(item.id).flatMap((w) => w.comps));
    const left = item.comps.filter((c) => !spoken.has(c));
    openLibrary(null, [], false, { item, dropped: dropped || null, whole: item.whole,
      comps: new Set(left.length ? left : item.comps), follow: false, plan: [], usedIn: [] });
    askPlan();
  }

  /* Which pre-comps would have to be copied, for the comps ticked, and
     every comp this is used in. */
  async function askPlan() {
    const l = state.library;
    const ticked = [...l.comps];
    const answer = await Bridge.call("swapPlan", { id: l.item.id, comps: ticked, markets: l.follow });
    if (state.library !== l || ticked.join() !== [...l.comps].join()) return;
    l.plan = answer.ok ? answer.data.copies : [];
    if (answer.ok) l.usedIn = answer.data.usedIn;
    App.repaint();
  }

  /* A swap chosen. It waits with the others until Apply. */
  async function queue(to) {
    const l = state.library;
    if (!l.comps.size) { say("Choose at least one comp for it first."); App.repaint(); return; }
    Assets.wait({ id: l.item.id, to: { ...to, name: to.name || (to.path ? Pics.nameOf(to.path) : "") },
      comps: [...l.comps], markets: l.follow });
    state.message = null;
    closeLibrary();
    await Assets.include([...l.comps]);
  }

  /* Back to the original in the comps ticked, straight away. */
  async function restore() {
    const l = state.library;
    const comps = l.item.swapped.filter((c) => l.comps.has(c));
    closeLibrary();
    await Assets.restore(l.item, comps, say);
  }

  /* A missing file is pointed at again. There is no original to keep,
     so this is the one change made to the item itself. */
  async function findMissing() {
    const item = state.library.item;
    const got = await Bridge.chooseFiles({ title: `Find ${item.name}`, one: true, types: [], hint: {} });
    if (got.cancelled) return;
    const answer = got.ok ? await Bridge.call("replaceFootage", { id: item.id, path: got.paths[0] }) : got;
    if (answer.ok) {
      state.library = null;
      Pics.forgetComps();
      const s = Assets.foundSays(answer.data);
      say(s.text, s.good);
      await load();
    } else say(answer.error);
    App.repaint();
  }

  /* Sent here about one field: a file opens the files it could be,
     which is what the button that was pressed said, and words get the
     cursor. */
  function goToField() {
    const cell = cellOf(state.market, state.focusOn);
    state.focusOn = null;
    if (!cell) return;
    if (cell.type !== "Text") { openLibrary(cell.variable, [state.market], true); return; }
    const key = `content:${state.market}:${cell.variable}`;
    setTimeout(() => {
      const field = [...document.querySelectorAll("[data-keep-focus]")].find((n) => n.dataset.keepFocus === key);
      if (!field) return;
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: "center" });
    }, 0);
  }

  /* What just happened. It stays at the top edge while the page is
     scrolled, since the thing it is about may be a long way down. */
  function said() {
    if (!state.message) return null;
    return el("div", { class: `msg said ${state.good ? "ok" : "bad"}`, role: "status" }, [
      el("span", { text: state.message }),
      tool("close", "Dismiss", () => { state.message = null; App.repaint(); })
    ]);
  }

  function say(message, good) {
    state.message = message;
    state.good = !!good;
  }

  function topBar() {
    const view = (id, text) => el("button", { class: state.view === id ? "on" : "", type: "button", text,
      "aria-pressed": state.view === id ? "true" : "false",
      onclick: () => {
        state.view = id;
        unpick();
        App.repaint();
        if (id === "project") reload();
      } });
    return el("div", { class: "bar" }, [
      el("div", { class: "sg" }, [view("grid", "Grid"), view("market", "By market"), view("project", "Assets")]),
      /* Straight to the chooser, not to Localise's Done screen,
         which lists the markets that exist and offers no way to add
         one. */
      el("span", { style: "flex:1" }),
      state.table.rows.length && state.table.variables.some((v) => v.type === "Text")
        ? button("CSV", { small: true, title: "The words, as a sheet",
            onclick: (e) => UI.menu(e.currentTarget, [
              UI.menuItem("Export the words…", exportCsv),
              UI.menuItem("Import translations…", importCsv)
            ]) })
        : null,
      button("+ Market", { small: true,
        onclick: () => { Localise.addMarkets(); App.goToStep("localise"); } })
    ]);
  }

  /* ---------- the words as a sheet (js/csv.js) ---------- */

  async function exportCsv() {
    const project = document.querySelector("#file .name");
    const base = ((project && project.textContent) || "Polyglot").replace(/\.aepx?$/i, "").replace(/[\\/:*?"<>|]/g, "-");
    const got = Bridge.saveText({ title: "Export the words", name: `${base}_words.csv`, type: "csv", text: Csv.write(Csv.fromTable(state.table)) });
    if (got.cancelled) return;
    const waiting = draftsFor(null).length;
    if (!got.ok) say(got.error);
    else say(`Saved as ${Pics.nameOf(got.path)}: the master's words and ${state.table.rows.length} market${state.table.rows.length === 1 ? "" : "s"}.` +
      (waiting ? ` ${waiting} not applied ${waiting === 1 ? "is" : "are"} not in it.` : ""), !waiting);
    App.repaint();
  }

  /* What comes in is held like something typed: it is in the grid to be
     looked at, and Apply writes it. */
  async function importCsv() {
    const got = await Bridge.chooseFile({ title: "Import translations", types: ["csv", "tsv", "txt"], hint: { csv: true } });
    if (got.cancelled) return;
    const file = got.ok ? Bridge.readBytes(got.path) : got;
    if (!file.ok) { say(file.error); App.repaint(); return; }

    const read = Csv.decode(file.bytes);
    const found = Csv.compare(Csv.parse(read.text), state.table, marketName);
    const name = Pics.nameOf(got.path);
    if (found.error) { say(`${name}: ${found.error}`); App.repaint(); return; }

    for (const c of found.changes) state.drafts[keyOf(c.market, c.variable)] = c.text;
    const n = found.changes.length;
    const some = (list) => (list.length > 4 ? `${list.slice(0, 4).join(", ")} and ${list.length - 4} more` : list.join(", "));
    const left = [...found.markets, ...found.variables];
    say([n ? `${n} from ${name}, not applied yet. Look through the grid, then press Apply.` : `Nothing in ${name} is different from what is here.`,
      n && found.same ? `${found.same} already the same.` : "",
      found.empty ? `${found.empty} empty in the file, left as they are.` : "",
      left.length ? `Not in this project: ${some(left)}.` : "",
      read.sure ? "" : "The file is not UTF-8, so check letters like å and é."].filter(Boolean).join(" "),
      read.sure && !left.length);

    state.view = "grid";
    state.find = "";
    state.flaggedOnly = false;
    state.show = "all";
    at.x = at.y = 0;
    App.repaint();
  }

  /* ---------- the list of markets ---------- */

  function marketList() {
    const t = state.table;
    const flagged = t.rows.filter(isFlagged);
    const shown = state.filter === "flagged" ? flagged : t.rows;

    /* The switch is only shown when it would divide the list. Early on
       every market is flagged - a Footage variable with no file yet is
       one - so All and Flagged were the same list and the
       switch looked broken. It says what it would say instead. */
    const divides = flagged.length > 0 && flagged.length < t.rows.length;

    return el("div", {}, [
      heading("Content", "Choose a market to fill in its words and files."),
      gap(2),
      topBar(),
      said(),
      divides
        ? el("div", { class: "bar" }, [
            el("div", { class: "sg" }, [
              el("button", { class: state.filter === "all" ? "on" : "", type: "button",
                text: `All ${t.rows.length}`, onclick: () => { state.filter = "all"; App.repaint(); } }),
              el("button", { class: state.filter === "flagged" ? "on" : "", type: "button",
                text: `Flagged ${flagged.length}`,
                onclick: () => { state.filter = "flagged"; App.repaint(); } })
            ])
          ])
        : el("p", { class: "nt", text: flagged.length
            ? `All ${t.rows.length} markets have something flagged`
            : `${t.rows.length} market${t.rows.length === 1 ? "" : "s"}, nothing flagged` }),
      gap(),
      masterRow(),
      ...(divides ? shown : t.rows).map(marketRow)
    ]);
  }

  function masterRow() {
    return el("div", { class: "r" }, [
      el("span", { class: "sq ink" }),
      el("span", { class: "label" }, [
        el("span", { class: "mn", style: "font-weight:600;margin-right:10px", text: "EN" }),
        "Master"
      ]),
      el("span", { class: "m w", text: "Read-only" })
    ]);
  }

  function marketRow(row) {
    const inherited = row.cells.filter((c) => c.from);
    /* Text typed into a market and not yet applied follows you back to
       the list, rather than waiting silently to be lost. */
    const waiting = draftsFor(row.market).length;
    const note_ = waiting
      ? `${waiting} not applied`
      : (row.flagged
          ? `${row.flagged} flagged`
          : (inherited.length ? `Text = ${inherited[0].from}` : ""));

    return el("button", { class: "r", type: "button", onclick: () => openMarket(row.market) }, [
      el("span", { class: `sq ${isFlagged(row) || waiting ? "warn" : "ok"}` }),
      el("span", { class: "label" }, [
        el("span", { class: "mn", style: "font-weight:600;margin-right:10px", text: row.market }),
        marketName(row.market)
      ]),
      el("span", { class: `m${row.flagged || waiting ? " c" : ""}`, text: note_ }),
      chevronRight()
    ]);
  }

  function isFlagged(row) {
    return row.flagged > 0;
  }

  function chevronRight() {
    return svg(10, 10, '<path d="M3.5 2l3 3-3 3"/>', { stroke: true, colour: "var(--ink-3)" });
  }

  function openMarket(market) {
    state.market = market;
    state.message = null;
    state.highlight = null;
    shut();
    App.repaint();
    loadFrames().then(App.repaint);
  }

  /* ---------- the grid ---------- */

  /* Where the sheet is scrolled to. It scrolls by itself, inside the
     page, so the shell does not know about it. */
  const at = { x: 0, y: 0 };

  function grid() {
    const t = state.table;
    if (!t.flagged) state.flaggedOnly = false;
    const both = t.variables.some((v) => v.type === "Text") && t.variables.some((v) => v.type !== "Text");
    if (!both) state.show = "all";

    const { rows, sections } = shown();
    const columns = sections.flatMap((x) => x.items);

    return el("div", { class: "content-grid" }, [
      topBar(),
      said(),
      el("div", { class: "bar" }, [
        el("input", {
          class: "in v", type: "search", placeholder: "Find anything",
          value: state.find, "aria-label": "Search the content", "data-keep-focus": "content:find",
          oninput: (e) => { state.find = e.target.value; unpick(); App.repaint(); }
        }),
        both
          ? el("div", { class: "sg" }, [["all", "All"], ["words", "Words"], ["files", "Files"]].map(([id, text]) =>
              el("button", { class: state.show === id ? "on" : "", type: "button", text,
                "aria-pressed": state.show === id ? "true" : "false",
                onclick: () => { state.show = id; at.x = 0; unpick(); App.repaint(); } })))
          : null,
        /* the number Check carries, and the same items */
        t.flagged
          ? el("button", { class: `flt${state.flaggedOnly ? " on" : ""}`, type: "button",
              "aria-pressed": state.flaggedOnly ? "true" : "false", text: `Flagged ${t.flagged}`,
              title: "Missing, scaled below 70% or enlarged past 120%",
              onclick: () => { state.flaggedOnly = !state.flaggedOnly; unpick(); App.repaint(); } })
          : null
      ]),
      !t.variables.length ? note("No variables yet. They are made in Setup › Variables.")
        : (columns.length && rows.length ? sheet(rows, sections, columns)
          : note(state.find.trim() ? `Nothing matches “${state.find.trim()}”.` : "Nothing is flagged here."))
    ]);
  }

  /* The markets and variables that hold something the search and the
     filters ask for. Whole rows and whole columns, so that what is left
     is still a grid. */
  function shown() {
    const t = state.table;
    const q = state.find.trim().toLowerCase();
    const wants = (row, v) => {
      const cell = cellOf(row.market, v.name);
      if (state.flaggedOnly && !cell.flag) return false;
      return !q || `${v.name} ${v.group || ""} ${v.type} ${row.market} ${marketName(row.market)} ${cell.called || ""} ${cell.text || ""}`
        .toLowerCase().includes(q);
    };
    const kind = t.variables.filter((v) => state.show === "all" || (state.show === "words") === (v.type === "Text"));
    const rows = t.rows.filter((row) => kind.some((v) => wants(row, v)));
    const vars = kind.filter((v) => t.rows.some((row) => wants(row, v)));
    return { rows, sections: Groups.sections(vars) };
  }

  function sheet(rows, sections, columns) {
    const grouped = sections.some((x) => x.name);
    const width = (v) => (v.type === "Text" ? 158 : 128);
    const total = 58 + columns.reduce((n, v) => n + width(v), 0);
    const order = rows.map((r) => r.market);

    const node = el("div", { class: `sheet${grouped ? " grouped" : ""}`, onscroll: () => { at.x = node.scrollLeft; at.y = node.scrollTop; } }, [
      el("table", { style: `min-width:${total}px` }, [
        el("colgroup", {}, [el("col", { style: "width:58px" }),
          ...columns.map((v) => el("col", { style: `width:${width(v)}px` }))]),
        el("thead", {}, [
          grouped
            ? el("tr", { class: "gp" }, [el("th", { class: "mk" }),
                ...sections.map((x) => el("th", { colspan: String(x.items.length), scope: "colgroup" },
                  [el("span", { text: x.name || "" })]))])
            : null,
          el("tr", { class: "hd" }, [el("th", { class: "mk" }), ...columns.map((v) => columnHead(v, order))])
        ]),
        el("tbody", {}, [
          el("tr", { class: "ms" }, [
            el("th", { class: "mk", scope: "row", title: "The master. It is changed in After Effects." }, [
              el("span", { class: "mn", text: "Master" })]),
            ...columns.map((v) => {
              const m = masterOf(v.name);
              return el("td", { title: v.type === "Text" ? m.text : (m.whole ? m.called : (m.file || "")) }, [v.type === "Text"
                ? el("span", { class: "words", text: m.text })
                : el("span", { class: "frame" }, [Pics.of(m.pic, `master/${v.name}`)])]);
            })
          ]),
          ...rows.map((row) => el("tr", {}, [
            el("th", { class: "mk", scope: "row" }, [
              el("button", { type: "button", title: `Open ${marketName(row.market)}`, onclick: () => openMarket(row.market) }, [
                el("span", { class: "mn", text: row.market }),
                row.flagged ? el("span", { class: "gone", text: String(row.flagged), title: `${row.flagged} flagged` }) : null
              ])
            ]),
            ...columns.map((v) => {
              const cell = cellOf(row.market, v.name);
              return v.type === "Text" ? wordsCell(row, cell)
                : el("td", { class: "fc" }, [tile(row, cell, rows)]);
            })
          ]))
        ])
      ])
    ]);
    /* once it is on the page, which is when it can be scrolled */
    const to = { x: at.x, y: at.y };
    queueMicrotask(() => { node.scrollLeft = to.x; node.scrollTop = to.y; });
    return node;
  }

  /* A variable, how much of it is there, and what can be done to the
     whole column. */
  function columnHead(v, order) {
    const all = state.table.rows;
    const set = all.filter((r) => cellOf(r.market, v.name).set).length;
    const cell = cellOf(all[0].market, v.name);
    const items = [];
    if (v.type !== "Text") {
      const without = order.filter((m) => !cellOf(m, v.name).file);
      const choose = (markets) => { state.picked = { variable: v.name, anchor: null, markets: new Set(markets) }; App.repaint(); };
      items.push(["Choose every market", () => choose(order)]);
      if (without.length && without.length < order.length) items.push([cell.whole ? "Choose the ones on the master's" : "Choose the ones without a file", () => choose(without)]);
    } else if (cell.fit && cell.fit.can) {
      items.push([cell.fit.on ? "Stop shrinking to fit the box" : "Shrink to fit the box", () => setFit(cell, !cell.fit.on)]);
    }
    return el("th", { scope: "col", title: `${v.name} · ${v.type} · ${set} of ${all.length}` }, [
      el("div", {}, [
        el("span", { class: "nm", text: v.name }),
        set < all.length ? el("span", { class: "of", text: `${set}/${all.length}` }) : null,
        items.length
          ? tool("dots", `Menu for ${v.name}`, (e) => UI.menu(e.currentTarget, items.map(([text, act]) => UI.menuItem(text, act))), { cls: "end" })
          : null
      ])
    ]);
  }

  /* Words, typed where they are read. The cell shows two lines until it
     is being edited, and then all of them, over whatever is below. */
  function wordsCell(row, cell) {
    const inherited = !!cell.from;
    const draft = draftOf(row.market, cell);
    const cellNode = el("td", { class: "wc" });
    const tag = el("span", { class: "tag" });

    const area = el("textarea", {
      rows: "1", readonly: inherited || undefined,
      "aria-label": `${cell.variable} for ${row.market}`,
      title: inherited ? `Reads ${cell.from}'s words. Open ${row.market} to give it its own.` : null,
      "data-keep-focus": `content:${row.market}:${cell.variable}`,
      oninput: (e) => {
        state.drafts[keyOf(row.market, cell.variable)] = e.target.value;
        dress();
        App.repaintFooter();
      },
      onfocus: () => { cellNode.classList.add("in-it"); dress(); },
      onblur: () => { cellNode.classList.remove("in-it"); area.scrollTop = 0; dress(); },
      onkeydown: (e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          applyDrafts(draftsFor(null));
        } else if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          below(cellNode);
        } else if (e.key === "Escape" && !inherited) {
          delete state.drafts[keyOf(row.market, cell.variable)];
          area.value = cell.text;
          dress();
          App.repaintFooter();
        }
      }
    });
    area.value = draft !== null ? draft : cell.text;

    function dress() {
      const edited = !inherited && area.value !== cell.text;
      const empty = !area.value;
      const editing = cellNode.classList.contains("in-it");
      cellNode.classList.toggle("edited", edited);
      cellNode.classList.toggle("no", empty && !edited && !!cell.flag);
      cellNode.classList.toggle("from", inherited);
      area.placeholder = editing ? (masterOf(cell.variable).text || "") : (cell.flag ? "Missing" : "Master's");
      area.style.height = "";
      if (editing && area.scrollHeight > area.clientHeight) area.style.height = `${area.scrollHeight + 4}px`;
      /* on a line of its own under the words, never over them */
      const says = edited ? "Not applied" : (inherited ? `= ${cell.from}` : (cell.scaledTo ? `Scaled to ${cell.scaledTo}%` : ""));
      tag.textContent = says;
      tag.className = `tag${edited || cell.flag === "scaled" ? " c" : ""}`;
    }
    cellNode.append(area, tag);
    dress();
    return cellNode;
  }

  /* Enter goes down the column, as in any sheet, past what cannot be
     typed in. */
  function below(td) {
    const index = [...td.parentNode.children].indexOf(td);
    let tr = td.parentNode.nextElementSibling;
    while (tr) {
      const next = tr.children[index] && tr.children[index].querySelector("textarea:not([readonly])");
      if (next) { next.focus(); next.select(); return; }
      tr = tr.nextElementSibling;
    }
    td.querySelector("textarea").blur();
  }

  /* ---------- choosing several ---------- */

  function pickedIn(variable) {
    return state.picked.variable === variable ? state.picked.markets : new Set();
  }

  function unpick() {
    state.picked = { variable: null, markets: new Set(), anchor: null };
  }

  /* The same keys as every other list. Markets are chosen within one
     variable: a background and a logo are never the same file. */
  function pick(e, variable, market, order) {
    const p = state.picked.variable === variable ? state.picked : { variable, markets: new Set(), anchor: null };
    if (e.shiftKey && p.anchor) {
      p.markets = new Set(UI.between(order, p.anchor, market));
    } else {
      if (p.markets.has(market)) p.markets.delete(market); else p.markets.add(market);
      p.anchor = market;
    }
    state.picked = p;
    App.repaint();
  }

  /* One market's picture. A click changes it; once something is
     ticked a click ticks, the way a photo library does. */
  function tile(row, cell, rows) {
    const picked = pickedIn(cell.variable);
    const on = picked.has(row.market);
    const order = rows.map((r) => r.market);
    const act = (e) => {
      if (picked.size || e.shiftKey || e.metaKey || e.ctrlKey) pick(e, cell.variable, row.market, order);
      else openLibrary(cell.variable, [row.market]);
    };
    const node = el("div", {
      class: `tile${on ? " on" : ""}${cell.flag && cell.lacks ? " no" : ""}${stateOf(cell.variable, row.market)}`,
      role: "button", tabindex: "0",
      "data-keep-focus": `tile:${cell.variable}:${row.market}`,
      "aria-label": `${cell.variable} for ${row.market}: ${cell.file ? cell.called : `the master's ${cell.whole ? "pre-comp" : "file"}`}`,
      title: cell.whole ? (cell.called || "The master's pre-comp") : (cell.file || "No file of its own. The master's is used."),
      onclick: act,
      onkeydown: (e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter") { e.preventDefault(); act(e); }
        if (e.key === " ") { e.preventDefault(); pick(e, cell.variable, row.market, order); }
      }
    }, [
      el("div", { class: "frame" }, [
        Pics.of(cell.pic || masterOf(cell.variable).pic, `tile/${row.market}/${cell.variable}`, cell.lacks ? "ghost" : ""),
        el("span", { class: "act", text: verb(cell) }),
        el("button", {
          class: "tick-box", type: "button", role: "checkbox", tabindex: "-1", "aria-checked": on ? "true" : "false",
          "aria-label": `Choose ${row.market}`,
          onclick: (e) => { e.stopPropagation(); pick(e, cell.variable, row.market, order); }
        }, [el("span", { class: `ck${on ? " on" : ""}` })])
      ]),
      el("div", { class: "cap" }, [
        el("span", { text: cell.called || "Master's" }),
        cell.flag === "enlarged" ? el("em", { text: `${cell.enlargedTo}%`, title: `Enlarged to ${cell.enlargedTo}%` }) : null
      ])
    ]);
    if (cell.whole) return node;
    /* let go on one of several chosen, it is for all of them */
    return takesFiles(node, (paths) => place(cell.variable, on ? [...picked] : [row.market], { path: paths[0] }));
  }

  function verb(cell) {
    if (cell.whole) return cell.lacks ? "Choose" : "Swap";
    return cell.file ? "Replace" : "Add";
  }

  /* Whether a file is going into this one now, or just has. */
  function stateOf(variable, market) {
    const is = (s) => s && s.variable === variable && s.markets.includes(market);
    return is(state.placing) ? " busy" : (is(state.fresh) ? " fresh" : "");
  }

  /* Files let go over a node. */
  function takesFiles(node, then) {
    const over = (e) => {
      if (!e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      node.classList.add("drop");
    };
    node.addEventListener("dragover", over);
    node.addEventListener("dragleave", (e) => { if (!node.contains(e.relatedTarget)) node.classList.remove("drop"); });
    node.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      node.classList.remove("drop");
      const got = Bridge.droppedPaths(e);
      if (!got.ok) { say(got.error); App.repaint(); return; }
      then(got.paths);
    });
    return node;
  }

  /* ---------- one market ---------- */

  function oneMarket() {
    const row = state.table.rows.find((r) => r.market === state.market);
    if (!row) { state.market = null; return marketList(); }

    const inheritFrom = row.cells.find((c) => c.from);
    const others = state.table.rows.filter((r) => r.market !== row.market).map((r) => r.market);

    const preview = previewOf(row);
    return el("div", { class: `one-market${preview && state.preview ? " seen" : ""}` }, [el("div", { class: "top" }, [
      el("button", { class: "back", type: "button",
        onclick: () => { state.market = null; shut(); App.repaint(); } },
        [state.view === "grid" ? "‹ Grid" : "‹ Markets"]),
      el("h2", { class: "t", text: `${row.market} · ${marketName(row.market)}` }),
      gap(2)
      ]), preview, el("div", { class: "form" }, [
      said(),

      /* Text can come from another market. Footage stays its
         own. This was a segmented control of the first two other
         markets, which is no help when the one you want is the third,
         and it never said what it meant. */
      others.length ? gap(3) : null,
      others.length ? sharedWords(row, others, inheritFrom) : null,

      ...fields(row),
      gap(3),
      note("Words are written into the comps when you press Apply. Enter applies the field you are in; Shift+Enter adds a line break. Files go in at once."),
      /* Only where there is stored text to write, which is also the
         only time the comps and the store can disagree. */
      row.cells.some((c) => c.type === "Text" && c.set && c.text && !c.from)
        ? el("div", { style: "margin-top:12px" }, [button("Write the words again", { small: true, disabled: !!state.busy,
            title: "For when the comps were changed or made again by hand",
            onclick: () => writeAgain(row) })])
        : null
    ])].filter(Boolean));
  }

  /* The market's comps as they are now, over the form and in view while
     it scrolls; beside it in a wide panel. After Effects draws them, so
     they show what has been applied and not what is being typed. */
  function previewOf(row) {
    const list = state.frames && state.frames.market === row.market ? state.frames.list : null;
    if (list && !list.length) return null;
    const waiting = draftsFor(row.market).length;
    return el("section", { class: `preview${state.preview ? "" : " shut"}`, "aria-label": "Preview" }, [
      el("div", { class: "head" }, [
        el("button", { class: "ask", type: "button", "aria-expanded": state.preview ? "true" : "false",
          "data-keep-focus": "preview",
          onclick: () => { state.preview = !state.preview; App.repaint(); } },
          [state.preview ? "Hide preview" : "Show preview"]),
        state.preview && waiting ? el("span", { class: "nt c", text: "Apply to see what you typed" }) : null
      ]),
      ...(state.preview && list ? Frames.pair({
        frames: list, market: row.market, at: "content",
        comp: (list.find((f) => f.master.comp === state.format) || {}).comp,
        onPick: (comp) => { state.format = list.find((f) => f.comp === comp).master.comp; App.repaint(); }
      }) : [])
    ]);
  }

  /* Whose words this market uses. Austria writes nothing and reads
     Germany's; Mexico and Spain are two markets with one language and
     two sets of words. The footage stays the market's own
     either way, which is the part worth saying out loud. */
  function sharedWords(row, others, inheritFrom) {
    const from = inheritFrom ? inheritFrom.from : null;
    const choosing = state.sharing === row.market;

    return el("div", {}, [
      el("div", { class: "r", style: "padding-top:0" }, [
        el("span", { class: "label", text: "Words" }),
        el("span", { class: "m w", text: from ? `the same as ${from}` : "its own" }),
        button(choosing ? "Close" : "Change", { small: true,
          onclick: () => { state.sharing = choosing ? null : row.market; App.repaint(); } })
      ]),
      choosing
        ? el("div", { class: "versions" }, [
            note("A market can read another's words instead of having its own — Austria reads Germany's German — and still keeps its own footage. Change the other market's text and this one changes with it."),
            gap(2),
            el("button", {
              class: `r vr${from ? "" : " on"}`, type: "button",
              onclick: () => { state.sharing = null; setOwn(row); }
            }, [
              UI.sq(from ? "todo" : "ink"),
              el("span", { class: "label", text: "Its own words" }),
              el("span", { class: "m w", text: "typed here" })
            ]),
            ...others.map((m) => el("button", {
              class: `r vr${from === m ? " on" : ""}`, type: "button",
              onclick: () => { state.sharing = null; setInherit(row, m); }
            }, [
              UI.sq(from === m ? "ink" : "todo"),
              el("span", { class: "label", text: `The same as ${m}` }),
              el("span", { class: "m w", text: marketName(m) })
            ]))
          ])
        : null
    ]);
  }

  function textField(row, cell) {
    const inherited = !!cell.from;
    const draft = draftOf(row.market, cell);
    const text = draft !== null ? draft : cell.text;
    const status = el("span", { class: "state" });

    const area = el("textarea", {
      class: `in v${inherited ? " inherited" : ""}`,
      rows: "1",
      readonly: inherited || undefined,
      /* what the comps say until something is typed */
      placeholder: masterOf(cell.variable).text || "",
      "aria-label": `${cell.variable} for ${row.market}`,
      "data-keep-focus": `content:${row.market}:${cell.variable}`,
      /* Typing is kept here and written on Apply, so a half-finished
         line is not an edit to the project. The field looks after
         itself: redrawing every picture on the page for each letter
         is what made typing slow. */
      oninput: (e) => {
        state.drafts[keyOf(row.market, cell.variable)] = e.target.value;
        settle();
        App.repaintFooter();
      },
      onkeydown: (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          if (!inherited) applyDrafts(draftsFor(row.market).filter((d) => d.variable === cell.variable));
        }
      }
    });
    area.value = text;

    function settle() {
      const edited = !inherited && area.value !== cell.text;
      area.classList.toggle("edited", edited);
      area.style.height = "auto";
      area.style.height = `${area.scrollHeight + 2}px`;

      const warn = edited ? "Not applied" : (cell.flag === "missing" && !inherited ? "Missing" : null);
      clear(status);
      status.className = `state${warn ? " c" : ""}`;
      if (warn) status.append(el("span", { class: "sq warn" }), warn);
      else if (inherited) status.append(`= ${cell.from}`);
    }
    queueMicrotask(settle);

    return el("div", { class: `field${state.highlight === cell.variable ? " sent-to" : ""}` }, [
      el("div", { class: "field-head" }, [
        el("span", { class: "nm", text: cell.variable }),
        el("span", { class: "tg", text: cell.type }),
        status,
        /* How hard the text had to shrink to fit. It stays on screen
           rather than appearing only just after an edit: a person coming
           back to this market needs to see it too. */
        cell.scaledTo
          ? el("span", { class: `state${cell.flag === "scaled" ? " c" : ""}` },
               [cell.flag === "scaled" ? el("span", { class: "sq warn" }) : null, `Scaled to ${cell.scaledTo}%`])
          : null
      ]),
      area,
      fitRow(cell)
    ]);
  }

  /* The fields, under the same headings Setup and Connect use. This is
     the third screen that reads the variable list down, and the longest:
     a market with thirty fields is a scroll, and the headings are what
     make it a page with parts. Folding is per market, so a person who
     is only changing the legal lines can shut the rest away. */
  function fields(row) {
    const one = (cell) => cell.type === "Text" ? textField(row, cell) : fileField(row, cell);

    if (!Groups.any(row.cells)) {
      return row.cells.map(one);
    }
    return Groups.sections(row.cells)
      .map((section) => {
        const key = `${row.market}\u0000${section.name}`;
        const folded = !!state.collapsed[key];
        return el("div", { class: "grp" }, [
          section.name
            ? Groups.head(section, {
                folded,
                onFold: () => { state.collapsed[key] = !folded; App.repaint(); }
              })
            : Groups.looseHead(section, true),
          folded ? null : el("div", {}, section.items.map(one))
        ]);
      });
  }

  /* Scale-to-fit, under the words it applies to. It lived in Connect,
     with the rest of a variable's settings, which is where it is decided
     but not where it is found out about: text turns out to be too long
     while it is being typed, and this is where a person is standing when
     that happens. The setting is still the variable's, so the row says
     so rather than letting it read as this market's. */
  function fitRow(cell) {
    if (!cell.fit) return null;
    const on = cell.fit.on;
    const can = cell.fit.can;
    const busy = state.fitting === cell.variable;

    if (!can) {
      /* Spike 4: point text has no box, so there is nothing to fit it
         to. A switch that cannot do anything is worse than a sentence
         saying why. */
      return el("div", { class: "fit-row" }, [
        el("span", { class: "sq todo" }),
        el("span", { class: "m", text: cell.fit.point
          ? `Point text — no box to shrink into. Paragraph text can be scaled.`
          : `Not connected to a text layer yet.` })
      ]);
    }

    return el("div", { class: "fit-row" }, [
      el("button", {
        class: `sw${on ? " on" : ""}`,
        type: "button",
        role: "switch",
        disabled: busy,
        "aria-checked": on ? "true" : "false",
        "aria-label": `Shrink ${cell.variable} to fit its box`,
        onclick: () => setFit(cell, !on)
      }),
      el("span", { text: busy ? "Writing…" : "Shrink to fit the box" }),
      el("span", { class: "m sp", text: cell.fit.point
        ? `every market · ${cell.fit.point} point-text layer${cell.fit.point === 1 ? "" : "s"} unaffected`
        : "every market" })
    ]);
  }

  /* How much had to shrink, in one line. Listing every comp is a wall
     of names on a 460px panel - ten of them for one variable across two
     markets - and the only one worth reading is the tightest, since
     that is the one Check flags. */
  function scaledSays(scaled) {
    const worst = scaled.reduce((a, b) => (b.percent < a.percent ? b : a));
    return scaled.length === 1
      ? `${worst.comp} scaled to ${worst.percent}%`
      : `scaled in ${scaled.length} comps, tightest ${worst.comp} at ${worst.percent}%`;
  }

  /* Writes the setting, then the words again in every market that has
     them: the fit is worked out as the text is written, so a switch that
     did not rewrite would change nothing until the next edit. */
  async function setFit(cell, on) {
    state.fitting = cell.variable;
    App.repaint();

    const answer = await Bridge.call("setTextFit", { variable: cell.variable, on });
    state.fitting = null;
    if (!answer.ok) { state.message = answer.error; state.good = false; App.repaint(); return; }

    const d = answer.data;
    const where = d.markets.length === 1 ? d.markets[0] : `${d.markets.length} markets`;
    state.good = true;
    state.message = !d.markets.length
      ? `${cell.variable} will ${on ? "shrink to fit" : "keep its size"}. No market has text for it yet.`
      : (on
          ? (d.scaled.length
              ? `Shrinking to fit. Written in ${where}, ${scaledSays(d.scaled)}.`
              : `Shrinking to fit. Written in ${where}; nothing needed to shrink.`)
          : `Back to the designed size in ${where}.`);
    Pics.forgetComps();
    await reload();
  }

  /* Footage: the picture, its name, and the whole line opens
     the files it could be. It was a line of three ways to get a file,
     a second line of what could be done to the one that was there, and
     whichever list was open underneath - for every file in the market. */
  function fileField(row, cell) {
    const node = el("div", {
      class: `asset${cell.flag && cell.lacks ? " no" : ""}${stateOf(cell.variable, row.market)}${state.highlight === cell.variable ? " sent-to" : ""}`,
      role: "button", tabindex: "0",
      "data-keep-focus": `asset:${cell.variable}`,
      "aria-label": `${verb(cell)} ${cell.variable} for ${row.market}`,
      title: cell.whole ? null : (cell.file || "No file of its own. The master's is used."),
      onclick: () => openLibrary(cell.variable, [row.market]),
      onkeydown: (e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          openLibrary(cell.variable, [row.market]);
        }
      }
    }, [
      el("div", { class: "frame" }, [
        Pics.of(cell.pic || masterOf(cell.variable).pic, `asset/${row.market}/${cell.variable}`, cell.lacks ? "ghost" : "")
      ]),
      el("div", { class: "what" }, [
        el("div", { class: "field-head", style: "margin:0" }, [
          el("span", { class: "nm", text: cell.variable }),
          el("span", { class: "tg", text: cell.type }),
          cell.flag && cell.lacks ? el("span", { class: "state c" }, [el("span", { class: "sq warn" }), "Missing"]) : null,
          cell.flag === "enlarged"
            ? el("span", { class: "state c" }, [el("span", { class: "sq warn" }), `Enlarged to ${cell.enlargedTo}%`])
            : null
        ]),
        el("span", { class: cell.called ? "mn" : "nt", text: cell.called || `Uses the master's ${cell.whole ? "pre-comp" : "file"}` })
      ]),
      el("span", { class: "row-tools" }, [
        cell.file
          ? tool("back", `Back to the master's ${cell.whole ? "pre-comp" : "file"}`, () => place(cell.variable, [row.market], {}), { cls: "quiet" })
          : null,
        cell.whole ? null : tool("upload", "Upload a file from disk", () => upload(cell.variable, [row.market]), { cls: "quiet" }),
        el("span", { class: "act", text: verb(cell) })
      ])
    ]);
    if (cell.whole) return node;
    return takesFiles(node, (paths) => place(cell.variable, [row.market], { path: paths[0] }));
  }

  /* ---------- the files a variable could be ----------

     One screen with everything on it: the markets it is for, the files
     this variable has used, everything in the project, and the two ways
     to bring in something new. One click puts a file in and goes back. */

  async function openLibrary(variable, markets, now, swapping) {
    const cell = variable ? cellOf(markets[0], variable) : null;
    if (!cell && !swapping) return;
    const l = {
      variable, type: cell ? cell.type : null,
      whole: !!(cell && cell.whole),  /* comps to choose from, not files */
      item: null,         /* a file of the project, when that is what changes */
      dropped: null,      /* a file let go on it, waiting for a yes */
      ...swapping,
      markets: new Set(markets),
      search: "",
      kind: "all",        /* all | still | moving */
      footage: null,      /* what is in the project, once read */
      open: {},           /* the folders unfolded */
      link: null          /* {url, error, busy} while one is pasted */
    };
    state.library = l;
    state.message = null;
    if (!now) App.repaint();

    const answer = await Bridge.call(l.whole ? "projectComps" : "projectFootage", !l.whole ? {} : (l.item ? { instead: l.item.id, comps: l.item.comps } : { variable }));
    if (state.library !== l) return;
    l.footage = !answer.ok ? [] : (l.whole ? answer.data.comps.map((c) => ({ ...c, path: `comp:${c.id}` })) : answer.data.footage);
    if (!answer.ok) say(answer.error);
    /* A project small enough to read is shown open. In a big one, the
       folder holding the file in use is, and the rest is a click. */
    const used = l.item ? new Set([l.item.path]) : new Set([...l.markets].map((m) => cellOf(m, variable).file));
    for (const f of l.footage) {
      if (l.footage.length <= 30 || used.has(f.path)) unfold(l, f.folder);
    }
    App.repaint();
  }

  function unfold(l, folder) {
    const parts = folder ? folder.split("/") : [];
    parts.forEach((p, i) => { l.open[parts.slice(0, i + 1).join("/")] = true; });
  }

  function closeLibrary() {
    state.library = null;
    state.renameOption = null;
    App.repaint();
  }

  function library() {
    const l = state.library;
    const cell = l.item ? {} : cellOf([...l.markets][0] || state.table.rows[0].market, l.variable);
    if (!cell) { state.library = null; return grid(); }

    const q = l.search.trim().toLowerCase();
    const suits = (path, words) =>
      (l.kind === "all" || (l.kind === "still") === isStill(path)) && (!q || words.toLowerCase().includes(q));
    const thing = l.whole ? "comp" : "file";
    const options = l.item ? [] : l.whole ? chosenComps(l) : (cell.options || []);
    const used = options.filter((o) => suits(o.path, `${o.name} ${l.whole ? "" : Pics.nameOf(o.path)} ${o.usedBy.join(" ")}`));
    const footage = (l.footage || []).filter((f) => suits(f.path, `${f.name} ${f.folder}`));
    const every = options.concat(l.footage || []).map((f) => f.path);
    const mixed = !l.whole && every.some(isStill) && every.some((p) => !isStill(p));
    const now = l.item ? new Set([l.item.path])
      : new Set([...l.markets].map((m) => cellOf(m, l.variable).file || (l.whole ? masterOf(l.variable).file : null)).filter(Boolean));

    const node = el("div", { class: "library" }, [
      el("button", { class: "back", type: "button", onclick: closeLibrary },
        [l.item ? "‹ Assets" : (state.market ? `‹ ${state.market}` : "‹ Content")]),
      l.item ? heading(l.item.name, l.whole ? "Choose the pre-comp to use instead." : "Choose the file to use instead, or drop one here.")
        : heading(l.variable, l.whole ? "Click the pre-comp to use." : "Click a file to use it, or drop one here."),
      gap(2),
      said(),
      l.item ? changes(l) : forMarkets(l),
      el("div", { class: "bar" }, [
        el("input", {
          class: "in v", type: "search", placeholder: `Find a ${thing}`, value: l.search,
          "aria-label": `Find a ${thing}`, "data-keep-focus": "library:search",
          oninput: (e) => { l.search = e.target.value; App.repaint(); }
        }),
        l.whole ? null : button("Upload…", { onclick: () => upload(l.variable, [...l.markets]) }),
        /* Assets arrive as links as often as they arrive as files, and
           saving one to the desktop first was a step nobody needed. */
        !l.whole && Bridge.canFetchLinks()
          ? button("Link…", { title: "Fetch a file from a web address", onclick: () => {
              l.link = l.link ? null : { url: "", error: null, busy: false };
              App.repaint();
            } })
          : null
      ]),
      l.link ? linkForm(l) : null,
      mixed
        ? el("div", { class: "sg", style: "margin-top:10px" }, [["all", "All"], ["still", "Stills"], ["moving", "Video"]].map(([id, text]) =>
            el("button", { class: l.kind === id ? "on" : "", type: "button", text,
              onclick: () => { l.kind = id; App.repaint(); } })))
        : null,

      used.length
        ? el("div", { class: "shelf" }, [
            label(`Used for ${l.variable}`),
            el("div", { class: "tiles" }, used.map((o) => optionTile(l, o, now)))
          ])
        : null,

      el("div", { class: "shelf" }, [
        label("In the project"),
        !l.footage ? note("Reading the project…")
          : (!l.footage.length ? note(l.whole ? "No comps in this project yet." : "No footage in this project yet. Upload a file or paste a link.")
          : (!footage.length ? note(q ? `Nothing matches “${l.search.trim()}”.` : "None of this kind.")
          : (q
            ? el("div", {}, [
                ...footage.slice(0, 60).map((f) => footageRow(l, f, 0, now, true)),
                footage.length > 60 ? note(`${footage.length - 60} more. Narrow the search down.`) : null
              ])
            : el("div", {}, branch(l, footage, "", 0, now)))))
      ])
    ]);
    if (l.whole) return node;
    return takesFiles(node, (paths) => bring(l.variable, [...l.markets], paths));
  }

  /* The comps in use for this variable: the master's, then the ones
     markets were given. */
  function chosenComps(l) {
    const out = new Map();
    const add = (path, name, market) => {
      if (!out.has(path)) out.set(path, { path, name, usedBy: [] });
      if (market) out.get(path).usedBy.push(market);
    };
    const m = masterOf(l.variable);
    if (m.file) add(m.file, m.called);
    for (const r of state.table.rows) {
      const c = cellOf(r.market, l.variable);
      if (c.comp && c.comp.id) add(c.file, c.called, r.market);
      else if (m.file) add(m.file, m.called, r.market);
    }
    return [...out.values()];
  }

  /* Where a swap goes, chosen and said before it happens. */
  function changes(l) {
    const a = l.item;
    const back = a.swapped.filter((c) => l.comps.has(c)).length;
    const elsewhere = l.usedIn.filter((c) => !Assets.works(c.id));
    const others = Assets.localised().filter((m) => !a.markets.includes(m));
    return el("div", {}, [
      el("div", { class: "swap" }, [
        el("div", { class: "frame" }, [Pics.of(a.path, `swap/${a.id}`, a.missing ? "ghost" : "")]),
        el("div", {}, [
          a.missing ? el("p", { class: "c", text: "After Effects cannot find this file." })
            : (a.was.length ? el("p", { text: `Swapped in for ${Assets.list(a.was)}.` })
            : el("p", { text: "Only the comps ticked below change. The original stays in the project." })),
          a.missing ? button("Find it…", { small: true, title: "Point After Effects at the file, wherever it is used", onclick: findMissing })
            : (a.was.length ? button(back && back < a.swapped.length ? `Restore original in ${back}` : "Restore original", { small: true, disabled: !back,
                title: back ? `Back to ${Assets.list(a.was)} in the comps ticked, with its size, place and timing` : "Tick a comp it was swapped in", onclick: restore })
            : (a.whole ? null : el("p", { class: "nt", text: "An upload takes this name with _swap added." }))),
          l.dropped ? el("p", { class: "ready" }, [el("b", { text: Pics.nameOf(l.dropped) }), " is ready. Press Use it, or choose another below."]) : null
        ])
      ]),
      ...Assets.waitingFor(a.id).map((w) => el("div", { class: "waits-for" }, [
        el("span", {}, [el("b", { text: w.to.name }), ` waits for ${Assets.list(w.comps.map(Assets.compName))}`]),
        tool("close", "Do not swap this", () => { Assets.forget(w); App.repaint(); })
      ])),
      usedIn(l, "Used in", a.comps.map((id) => ({ id, name: Assets.compName(id) }))),
      elsewhere.length ? usedIn(l, "Also used in", elsewhere) : null,
      a.markets.length ? el("div", { class: "for" }, [
        el("span", { class: "l", text: "Markets" }),
        chip(`Also in ${Assets.list(a.markets)}`, l.follow, () => { l.follow = !l.follow; App.repaint(); askPlan(); }),
        others.length ? el("span", { class: "nt", text: `${Assets.list(others)} ${others.length === 1 ? "shows" : "show"} something else.` }) : null
      ]) : null,
      l.plan.length ? el("p", { class: "nt", style: "margin:0 0 14px", text: l.plan.map((c) =>
        `${c.name} is also used in ${Assets.list(c.others)}, so a copy of it is changed and ${c.others.length === 1 ? "that stays as it is" : "those stay as they are"}.`).join(" ") }) : null
    ]);
  }

  /* Every comp with it, as chips to tick, all in view. The second lot
     are comps not being worked on: ticking one is how it joins. */
  function usedIn(l, title, comps) {
    const on = comps.filter((c) => l.comps.has(c.id)).length;
    const changed = () => { App.repaint(); askPlan(); };
    return el("div", { class: "used-in" }, [
      el("div", { class: "head" }, [
        label(title),
        el("span", { class: "nt", text: `${on} of ${comps.length} ticked` }),
        comps.length > 1 ? button(on === comps.length ? "None" : "All", { small: true, kind: "gh", title: `${on === comps.length ? "Untick" : "Tick"} all of these`, onclick: () => {
          for (const c of comps) { if (on === comps.length) l.comps.delete(c.id); else l.comps.add(c.id); }
          changed();
        } }) : null
      ]),
      el("div", { class: "picks" }, comps.map((c) => chip(c.name, l.comps.has(c.id), () => {
        if (l.comps.has(c.id)) l.comps.delete(c.id); else l.comps.add(c.id);
        changed();
      })))
    ]);
  }

  function chip(text, on, onclick) {
    return el("button", { title: text, class: `flt${on ? " on" : ""}`, type: "button", text, "aria-pressed": on ? "true" : "false", onclick });
  }

  /* The markets the next click is for. From one market it starts as
     that one, and giving the same file to three more is three ticks
     rather than three visits. */
  function forMarkets(l) {
    const rows = state.table.rows;
    if (rows.length < 2) return null;
    const every = rows.every((r) => l.markets.has(r.market));
    return el("div", { class: "for" }, [
      el("span", { class: "l", text: "For" }),
      ...rows.map((r) => {
        const on = l.markets.has(r.market);
        return el("button", {
          class: `flt${on ? " on" : ""}`, type: "button", text: r.market, title: marketName(r.market),
          "aria-pressed": on ? "true" : "false",
          onclick: () => { if (on) l.markets.delete(r.market); else l.markets.add(r.market); App.repaint(); }
        });
      }),
      button(every ? "None" : "All", { small: true, kind: "gh", onclick: () => {
        l.markets = new Set(every ? [] : rows.map((r) => r.market));
        App.repaint();
      } })
    ]);
  }

  function isStill(path) {
    return !/\.(mp4|m4v|mov|webm|avi|mxf|mkv|mpe?g|r3d|gif|wav|mp3|aiff?)$/i.test(path);
  }

  /* A file this variable has had, with the markets that have it now. */
  function optionTile(l, o, now) {
    const on = now.has(o.path);
    const naming = state.renameOption && state.renameOption.path === o.path;
    return el("div", {
      class: `tile${on ? " now" : ""}`, role: "button", tabindex: "0",
      "aria-label": `Use ${o.name}`, title: l.whole ? o.name : o.path,
      onclick: () => { if (!naming) use({ path: o.path, name: o.name }); },
      onkeydown: (e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); use({ path: o.path, name: o.name }); }
      }
    }, [
      el("div", { class: "frame" }, [
        Pics.of(o.path, `option/${l.variable}`),
        el("span", { class: "act", text: on && now.size === 1 ? "In use" : "Use" }),
        l.whole ? null : tool("dots", `Menu for ${o.name}`, (e) => optionMenu(l, o, e.currentTarget), { cls: "corner" })
      ]),
      naming ? optionName(l, o) : el("div", { class: "cap" }, [
        el("b", { text: o.name }),
        el("span", { text: o.usedBy.join(" ") })
      ])
    ]);
  }

  function optionMenu(l, o, anchor) {
    UI.menu(anchor, [
      UI.menuItem("Rename", () => { state.renameOption = { path: o.path, to: o.name }; App.repaint(); }),
      UI.menuItem("Take off the list", () => forgetOption(l.variable, o), { danger: true })
    ]);
  }

  function optionName(l, o) {
    const r = state.renameOption;
    const input = el("input", {
      class: "in v inline", type: "text", value: r.to, "aria-label": "Name of this file",
      "data-keep-focus": `option:${o.path}`,
      onclick: (e) => e.stopPropagation(),
      oninput: (e) => { r.to = e.target.value; },
      onkeydown: (e) => {
        e.stopPropagation();
        if (e.key === "Enter") doRenameOption(l.variable);
        if (e.key === "Escape") { state.renameOption = null; App.repaint(); }
      }
    });
    if (!r.opened) {
      r.opened = true;
      queueMicrotask(() => { input.focus(); input.select(); });
    }
    return input;
  }

  /* The project's own folders, as a tree that opens in place, with the
     footage in each. Searching flattens it, because then the path is
     the thing not known. */
  function branch(l, footage, at, depth, now) {
    const out = [];
    for (const f of foldersUnder(footage, at)) {
      const path = at ? `${at}/${f.name}` : f.name;
      const open = !!l.open[path];
      out.push(el("button", {
        class: "file folder", type: "button", style: `padding-left:${8 + depth * 16}px`,
        "aria-expanded": open ? "true" : "false",
        onclick: () => { l.open[path] = !open; App.repaint(); }
      }, [
        el("span", { class: `turn${open ? " open" : ""}` }, [UI.chevron()]),
        folderIcon(),
        el("span", { class: "nm", text: f.name }),
        el("span", { class: "m", text: `${f.count}` })
      ]));
      if (open) out.push(...branch(l, footage, path, depth + 1, now));
    }
    for (const f of footage.filter((x) => x.folder === at)) out.push(footageRow(l, f, depth, now, false));
    return out;
  }

  function footageRow(l, f, depth, now, searching) {
    const on = now.has(f.path);
    const size = f.width ? `${f.width}×${f.height}` : "";
    return el("button", {
      class: `file${on ? " now" : ""}`, type: "button", disabled: f.missing || f.blocked || !!(l.item && l.item.id === f.id),
      title: f.blocked ? (l.item ? "It has a comp inside it that this would go into." : `It has the ${l.variable} layer inside it, so it cannot go in its place.`) : (l.whole ? f.name : f.path),
      style: `padding-left:${8 + depth * 16}px`,
      onclick: () => use({ id: f.id, path: f.path, name: f.name })
    }, [
      Pics.of(f.path, `file/${f.id}`),
      el("span", { class: "nm", text: f.name }),
      el("span", { class: `m${f.missing ? " c" : ""}`,
        text: f.missing ? "file missing" : f.blocked ? (l.item ? "holds this" : "holds this layer") : (on ? "in use" : (searching ? f.folder : size)) })
    ]);
  }

  /* The folders directly under `at`, with how much footage is in each,
     counting what is deeper down - a folder that says 0 would be a
     folder nobody opens. */
  function foldersUnder(footage, at) {
    const prefix = at ? `${at}/` : "";
    const count = new Map();
    for (const f of footage) {
      if (!f.folder || (at && !f.folder.startsWith(prefix))) continue;
      const rest = at ? f.folder.slice(prefix.length) : f.folder;
      if (!rest) continue;
      const head = rest.split("/")[0];
      count.set(head, (count.get(head) || 0) + 1);
    }
    return [...count.keys()].sort((a, b) => a.toLowerCase() < b.toLowerCase() ? -1 : 1)
      .map((name) => ({ name, count: count.get(name) }));
  }

  function folderIcon() {
    return svg(13, 11,
      '<path d="M1 9.5v-8h3.6l1.2 1.6H12v6.4z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>');
  }

  /* A click in the library. */
  function use(file) {
    const l = state.library;
    if (l.item) { queue(file); return; }
    if (!l.markets.size) { say("Choose at least one market for it first."); App.repaint(); return; }
    /* the master's own comp is not a swap: it is going back to it */
    place(l.variable, [...l.markets], l.whole && file.path === masterOf(l.variable).file ? {} : file);
  }

  /* From disk. One file goes straight in; several cannot all, so they
     join the shelf and wait to be picked from. */
  async function upload(variable, markets) {
    const item = state.library && state.library.item;
    const type = item ? null : cellOf(markets[0] || state.table.rows[0].market, variable).type;
    const got = await Bridge.chooseFiles({
      title: `Choose a file for ${item ? item.name : variable}`,
      one: !!item,
      types: [],
      hint: { market: markets[0], variable, type }
    });
    if (got.cancelled) return;
    if (!got.ok) { say(got.error); App.repaint(); return; }
    bring(variable, markets, got.paths);
  }

  async function bring(variable, markets, paths) {
    if (state.library && state.library.item) {
      queue({ path: paths[0] });
      return;
    }
    if (paths.length === 1 && markets.length) { place(variable, markets, { path: paths[0] }); return; }

    const answer = await Bridge.call("addOptions", { variable, paths });
    if (!answer.ok) { say(answer.error); App.repaint(); return; }
    const n = answer.data.added;
    await load();
    if (!state.library) await openLibrary(variable, markets, true);
    say(n ? `${n} file${n === 1 ? "" : "s"} added. Click the one to use.` : "Those files were already here.", true);
    App.repaint();
  }

  async function doRenameOption(variable) {
    const r = state.renameOption;
    const answer = await Bridge.call("renameOption", { variable, path: r.path, name: r.to });
    if (!answer.ok) { say(answer.error); App.repaint(); return; }
    state.renameOption = null;
    await reload();
  }

  async function forgetOption(variable, o) {
    const answer = await Bridge.call("forgetOption", { variable, path: o.path });
    if (!answer.ok) { say(answer.error); App.repaint(); return; }
    const still = answer.data.stillUsedBy;
    /* Taking it off the list changes no comp, and saying so is the
       whole point: the file is already in the project. */
    say(still.length
      ? `${o.name} is off the list. No comp changed — ${still.join(", ")} still ${still.length === 1 ? "uses" : "use"} it.`
      : `${o.name} is off the list. No comp changed.`, true);
    await reload();
  }

  /* Paste a link, fetch it beside the project, place it. */
  function linkForm(l) {
    const field = el("input", {
      class: "in v", type: "text", value: l.link.url,
      placeholder: "https://…",
      "aria-label": `Link for ${l.item ? l.item.name : l.variable}`,
      "data-keep-focus": "library:link",
      oninput: (e) => { l.link.url = e.target.value; },
      onkeydown: (e) => {
        if (e.key === "Enter") { e.preventDefault(); fetchFile(l); }
        if (e.key === "Escape") { l.link = null; App.repaint(); }
      }
    });
    if (!l.link.opened) {
      l.link.opened = true;
      queueMicrotask(() => field.focus());
    }
    return el("div", { style: "margin-top:10px" }, [
      el("div", { class: "pair" }, [
        field,
        button(l.link.busy ? "Fetching…" : "Fetch", { kind: "pri", disabled: l.link.busy, onclick: () => fetchFile(l) })
      ]),
      el("p", { class: `under-row${l.link.error ? " bad" : ""}`, text: l.link.error
        || "Saved in a Polyglot downloads folder beside the project, then used." })
    ]);
  }

  async function fetchFile(l) {
    const link = l.link;
    if (link.busy || !link.url.trim()) return;
    if (!l.item && !l.markets.size) { link.error = "Choose at least one market for it first."; App.repaint(); return; }
    link.error = null;
    link.busy = true;
    App.repaint();

    const folder = await Bridge.call("downloadFolder");
    const got = folder.ok ? await Bridge.fetchLink(link.url.trim(), folder.data.path) : folder;
    link.busy = false;
    if (!got.ok) { link.error = got.error; App.repaint(); return; }
    if (l.item) queue({ path: got.path });
    else await place(l.variable, [...l.markets], { path: got.path });
  }

  /* One file into the comps of these markets, however it was found.
     With no file at all, back to the master's. The library shuts
     straight away: the answer to "did it work" is the picture. */
  async function place(variable, markets, file) {
    state.library = null;
    state.renameOption = null;
    state.message = null;
    state.placing = { variable, markets };
    unpick();
    App.repaint();

    const whole = cellOf(markets[0], variable).whole;
    const answer = whole
      ? await Bridge.call("setPrecomp", { variable, markets, id: file.path ? Number(file.path.slice(5)) : null })
      : await Bridge.call("setFile", file.id
        ? { variable, markets, id: file.id }
        : { variable, markets, path: file.path || null });
    state.placing = null;
    Pics.forgetComps();

    const where = markets.length > 4 ? `${markets.length} markets` : markets.join(", ");
    if (!answer.ok) {
      say(answer.error);
    } else if (!file.path) {
      say(`${variable} is back to the master's ${whole ? "pre-comp" : "file"} in ${where}.`, true);
    } else {
      /* the enlargement, and a transform the designer animated, are
         the two things worth saying out loud */
      const big = answer.data.enlarged || [];
      const animated = answer.data.animated || [];
      const more = whole ? swapSays(answer.data) : [];
      const fine = !more.length;
      if (whole && answer.data.copied.length) {
        more.push(`It has connected layers, so ${markets.length === 1 ? `${markets[0]} has` : "each market has"} its own copy with its own words.`);
      }
      if (big.length) {
        const worst = big.reduce((a, b) => (b.percent > a.percent ? b : a));
        more.push(`Enlarged past its own size in ${big.length} comp${big.length === 1 ? "" : "s"}, most in ${worst.comp} at ${worst.percent}%.`);
      }
      if (answer.data.fitted) {
        more.push("It has a transparent background, so it was fitted without cropping. Connect's settings can change that.");
      }
      if (animated.length) {
        more.push(`${animated.length === 1 ? "One layer has" : `${animated.length} layers have`} ` +
          "keyframes on the transform, so size and position were left alone: " +
          animated.slice(0, 4).map((a) => `${a.layer} in ${a.comp}`).join(", ") + (animated.length > 4 ? "…" : "."));
      }
      say([`${file.name || Pics.nameOf(file.path)} is in ${where}.`, ...more].join(" "),
        fine && !big.length && !animated.length && !answer.data.fitted);
      state.fresh = { variable, markets };
    }
    await reload();
  }

  /* What to look at after a pre-comp went in. */
  function swapSays(d) {
    const out = [];
    if (!d.layers) out.push("No layer there is connected to it any more, so no comp changed.");
    if (d.resized) {
      const { from, to } = d.resized;
      out.push(`It is ${to.w}×${to.h} and the one before was ${from.w}×${from.h}, so it was sized to the same space.`);
    }
    if (d.shortBy) out.push(`It ends ${d.shortBy}s before its layer should.`);
    if (d.scaled && d.scaled.length) out.push(`${scaledSays(d.scaled)}.`);
    return out;
  }

  /* ---------- writing ----------

     Writing is a step of its own now. Everything typed is held until
     Apply, so entering five markets' worth of copy is five writes to
     the project rather than one per field left. */

  async function applyDrafts(drafts) {
    if (!drafts.length || state.busy) return;

    state.busy = true;
    App.repaint();

    const scaled = [];
    let at = 0;
    for (const draft of drafts) {
      /* a whole sheet takes a while, so it counts */
      state.busy = drafts.length > 3 ? `${++at} of ${drafts.length}` : true;
      App.repaintFooter();
      const answer = await Bridge.call("setContent", {
        market: draft.market, variable: draft.variable, text: draft.text
      });
      if (!answer.ok) {
        state.busy = null;
        say(answer.error);
        App.repaint();
        return;
      }
      delete state.drafts[draft.key];
      for (const s of answer.data.scaled || []) scaled.push(s);
    }
    state.busy = null;
    Pics.forgetComps();

    const n = drafts.length;
    say(scaled.length
      ? `Written. ${scaledSays(scaled)}.`
      : `Written into the comps: ${n === 1 ? `${drafts[0].variable} for ${drafts[0].market}` : `${n} fields`}.`, true);
    await reload();
  }

  /* Writes the market's stored text into the comps again, as it stands.
     Needed whenever the comps and the store have come apart: comps
     deleted and made again hold the master's words, while the store
     still holds the market's. Replays setContent, which is the one path
     that writes text, so fitting and the stored percentages stay the
     work of a single piece of code. */
  async function writeAgain(row) {
    const stored = row.cells.filter((c) => c.type === "Text" && c.set && c.text && !c.from);
    if (!stored.length) return;

    state.busy = true;
    App.repaint();

    for (const cell of stored) {
      const answer = await Bridge.call("setContent", {
        market: row.market, variable: cell.variable, text: cell.text
      });
      if (!answer.ok) {
        state.busy = null;
        state.message = answer.error;
        state.good = false;
        App.repaint();
        return;
      }
    }
    state.busy = null;
    Pics.forgetComps();
    state.good = true;
    state.message = `Written into the comps again: ${stored.length} field${stored.length === 1 ? "" : "s"}.`;
    await reload();
  }

  async function setInherit(row, from) {
    for (const cell of row.cells) {
      if (cell.type !== "Text") continue;
      const answer = await Bridge.call("setContent", { market: row.market, variable: cell.variable, from });
      if (!answer.ok) { state.message = answer.error; state.good = false; App.repaint(); return; }
    }
    Pics.forgetComps();
    await reload();
  }

  async function setOwn(row) {
    for (const cell of row.cells) {
      if (cell.type !== "Text" || !cell.from) continue;
      const answer = await Bridge.call("setContent", { market: row.market, variable: cell.variable, text: cell.text });
      if (!answer.ok) { state.message = answer.error; state.good = false; App.repaint(); return; }
    }
    Pics.forgetComps();
    await reload();
  }

  /* One list of markets, in markets.js. This was a table of twenty
     hard-coded names that had already drifted from the catalogue and
     knew nothing of a market the project added itself. */
  function marketName(code) {
    return Markets.nameOf(code);
  }

  /* ---------- footer ---------- */

  function footer() {
    if (!state.table) return { status: null, actions: [] };

    if (state.library) {
      const l = state.library;
      if (l.item) {
        const n = l.comps.size;
        return {
          status: n ? { state: l.dropped ? "warn" : "ink", text: `In ${n} comp${n === 1 ? "" : "s"}` } : { state: "warn", text: "No comp chosen" },
          actions: [
            button("Cancel", { onclick: closeLibrary }),
            l.dropped ? button("Use it", { kind: "pri", title: `Use ${Pics.nameOf(l.dropped)}`, disabled: !n, onclick: () => queue({ path: l.dropped }) }) : null
          ].filter(Boolean)
        };
      }
      const markets = [...l.markets];
      const own = markets.filter((m) => cellOf(m, l.variable) && cellOf(m, l.variable).file);
      return {
        status: markets.length
          ? { state: "ink", text: `For ${markets.length > 4 ? `${markets.length} markets` : markets.join(", ")}` }
          : { state: "warn", text: "No market chosen" },
        actions: [
          button("Cancel", { onclick: closeLibrary }),
          button("Use the master's", { disabled: !own.length,
            title: "Back to what the master shows",
            onclick: () => place(l.variable, own, {}) })
        ]
      };
    }

    if (onProject() && !state.market) {
      return Assets.footer(say, !state.table.rows.length);
    }

    if (!state.market && state.view === "grid") {
      const p = state.picked;
      if (p.markets.size) {
        const markets = state.table.rows.map((r) => r.market).filter((m) => p.markets.has(m));
        return {
          status: { state: "ink", text: `${markets.length} chosen` },
          actions: [
            button("Clear", { onclick: () => { unpick(); App.repaint(); } }),
            button(cellOf(markets[0], p.variable).whole ? "Choose a pre-comp…" : "Choose a file…", { kind: "pri", onclick: () => openLibrary(p.variable, markets) })
          ]
        };
      }
      const waiting = draftsFor(null);
      if (waiting.length) {
        return {
          status: { state: "warn", text: `${waiting.length} not applied` },
          actions: [button(state.busy ? (state.busy === true ? "Applying…" : `Applying ${state.busy}`) : `Apply ${waiting.length}`, {
            kind: "pri", disabled: !!state.busy, onclick: () => applyDrafts(waiting) })]
        };
      }
    }

    if (state.market) {
      const at = state.table.rows.findIndex((r) => r.market === state.market);
      const rows = state.table.rows;
      const row = rows[at];
      const waiting = draftsFor(state.market);

      return {
        status: waiting.length
          ? { state: "warn", text: `${waiting.length} not applied` }
          : { state: "ink", text: `${at + 1} of ${rows.length}` },
        actions: [
          button("Previous", { disabled: at === 0,
            onclick: () => openMarket(rows[at - 1].market) }),
          button("Next", { title: "Next market", disabled: at === rows.length - 1,
            onclick: () => openMarket(rows[at + 1].market) }),
          /* The write, as its own act. Nothing reaches After Effects
             until this is pressed. */
          button(state.busy ? (state.busy === true ? "Applying…" : `Applying ${state.busy}`) : `Apply ${waiting.length || ""}`.trim(), {
            kind: "pri",
            disabled: !waiting.length || !!state.busy,
            onclick: () => applyDrafts(waiting)
          })
        ]
      };
    }

    const flagged = state.table.flagged;
    return {
      status: {
        state: flagged ? "warn" : "ok",
        text: flagged ? `${flagged} flagged` : "Nothing flagged"
      },
      actions: [button("Next: Check", { kind: "pri", arrow: true, onclick: () => App.goToTab("check") })]
    };
  }

  return { load, render, footer, onEnter, openAt, screen, title: "Content" };
})();
