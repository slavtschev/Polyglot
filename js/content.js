/*
    content.js  -  the Content tab.

    Two shapes, because the design has two. Board D-08 draws the table -
    markets down, variables across - in a 1472px panel. Board D-09 draws
    the same data in 460px: a list of markets, then one market as a form.
    A docked panel is 460px, so the form is what most people see, and it
    is what this builds. The table follows when the panel is wide.

    "Enter writes to the comps immediately" (BUILD-BRIEF.md), so there is
    no save: a field applies when you press Enter or leave it, and
    Shift+Enter puts in a line break instead.
*/

const Content = (() => {

  const { el, label, button, note, heading, hr, gap, problem, clear, svg, append } = UI;

  let state = {
    table: null,
    error: null,
    market: null,      /* the market being edited, or null for the list */
    filter: "all",     /* all | flagged */
    busy: null,
    message: null,
    good: false,
    link: null,        /* {variable, url, error} while a link is being pasted */
    /* What has been typed and not yet written into the comps, keyed by
       market and variable. Typing used to go into After Effects the
       moment a field lost focus, which meant every half-written line
       was an edit to the project and an undo step of its own. */
    drafts: {},
    fitting: null,     /* the variable whose fit switch is working */
    collapsed: {},     /* groups folded away, per market */
    options: null,     /* {variable, market} while its versions are open */
    inProject: null,   /* {variable, footage, search} while picking from the project */
    renameOption: null,/* {path, to} while one is being renamed */
    clearing: null,    /* the variable whose file is being cleared */
    highlight: null,   /* the variable another tab sent us to */
    sharing: null,     /* the market whose word-sharing list is open */
    menu: null         /* an open version menu */
  };

  function keyOf(market, variable) {
    return `${market}\u0000${variable}`;
  }

  function draftOf(market, cell) {
    const key = keyOf(market, cell.variable);
    return Object.prototype.hasOwnProperty.call(state.drafts, key) ? state.drafts[key] : null;
  }

  function draftsFor(market) {
    return Object.keys(state.drafts)
      .filter((key) => key.split("\u0000")[0] === market)
      .map((key) => ({ key, variable: key.split("\u0000")[1], text: state.drafts[key] }));
  }

  async function load() {
    const answer = await Bridge.call("contentTable");
    state.error = answer.ok ? null : answer.error;
    state.table = answer.ok ? answer.data : null;
  }

  async function reload() {
    await load();
    App.repaint();
  }

  function onEnter() {
    /* Unless somebody sent us to a particular market - Check's Add
       file and Edit text do - the tab opens on the list. */
    if (!wanted) state.market = null;
    shut();
    if (wanted) {
      state.market = wanted.market;
      state.highlight = wanted.variable;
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
    state.link = null;
    state.options = null;
    state.renameOption = null;
    state.inProject = null;
  }

  function render(body) {
    clear(body);
    if (!state.table) {
      append(body, heading("Content", ""), gap(2),
        state.error ? problem(state.error) : note("Reading the project…"));
      return;
    }
    if (!state.table.rows.length) {
      append(body, heading("Content", "Nothing to fill in yet."), gap(2),
        note("No markets have been localised. Go back to Setup › Localise and create the comps first."));
      return;
    }
    body.appendChild(state.market ? oneMarket() : marketList());
  }

  /* ---------- the list of markets ---------- */

  function marketList() {
    const t = state.table;
    const flagged = t.rows.filter(isFlagged);
    const shown = state.filter === "flagged" ? flagged : t.rows;

    /* The switch is only shown when it would divide the list. Early on
       every market is flagged - a Footage variable with no file yet
       counts as missing - so All and Flagged were the same list and the
       switch looked broken. It says what it would say instead. */
    const divides = flagged.length > 0 && flagged.length < t.rows.length;

    return el("div", {}, [
      heading("Markets", "Choose a market to enter its content."),
      gap(2),
      el("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:12px" }, [
        divides
          ? el("div", { class: "sg" }, [
              el("button", { class: state.filter === "all" ? "on" : "", type: "button",
                text: `All ${t.rows.length}`, onclick: () => { state.filter = "all"; App.repaint(); } }),
              el("button", { class: state.filter === "flagged" ? "on" : "", type: "button",
                text: `Flagged ${flagged.length}`,
                onclick: () => { state.filter = "flagged"; App.repaint(); } })
            ])
          : el("span", { class: "m", text: flagged.length
              ? `All ${t.rows.length} need something`
              : `${t.rows.length} market${t.rows.length === 1 ? "" : "s"}, nothing flagged` }),
        /* Straight to the chooser, not to Localise's Done screen,
           which lists the markets that exist and offers no way to add
           one. */
        button("+ Market", { small: true,
          onclick: () => { Localise.addMarkets(); App.goToStep("localise"); } })
      ]),
      gap(2),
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
      el("span", { class: "m", text: "Read-only" })
    ]);
  }

  function marketRow(row) {
    const inherited = row.cells.filter((c) => c.from);
    /* Text typed into a market and not yet applied follows you back to
       the list, rather than waiting silently to be lost. */
    const waiting = draftsFor(row.market).filter((d) => {
      const cell = row.cells.find((c) => c.variable === d.variable);
      return cell && d.text !== cell.text;
    }).length;
    const note_ = waiting
      ? `${waiting} not applied`
      : (row.missing
          ? `${row.missing} missing`
          : (inherited.length ? `Text = ${inherited[0].from}` : ""));

    return el("button", { class: "r", type: "button", onclick: () => openMarket(row.market) }, [
      el("span", { class: `sq ${isFlagged(row) || waiting ? "warn" : "ok"}` }),
      el("span", { class: "label" }, [
        el("span", { class: "mn", style: "font-weight:600;margin-right:10px", text: row.market }),
        marketName(row.market)
      ]),
      el("span", { class: `m${row.missing || waiting ? " c" : ""}`, text: note_ }),
      chevronRight()
    ]);
  }

  function isFlagged(row) {
    return row.missing > 0;
  }

  function chevronRight() {
    return svg(10, 10, '<path d="M3.5 2l3 3-3 3"/>', { stroke: true, colour: "var(--ink-3)" });
  }

  function openMarket(market) {
    state.market = market;
    state.message = null;
    shut();
    App.repaint();
  }

  /* ---------- one market ---------- */

  function oneMarket() {
    const row = state.table.rows.find((r) => r.market === state.market);
    if (!row) { state.market = null; return marketList(); }

    const inheritFrom = row.cells.find((c) => c.from);
    const others = state.table.rows.filter((r) => r.market !== row.market).map((r) => r.market);

    return el("div", {}, [
      el("button", { class: "back", type: "button",
        onclick: () => { state.market = null; shut(); App.repaint(); } },
        ["‹ Markets"]),
      el("h2", { class: "t", text: `${row.market} · ${marketName(row.market)}` }),
      state.message ? gap(2) : null,
      state.message ? el("div", { class: `msg ${state.good ? "ok" : "bad"}` }, [state.message]) : null,

      /* Text can come from another market. Footage and logo stay its
         own. This was a segmented control of the first two other
         markets, which is no help when the one you want is the third,
         and it never said what it meant. */
      others.length ? gap(3) : null,
      others.length ? sharedWords(row, others, inheritFrom) : null,

      ...fields(row),
      gap(3),
      note("Nothing is written into the comps until you press Apply. Enter applies the field you are in; Shift+Enter adds a line break.")
    ]);
  }

  /* Whose words this market uses. Austria writes nothing and reads
     Germany's; Mexico and Spain are two markets with one language and
     two sets of words. The footage and the logo stay the market's own
     either way, which is the part worth saying out loud. */
  function sharedWords(row, others, inheritFrom) {
    const from = inheritFrom ? inheritFrom.from : null;
    const choosing = state.sharing === row.market;

    return el("div", {}, [
      el("div", { class: "r", style: "padding-top:0" }, [
        el("span", { class: "label", text: "Words" }),
        el("span", { class: "m", text: from ? `the same as ${from}` : "its own" }),
        button(choosing ? "Close" : "Change", { small: true,
          onclick: () => { state.sharing = choosing ? null : row.market; App.repaint(); } })
      ]),
      choosing
        ? el("div", { class: "versions" }, [
            note("A market can read another's words instead of having its own — Austria reads Germany's German — and still keeps its own footage and logo. Change the other market's text and this one changes with it."),
            gap(2),
            el("button", {
              class: `r vr${from ? "" : " on"}`, type: "button",
              onclick: () => { state.sharing = null; setOwn(row); }
            }, [
              UI.sq(from ? "todo" : "ok"),
              el("span", { class: "label", text: "Its own words" }),
              el("span", { class: "m", text: "typed here" })
            ]),
            ...others.map((m) => el("button", {
              class: `r vr${from === m ? " on" : ""}`, type: "button",
              onclick: () => { state.sharing = null; setInherit(row, m); }
            }, [
              UI.sq(from === m ? "ok" : "todo"),
              el("span", { class: "label", text: `The same as ${m}` }),
              el("span", { class: "m", text: marketName(m) })
            ]))
          ])
        : null
    ]);
  }

  function textField(row, cell) {
    const inherited = !!cell.from;
    const draft = draftOf(row.market, cell);
    const edited = draft !== null && draft !== cell.text;
    const area = el("textarea", {
      /* serif, because this is the customer's own words rather than
         data about them - the design system's rule, and the board sets
         it on every one of these fields */
      class: `in v sf${inherited ? " inherited" : ""}${edited ? " edited" : ""}`,
      rows: "1",
      readonly: inherited || undefined,
      "aria-label": cell.variable,
      "data-keep-focus": `content:${cell.variable}`,
      /* Typing is kept here and written on Apply, so a half-finished
         line is not an edit to the project. */
      oninput: (e) => {
        state.drafts[keyOf(row.market, cell.variable)] = e.target.value;
        e.target.style.height = "auto";
        e.target.style.height = `${e.target.scrollHeight}px`;
        App.repaint();
      },
      onkeydown: (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          if (!inherited) applyOne(row, cell);
        }
      }
    });
    area.value = draft !== null ? draft : cell.text;
    queueMicrotask(() => { area.style.height = "auto"; area.style.height = `${area.scrollHeight}px`; });

    return el("div", { class: "field" }, [
      el("div", { class: "field-head" }, [
        el("span", { class: "nm", text: cell.variable }),
        el("span", { class: "tg", text: cell.type }),
        edited
          ? el("span", { class: "state c" }, [el("span", { class: "sq warn" }), "Not applied"])
          : (!cell.text && !inherited
              ? el("span", { class: "state c" }, [el("span", { class: "sq warn" }), "Missing"])
              : (inherited ? el("span", { class: "state", text: `= ${cell.from}` }) : null)),
        /* How hard the text had to shrink to fit. It stays on screen
           rather than appearing only just after an edit: a person coming
           back to this market needs to see it too. */
        cell.scaledTo
          ? el("span", { class: "state c" },
               [el("span", { class: "sq warn" }), `Scaled to ${cell.scaledTo}%`])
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
    await reload();
  }

  /* Footage and logo take a file: the name, what it is, and the one
     button that changes it. D-09 draws the thumbnail, the filename in
     mono and Replace on the right. */
  function fileField(row, cell) {
    const has = !!cell.file;
    const linking = state.link && state.link.variable === cell.variable;
    const options = cell.options || [];
    const picking = state.options && state.options.variable === cell.variable;
    const inProject = state.inProject && state.inProject.variable === cell.variable;

    return el("div", { class: state.highlight === cell.variable ? "sent-to" : "" }, [
      el("div", { class: "file-row" }, [
        el("div", { class: `th${has ? "" : " no"}` }),
        el("div", { class: "what" }, [
          el("div", { class: "field-head", style: "margin:0" }, [
            el("span", { class: "nm", text: cell.variable }),
            el("span", { class: "tg", text: cell.type }),
            !has
              ? el("span", { class: "state c" }, [el("span", { class: "sq warn" }), "No file"])
              : (cell.enlargedTo
                  ? el("span", { class: `state${cell.enlargedTo > 120 ? " c" : ""}` },
                       [cell.enlargedTo > 120 ? el("span", { class: "sq warn" }) : null,
                        `Enlarged to ${cell.enlargedTo}%`])
                  : null)
          ]),
          el("span", { class: "mn", text: has ? baseName(cell.file) : "No file yet" })
        ]),
      ]),
      /* Where a file comes from, as a segmented control: three ways
         to do one thing, one of which is open at a time. They were
         three borderless buttons and read as a line of prose. */
      el("div", { class: "ways" }, [
        wayButton("Swap from project", inProject, () => openFromProject(row, cell)),
        wayButton("Upload asset", false, () => pickFile(row, cell)),
        /* Assets arrive as links as often as they arrive as files, and
           saving one to the desktop first was a step nobody needed. */
        Bridge.canFetchLinks()
          ? wayButton("Download asset", linking, () => {
              state.link = linking ? null : { variable: cell.variable, url: "", error: null };
              App.repaint();
            })
          : null
      ]),
      /* The versions already given to this variable, and the way back
         to none. Not part of the three: these are about the file that
         is here, not about where the next one comes from. */
      options.length || has
        ? el("div", { class: "chips asset-more" }, [
            options.length
              ? button(`Versions ${options.length}`, {
                  small: true,
                  onclick: () => {
                    state.options = picking ? null : { variable: cell.variable, market: row.market };
                    App.repaint();
                  }
                })
              : null,
            has
              ? button(state.clearing === cell.variable ? "Clearing…" : "Clear", {
                  small: true,
                  disabled: state.clearing === cell.variable,
                  onclick: () => clearFile(row, cell)
                })
              : null
          ])
        : null,
      linking ? linkForm(row, cell) : null,
      inProject ? projectList(row, cell) : null,
      /* The versions themselves, under the file they replace. */
      picking ? versions(row, cell, options) : (options.length ? inUse(cell, options) : null)
    ]);
  }

  /* One of three, and the open one is filled in. */
  function wayButton(text, on, onclick) {
    return el("button", {
      class: `way${on ? " on" : ""}`,
      type: "button",
      "aria-pressed": on ? "true" : "false",
      onclick
    }, [text]);
  }

  /* Back to the file the master uses. Nothing in Content could undo a
     file before: the only way back was to set another one. */
  async function clearFile(row, cell) {
    state.clearing = cell.variable;
    shut();
    App.repaint();

    const answer = await Bridge.call("setFile", { market: row.market, variable: cell.variable });
    state.clearing = null;
    if (!answer.ok) { state.message = answer.error; state.good = false; App.repaint(); return; }
    state.message = `${cell.variable} is back to the master's file in ${row.market}.`;
    state.good = true;
    await reload();
  }

  /* ---------- footage already in the project ---------- */

  async function openFromProject(row, cell) {
    if (state.inProject && state.inProject.variable === cell.variable) {
      state.inProject = null;
      App.repaint();
      return;
    }
    state.inProject = { variable: cell.variable, footage: null, search: "", open: {} };
    App.repaint();

    const answer = await Bridge.call("projectFootage");
    if (!answer.ok) { state.inProject = null; state.message = answer.error; state.good = false; App.repaint(); return; }
    state.inProject.footage = answer.data.footage;
    App.repaint();
  }

  /* The project's own folders, as a tree that opens in place. It was
     a drill-down with a crumb trail, which answers "where am I" but
     not "what else is there": opening one folder shut the one before
     it, and the way back up was a small line of text nobody read as a
     control. Everything is one list now, with a triangle per folder.
     Searching flattens it, because then the path is the thing not
     known. */
  function projectList(row, cell) {
    const p = state.inProject;
    if (!p.footage) return el("div", { class: "versions" }, [note("Reading the project…")]);

    const q = p.search.trim().toLowerCase();
    const searching = !!q;
    const found = p.footage.filter((f) => `${f.name} ${f.folder}`.toLowerCase().includes(q));

    return el("div", { class: "versions" }, [
      el("div", { class: "field-head", style: "margin:0 0 10px" }, [
        el("span", { class: "nm", text: "In the project" }),
        el("span", { class: "state", text: `${p.footage.length} footage item${p.footage.length === 1 ? "" : "s"}` })
      ]),
      p.footage.length > 8
        ? el("input", {
            class: "in v", type: "search", placeholder: "Search every folder", value: p.search,
            "aria-label": "Search the project's footage",
            "data-keep-focus": "project:search",
            oninput: (e) => { p.search = e.target.value; App.repaint(); }
          })
        : null,
      p.footage.length > 8 ? gap() : null,
      !p.footage.length
        ? note("No footage in this project yet. Upload one or paste a link instead.")
        : null,
      searching && !found.length
        ? note(`Nothing matches “${p.search.trim()}”.`)
        : null,
      searching
        ? el("div", {}, found.slice(0, 60).map((f) => itemRow(row, cell, f, 0, true)))
        : el("div", {}, branch(row, cell, p, "", 0)),
      searching && found.length > 60
        ? note(`${found.length - 60} more. Narrow the search down.`)
        : null,
      gap(2),
      el("div", { class: "chips" }, [
        button("Done", { small: true,
          onclick: () => { state.inProject = null; App.repaint(); } })
      ]),
      gap(2),
      note("Used where it stands, not imported again: it is already in this project.")
    ]);
  }

  /* One folder's rows: the folders inside it, each able to open, then
     the footage that sits in it. */
  function branch(row, cell, p, at, depth) {
    const out = [];
    for (const f of foldersUnder(p.footage, at)) {
      const path = at ? `${at}/${f.name}` : f.name;
      const open = !!p.open[path];
      out.push(el("button", {
        class: "r vr folder", type: "button",
        "aria-expanded": open ? "true" : "false",
        onclick: () => { p.open[path] = !open; App.repaint(); }
      }, [
        el("span", { class: `fold${open ? " open" : ""}`, style: `margin-left:${depth * 14}px` }, [chevron()]),
        folderIcon(),
        el("span", { class: "label", text: f.name }),
        el("span", { class: "m", text: `${f.count}` })
      ]));
      if (open) out.push(...branch(row, cell, p, path, depth + 1));
    }
    for (const f of p.footage.filter((x) => x.folder === at)) {
      out.push(itemRow(row, cell, f, depth, false));
    }
    return out;
  }

  function itemRow(row, cell, f, depth, searching) {
    const mine = f.path === cell.file;
    return el("button", {
      class: `r vr${mine ? " on" : ""}`,
      type: "button",
      disabled: f.missing,
      onclick: () => takeFromProject(row, cell, f)
    }, [
      el("span", { style: `margin-left:${depth * 14 + (searching ? 0 : 14)}px` }, [
        UI.sq(f.missing ? "warn" : (mine ? "ok" : "todo"))
      ]),
      el("span", { class: "label", text: f.name }),
      el("span", { class: "m", text: f.missing ? "file missing" : (searching ? f.folder : "") })
    ]);
  }

  /* The folders directly under `at`, with how much footage is in each,
     counting what is deeper down - a folder that says 0 would be a
     folder nobody opens. */
  function foldersUnder(footage, at) {
    const prefix = at ? `${at}/` : "";
    const count = {};
    for (const f of footage) {
      if (!f.folder || (at && !f.folder.startsWith(prefix))) continue;
      const rest = at ? f.folder.slice(prefix.length) : f.folder;
      if (!rest) continue;
      const head = rest.split("/")[0];
      count[head] = (count[head] || 0) + 1;
    }
    return Object.keys(count).sort((a, b) => a.toLowerCase() < b.toLowerCase() ? -1 : 1)
      .map((name) => ({ name, count: count[name] }));
  }

  function chevron() {
    return UI.svg(9, 9, '<path d="M2 1.5 L6.5 4.5 L2 7.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>');
  }

  function folderIcon() {
    return UI.svg(13, 11,
      '<path d="M1 9.5v-8h3.6l1.2 1.6H12v6.4z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>');
  }

  async function takeFromProject(row, cell, f) {
    state.inProject = null;
    state.busy = cell.variable;
    App.repaint();

    const answer = await Bridge.call("setFile", { market: row.market, variable: cell.variable, id: f.id });
    state.busy = null;
    if (!answer.ok) { state.message = answer.error; state.good = false; App.repaint(); return; }
    state.good = true;
    state.message = `${f.name} is in ${row.market}'s comps.`;
    await reload();
  }

  /* A background that comes in ten versions is one variable with ten
     options, not ten variables. Every file given to a market joins the
     list, so the list builds itself out of use and nobody has to set
     one up first; a market then picks from it rather than finding the
     same file on disk again.

     What is stored is the path, not an imported item: every market
     imports into its own Assets folder, because removing a market takes
     that folder with it. */
  function versions(row, cell, options) {
    const renaming = state.renameOption;

    return el("div", { class: "versions" }, [
      el("div", { class: "field-head", style: "margin:0 0 10px" }, [
        el("span", { class: "nm", text: "Versions" }),
        el("span", { class: "state", text: `${options.length} for ${cell.variable}` })
      ]),
      el("div", {}, options.map((o) => {
        const here = o.path === cell.file;
        const elsewhere = o.usedBy.filter((m) => m !== row.market);
        if (renaming && renaming.path === o.path) return renameOptionForm(cell, o);
        return el("div", { class: `r vr${here ? " on" : ""}` }, [
          el("button", {
            class: "take",
            type: "button",
            "aria-label": `Use ${o.name} for ${row.market}`,
            onclick: () => { if (!here) place(row, cell, o.path); }
          }, [
            UI.sq(here ? "ok" : "todo"),
            el("span", { class: "label", text: o.name }),
            /* where else this one is, so a person can see at a glance
               which version each market got */
            el("span", { class: "m", text: elsewhere.length ? elsewhere.join(" ") : "" })
          ]),
          el("button", {
            class: "dots",
            type: "button",
            "aria-label": `Menu for the version ${o.name}`,
            onclick: (e) => { e.stopPropagation(); openOptionMenu(cell, o, e.currentTarget); }
          }, [dotsIcon()])
        ]);
      })),
      gap(2),
      el("div", { class: "chips" }, [
        button("Add files…", { small: true, onclick: () => addOptions(cell) }),
        button("Done", { small: true, kind: "gh", onclick: () => { state.options = null; App.repaint(); } })
      ]),
      gap(2),
      note("Every file given to a market is kept here. Picking one puts it in this market's comps; the others are left alone.")
    ]);
  }

  /* With the list shut, the one line worth keeping on screen: which
     version this market is on. */
  function inUse(cell, options) {
    const mine = options.find((o) => o.path === cell.file);
    if (!mine) return null;
    return el("div", { class: "under", text: `Version: ${mine.name}` });
  }

  function renameOptionForm(cell, o) {
    const r = state.renameOption;
    const input = el("input", {
      class: "in v", type: "text", value: r.to, "aria-label": "Version name",
      "data-keep-focus": `option:${o.path}`,
      oninput: (e) => { r.to = e.target.value; },
      onkeydown: (e) => {
        if (e.key === "Enter") doRenameOption(cell);
        if (e.key === "Escape") { state.renameOption = null; App.repaint(); }
      }
    });
    queueMicrotask(() => { input.focus(); input.select(); });
    return el("div", { class: "pair", style: "margin-bottom:6px" }, [
      input,
      button("Rename", { small: true, onclick: () => doRenameOption(cell) }),
      button("Cancel", { small: true, kind: "gh",
        onclick: () => { state.renameOption = null; App.repaint(); } })
    ]);
  }

  function openOptionMenu(cell, o, anchor) {
    closeMenu();
    const box = anchor.getBoundingClientRect();
    const menu = el("div", {
      class: "mnu",
      style: `top:${box.bottom + 6}px; right:${window.innerWidth - box.right}px`
    }, [
      el("button", { class: "it", type: "button", text: "Rename…",
        onclick: () => {
          closeMenu();
          state.renameOption = { path: o.path, to: o.name };
          App.repaint();
        } }),
      el("button", { class: "it danger", type: "button", text: "Take off the list",
        onclick: () => { closeMenu(); forgetOption(cell, o); } })
    ]);
    const scrim = el("button", { class: "mnu-scrim", type: "button", "aria-label": "Close menu", onclick: closeMenu });
    document.body.append(scrim, menu);
    state.menu = { menu, scrim };
  }

  function closeMenu() {
    if (!state.menu) return;
    state.menu.menu.remove();
    state.menu.scrim.remove();
    state.menu = null;
  }

  async function addOptions(cell) {
    const picked = await Bridge.chooseFiles({
      title: `Choose files for ${cell.variable}`,
      types: cell.type === "Logo" ? ["png", "ai", "eps", "psd", "svg"] : [],
      hint: { variable: cell.variable, type: cell.type }
    });
    if (picked.cancelled) return;
    if (!picked.ok) { state.error = picked.error; App.repaint(); return; }

    const answer = await Bridge.call("addOptions", { variable: cell.variable, paths: picked.paths });
    if (!answer.ok) { state.message = answer.error; state.good = false; App.repaint(); return; }
    const n = answer.data.added;
    state.good = true;
    state.message = n
      ? `${n} version${n === 1 ? "" : "s"} added to ${cell.variable}. Nothing is in the comps until one is picked.`
      : `${cell.variable} already had ${picked.paths.length === 1 ? "that file" : "those files"}.`;
    await reload();
  }

  async function doRenameOption(cell) {
    const r = state.renameOption;
    const answer = await Bridge.call("renameOption", { variable: cell.variable, path: r.path, name: r.to });
    if (!answer.ok) { state.message = answer.error; state.good = false; App.repaint(); return; }
    state.renameOption = null;
    await reload();
  }

  async function forgetOption(cell, o) {
    const answer = await Bridge.call("forgetOption", { variable: cell.variable, path: o.path });
    if (!answer.ok) { state.message = answer.error; state.good = false; App.repaint(); return; }
    const still = answer.data.stillUsedBy;
    state.good = true;
    /* Taking it off the list changes no comp, and saying so is the
       whole point: the file is already in the project. */
    state.message = still.length
      ? `${o.name} is off the list. No comp changed — ${still.join(", ")} still ${still.length === 1 ? "uses" : "use"} that file.`
      : `${o.name} is off the list. No comp changed.`;
    await reload();
  }

  function dotsIcon() {
    return UI.svg(14, 4,
      '<circle cx="2" cy="2" r="1.3" fill="currentColor"/><circle cx="7" cy="2" r="1.3" fill="currentColor"/>' +
      '<circle cx="12" cy="2" r="1.3" fill="currentColor"/>');
  }

  /* Paste a link, fetch it beside the project, place it. */
  function linkForm(row, cell) {
    const l = state.link;
    const field = el("input", {
      class: "in v", type: "text", value: l.url,
      placeholder: "https://…",
      "aria-label": `Link for ${cell.variable}`,
      "data-keep-focus": `link:${cell.variable}`,
      /* repainted as it is typed, so Fetch stops being grey the moment
         there is something to fetch; the cursor is kept by the shell */
      oninput: (e) => { l.url = e.target.value; App.repaint(); },
      onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); fetchFile(row, cell); } }
    });
    queueMicrotask(() => { if (document.activeElement !== field) field.focus(); });

    return el("div", { style: "margin-top:10px" }, [
      field,
      gap(),
      l.error ? problem(l.error) : null,
      l.error ? gap() : null,
      el("div", { class: "chips" }, [
        button(state.busy === "link" ? "Fetching…" : "Fetch and place", {
          kind: "pri", small: true, disabled: !l.url || !!state.busy,
          onclick: () => fetchFile(row, cell)
        }),
        button("Cancel", { small: true, onclick: () => { state.link = null; App.repaint(); } })
      ]),
      gap(),
      note("The file is saved in a Polyglot downloads folder beside the project, so the comps keep working tomorrow.")
    ]);
  }

  async function fetchFile(row, cell) {
    const l = state.link;
    l.error = null;
    state.busy = "link";
    App.repaint();

    const folder = await Bridge.call("downloadFolder");
    if (!folder.ok) {
      state.busy = null;
      l.error = folder.error;
      App.repaint();
      return;
    }

    const got = await Bridge.fetchLink(l.url.trim(), folder.data.path);
    state.busy = null;
    if (!got.ok) {
      l.error = got.error;
      App.repaint();
      return;
    }
    state.link = null;
    await place(row, cell, got.path);
  }

  function baseName(path) {
    return String(path).split("/").pop();
  }

  async function pickFile(row, cell) {
    const picked = await Bridge.chooseFile({
      title: `Choose a file for ${cell.variable}`,
      types: cell.type === "Logo" ? ["png", "ai", "eps", "psd", "svg"] : [],
      hint: { market: row.market, variable: cell.variable, type: cell.type }
    });
    if (picked.cancelled) {
      return;
    }
    if (!picked.ok) {
      state.error = picked.error;
      App.repaint();
      return;
    }

    await place(row, cell, picked.path);
  }

  /* One file into the comps, however it was found: chosen on disk or
     fetched from a link. */
  async function place(row, cell, path) {
    state.busy = "file";
    App.repaint();
    const answer = await Bridge.call("setFile", {
      market: row.market, variable: cell.variable, path
    });
    state.busy = null;

    if (!answer.ok) {
      state.error = answer.error;
    } else {
      state.error = null;
      /* the enlargement, and a transform the designer animated, are
         the two things worth saying out loud */
      const big = answer.data.enlarged || [];
      const animated = answer.data.animated || [];
      const said = [];
      if (big.length) {
        said.push(`Enlarged past its own size in ${big.length} comp${big.length === 1 ? "" : "s"}: ` +
          big.map((e) => `${e.comp} ${e.percent}%`).join(", ") + ".");
      }
      if (animated.length) {
        said.push(`The file is in, but ${animated.length === 1 ? "one layer has" : `${animated.length} layers have`} ` +
          "keyframes on the transform, so Polyglot left the size and position alone: " +
          animated.map((a) => `${a.layer} in ${a.comp}`).join(", ") + ".");
      }
      state.good = false;
      state.message = said.length ? said.join(" ") : null;
      await reload();
    }
    App.repaint();
  }

  /* ---------- writing ----------

     Writing is a step of its own now. Everything typed is held until
     Apply, so entering five markets' worth of copy is five writes to
     the project rather than one per field left. */

  function applyOne(row, cell) {
    return applyDrafts(row, draftsFor(row.market).filter((d) => d.variable === cell.variable));
  }

  function applyAll(row) {
    return applyDrafts(row, draftsFor(row.market));
  }

  async function applyDrafts(row, drafts) {
    if (!drafts.length) return;

    state.busy = true;
    App.repaint();

    const scaled = [];
    for (const draft of drafts) {
      const answer = await Bridge.call("setContent", {
        market: row.market, variable: draft.variable, text: draft.text
      });
      if (!answer.ok) {
        state.busy = null;
        state.message = answer.error;
        state.good = false;
        App.repaint();
        return;
      }
      delete state.drafts[draft.key];
      for (const s of answer.data.scaled || []) scaled.push(s);
    }
    state.busy = null;

    const n = drafts.length;
    state.good = true;
    state.message = scaled.length
      ? `Written. ${scaledSays(scaled)}.`
      : `Written into the comps: ${n === 1 ? drafts[0].variable : `${n} fields`}.`;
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
    await reload();
  }

  async function setOwn(row) {
    for (const cell of row.cells) {
      if (cell.type !== "Text" || !cell.from) continue;
      const answer = await Bridge.call("setContent", { market: row.market, variable: cell.variable, text: cell.text });
      if (!answer.ok) { state.message = answer.error; state.good = false; App.repaint(); return; }
    }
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
    if (!state.table || !state.table.rows.length) return { status: null, actions: [] };

    if (state.market) {
      const at = state.table.rows.findIndex((r) => r.market === state.market);
      const rows = state.table.rows;
      const row = rows[at];
      const waiting = draftsFor(state.market)
        .filter((d) => {
          const cell = row.cells.find((c) => c.variable === d.variable);
          return cell && d.text !== cell.text;
        });

      return {
        status: waiting.length
          ? { state: "warn", text: `${waiting.length} not applied` }
          : { state: "ink", text: `${at + 1} of ${rows.length}` },
        actions: [
          button("Previous", { small: true, disabled: at === 0,
            onclick: () => openMarket(rows[at - 1].market) }),
          button("Next market", { small: true, disabled: at === rows.length - 1,
            onclick: () => openMarket(rows[at + 1].market) }),
          /* Only where there is stored text to write, which is also the
             only time the comps and the store can disagree. */
          row.cells.some((c) => c.type === "Text" && c.set && c.text && !c.from)
            ? button("Write again", { small: true, kind: "gh", disabled: !!state.busy,
                title: "Write this market's text into the comps again",
                onclick: () => writeAgain(row) })
            : null,
          /* The write, as its own act. Nothing reaches After Effects
             until this is pressed. */
          button(state.busy ? "Applying…" : `Apply ${waiting.length || ""}`.trim(), {
            kind: "pri",
            disabled: !waiting.length || !!state.busy,
            onclick: () => applyAll(row)
          })
        ]
      };
    }

    const flagged = state.table.marketsWithGaps;
    return {
      status: {
        state: flagged ? "warn" : "ok",
        text: flagged ? `${flagged} market${flagged === 1 ? "" : "s"} flagged` : "Every market filled in"
      },
      actions: [button("Next: Check", { kind: "pri", arrow: true, onclick: () => App.goToTab("check") })]
    };
  }

  return { load, render, footer, onEnter, openAt, title: "Content" };
})();
