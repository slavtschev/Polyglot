/*
    localise.js  -  Setup step 5.

    Three states, as board D-06 draws them: choose the markets, watch the
    comps being made, and see what was made.

    The grid is the same in all three - markets across, outputs down, one
    square per comp - so it is learned once and then means the plan, the
    progress and the failures.

    One market per host call, because Spike 3a found that an undo group
    cannot span calls: live progress and a working Cancel are only
    possible if the work is chunked, and chunking means Edit > Undo
    reverts one market rather than all of them. So reverting is offered
    here as an action instead, and the step says so.
*/

const Localise = (() => {

  const { el, label, button, search, note, heading, hr, gap, problem, clear, append } = UI;

  let state = {
    phase: "choose",        /* choose | running | done */
    markets: null,          /* the catalogue */
    groups: null,
    chosen: new Set(),
    query: "",
    plan: null,
    existing: null,         /* what is already localised */
    progress: null,         /* {done, total, market, comp, failed:[]} */
    adding: null,           /* {code, name, error} while adding a market */
    cancel: false,
    rebuild: null,          /* the markets asked about, before it is done */
    rebuilt: null,          /* what came of it, in words */
    error: null
  };

  async function load() {
    const existing = await Bridge.call("localisedState");

    /* Markets.ready() has already run in the shell; this is the list as
       it stands now, the project's own markets included. */
    if (Markets.loaded()) {
      state.markets = Markets.all();
      state.groups = Markets.groups();
    } else {
      state.error = "Polyglot could not read its list of markets (config/markets.json).";
    }
    state.existing = existing.ok ? existing.data : null;
    state.error = existing.ok ? null : existing.error;

    /* Ticked = what the project has, not what it was once asked for.
       A market whose comps were deleted by hand is not localised any
       more, and leaving it ticked made Polyglot look like it was
       remembering something the project had stopped saying - it would
       also quietly make the comps again on the next Create. It is
       listed below as gone, where it can be made again or forgotten. */
    const chosen = state.existing ? state.existing.markets : [];
    if (chosen.length) {
      state.chosen = new Set(chosen);
      /* A project where everything asked for exists opens on Done -
         unless somebody came here to add a market, in which case Done
         is the one screen that cannot help them. */
      if (state.phase === "choose" && state.existing.complete && !wantChooser) {
        state.phase = "done";
      }
    }
    wantChooser = false;
    /* Done is a claim about the project, so it has to be given up when
       the project stops backing it: comps deleted by hand put the step
       back to the chooser, where the missing markets can be seen and
       made again. */
    if (state.phase === "done" && state.existing && !state.existing.complete) {
      state.phase = "choose";
    }
    await refreshPlan();
  }

  async function refreshPlan() {
    if (!state.chosen.size) { state.plan = null; return; }
    const answer = await Bridge.call("localisePlan", { markets: [...state.chosen] });
    state.plan = answer.ok ? answer.data : null;
    if (!answer.ok) state.error = answer.error;
  }

  /* Set by whoever sends a person here to add a market - Content's
     "+ Market" - and spent by the next load. Without it they land on
     Done, which lists what exists and offers no way to add to it. */
  let wantChooser = false;

  function addMarkets() {
    wantChooser = true;
  }

  function onEnter() {
    if (state.phase === "running") return;
    state.phase = "choose";
    state.adding = null;
    state.rebuild = null;
    state.rebuilt = null;
  }

  /* ---------- render ---------- */

  function render(body) {
    clear(body);
    if (state.phase === "running") { body.appendChild(running()); return; }
    if (state.phase === "done") { body.appendChild(done()); return; }
    body.appendChild(choose());
  }

  function choose() {
    if (!state.markets) {
      return el("div", {}, [
        heading("Choose the markets", "Search for a country or language, or add a group."),
        gap(2),
        state.error ? problem(state.error) : note("Reading the project…")
      ]);
    }

    /* The project's own first: they were added to be used, and under
       the whole catalogue they were a long scroll away. */
    const shown = state.markets.filter((m) => Markets.matches(m, state.query))
      .sort((a, b) => (b.own ? 1 : 0) - (a.own ? 1 : 0));

    return el("div", {}, [
      heading("Choose the markets", "Search for a country or language, or add a group."),
      gap(2),
      search("Country or language", (e) => { state.query = e.target.value; App.repaint(); }, state.query),
      gap(2),
      el("div", { class: "chips" }, [
        el("span", { class: "l", style: "margin-right:4px", text: "Groups" }),
        ...Object.keys(state.groups).map((g) =>
          button(g, { small: true, onclick: () => addGroup(g) }))
      ]),
      chosenStrip(),
      gap(2),
      shown.length
        ? el("div", {}, shown.map(marketRow))
        : note("No market matches that."),
      gap(2),
      /* A market the catalogue does not have. Offered under the list
         rather than above it, because it is the answer to a search that
         found nothing, and the form opens with the search text already
         in it. */
      state.adding ? addForm() : el("div", { class: "chips" }, [
        button("+ Add a market", { small: true, kind: "gh", onclick: openAdd }),
        ...ownChips()
      ]),
      /* Markets already made stay reachable from here: to rebuild them
         from the master, or to remove them. */
      /* Shown whenever the store holds a market, not only when comps
         exist: a market whose comps are gone is exactly the one a person
         needs to see and act on. */
      knownMarkets() ? hr() : null,
      knownMarkets() ? localisedSection() : null,
      /* Last, and held at the bottom edge: what ticking a market adds up
         to is read while ticking it, not at the end of the list. */
      state.plan && state.plan.comps ? planBox() : null
    ]);
  }

  /* ---------- a market of the project's own ---------- */

  function openAdd() {
    /* "CL" typed into the search means the code; "Chile" means the name.
       Either way it is what the person was looking for, so it starts the
       form off rather than making them type it twice. */
    const typed = state.query.trim();
    const looksLikeCode = /^[A-Za-z0-9_-]{1,12}$/.test(typed) && typed === typed.toUpperCase();
    state.adding = {
      code: looksLikeCode ? typed : "",
      name: looksLikeCode ? "" : typed,
      error: null
    };
    App.repaint();
  }

  /* The project's own markets, with the way to take one back out. The
     rows are buttons, so the × cannot live inside one. */
  function ownChips() {
    const own = (state.markets || []).filter((m) => m.own);
    if (!own.length) return [];
    return [
      el("span", { class: "l", style: "margin:0 2px 0 8px", text: "This project" }),
      ...own.map((m) => button(`${m.code} ×`, {
        small: true, kind: "gh",
        title: `Forget ${m.name}`,
        onclick: () => forgetOwn(m.code)
      }))
    ];
  }

  async function forgetOwn(code) {
    const answer = await Markets.forget(code);
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    state.markets = Markets.all();
    state.chosen.delete(code);
    state.error = null;
    await refreshPlan();
    App.repaint();
  }

  function addForm() {
    const d = state.adding;
    const why = Markets.whyNot(d.code, d.name);

    const code = el("input", {
      class: "in v mn", type: "text", placeholder: "Code", value: d.code,
      "aria-label": "Market code", maxlength: "12",
      "data-keep-focus": "market:code",
      oninput: (e) => { d.code = e.target.value; d.error = null; App.repaint(); }
    });
    const name = el("input", {
      class: "in v", type: "text", placeholder: "Name", value: d.name,
      "aria-label": "Market name",
      "data-keep-focus": "market:name",
      oninput: (e) => { d.name = e.target.value; d.error = null; App.repaint(); },
      onkeydown: (e) => { if (e.key === "Enter" && !why) doAdd(); }
    });

    return el("div", { class: "bx" }, [
      label("Add a market"),
      gap(),
      el("div", { style: "display:flex;gap:8px" }, [
        el("div", { style: "width:92px;flex:none" }, [code]),
        el("div", { style: "flex:1" }, [name])
      ]),
      gap(2),
      note("The code becomes part of every comp name, so keep it short: NORD, QC. The name is only ever read in the panel. It is saved in this project, not in Polyglot, so it travels with the file."),
      d.error ? gap(2) : null,
      d.error ? problem(d.error) : null,
      gap(2),
      el("div", { class: "chips" }, [
        button("Add", { small: true, disabled: !!why, onclick: doAdd }),
        button("Cancel", { small: true, kind: "gh", onclick: () => { state.adding = null; App.repaint(); } }),
        /* The reason the button is off, where the button is, rather than
           as a problem for something the person has not done yet. */
        why && (d.code || d.name) ? el("span", { class: "m", text: why }) : null
      ])
    ]);
  }

  async function doAdd() {
    const d = state.adding;
    const answer = await Markets.add(d.code, d.name);
    if (!answer.ok) { d.error = answer.error; App.repaint(); return; }

    const code = d.code.trim();
    state.markets = Markets.all();
    state.adding = null;
    state.query = "";
    /* Someone who adds a market wants it, so it arrives ticked. */
    state.chosen.add(code);
    await refreshPlan();
    App.repaint();
  }

  /* What is ticked, in one place, with the way to untick it. A group
     adds a dozen markets at once and the list is long: without this,
     taking one back out means finding its row again. */
  function chosenStrip() {
    const localised = new Set(state.existing ? state.existing.markets : []);
    const pending = [...state.chosen].filter((code) => !localised.has(code)).sort();
    if (!pending.length) return null;

    return el("div", {}, [
      gap(2),
      el("div", { class: "chips" }, [
        el("span", { class: "l", style: "margin-right:4px", text: `Chosen ${pending.length}` }),
        ...pending.map((code) =>
          button(`${code} ×`, { small: true, onclick: () => unchoose(code) })),
        pending.length > 1
          ? button("Clear all", { small: true, kind: "gh", onclick: () => unchoose(...pending) })
          : null
      ])
    ]);
  }

  /* The markets that exist in the project. Removing one is a real
     change to the project, so it is an action here rather than an
     untick: unticking a localised market would look like it undid
     something and would not have. */
  function localisedSection() {
    const e = state.existing;
    const rows = e.rows || [];
    const gone = rows.filter((r) => r.state === "gone");
    const partial = rows.filter((r) => r.state === "partial");

    return el("div", {}, [
      label("In the project"),
      gap(),
      rebuildNews(),
      note(`${already()} comp${already() === 1 ? "" : "s"}, counted in the project itself. Ticking a market that is already there creates nothing new.`),
      gap(2),
      ...rows.map((r, i) => marketState(r, i === rows.length - 1)),
      /* A market can only be missing comps because someone deleted them
         in After Effects, so say what Polyglot will and will not do
         about it rather than quietly putting the status right. */
      gone.length || partial.length ? gap(2) : null,
      gone.length
        ? note(`${gone.map((r) => r.market).join(", ")} ${gone.length === 1 ? "has" : "have"} no comps left in this project. The text entered for ${gone.length === 1 ? "it" : "them"} is still here — rebuild to make the comps again with it in them, or forget the market to drop it from the panel.`)
        : null,
      partial.length ? gap() : null,
      partial.length
        ? note(`${partial.map((r) => r.market).join(", ")} ${partial.length === 1 ? "is" : "are"} missing some comps. Creating again makes only the missing ones.`)
        : null,
      gap(2),
      el("div", { class: "chips" }, [
        rows.length > 1
          ? button("Rebuild them all…", { small: true, onclick: () => askRebuild(rows.map((r) => r.market)) })
          : null,
        e.markets.length > 1
          ? button("Remove them all", { small: true, kind: "gh", onclick: () => removeMarkets(e.markets.slice()) })
          : null,
        gone.length > 1
          ? button("Forget them all", { small: true, kind: "gh", onclick: () => forget(gone.map((r) => r.market)) })
          : null
      ])
    ]);
  }

  /* One market, and what the project says about it. */
  function marketState(r, last) {
    const mark = r.state === "ok" ? "ok" : (r.state === "partial" ? "warn" : "todo");
    const says = r.state === "ok"
      ? `${r.present} of ${r.of}`
      : (r.state === "partial" ? `${r.present} of ${r.of} — ${r.of - r.present} missing` : "no comps");

    return el("div", { class: `r${last ? " last" : ""}` }, [
      el("span", { class: `sq ${mark}` }),
      el("span", { class: "label" }, [
        el("span", { class: "mn", style: "font-weight:600;margin-right:10px", text: r.market }),
        nameOf(r.market)
      ]),
      el("span", { class: "m mn", style: "margin-right:10px", text: says }),
      button("Rebuild", { small: true, kind: "gh", title: "Make its comps again from the master", onclick: () => askRebuild([r.market]) }),
      r.state === "gone"
        ? button("Forget", { small: true, kind: "gh", onclick: () => forget([r.market]) })
        : button("Remove", { small: true, kind: "gh", onclick: () => removeMarkets([r.market]) })
    ]);
  }

  /* ---------- rebuilding from the master ---------- */

  function askRebuild(markets) {
    state.rebuild = markets;
    state.rebuilt = null;
    App.repaint();
    const box = document.querySelector("#body .rebuild");
    if (box) box.scrollIntoView({ block: "nearest" });
  }

  function listed(markets) {
    return markets.length > 6 ? `${markets.length} markets` : markets.join(", ");
  }

  /* The question, or what came of it. */
  function rebuildNews() {
    if (state.rebuilt) {
      return el("div", { class: `rebuild msg ${state.rebuilt.fine ? "ok" : "bad"}`, style: "margin-bottom:14px" }, [state.rebuilt.says]);
    }
    if (!state.rebuild) return null;
    return el("div", { class: "rebuild msg bad", style: "margin-bottom:14px" }, [
      el("div", {}, [
        el("b", { text: `Rebuild ${listed(state.rebuild)} from the master? ` }),
        "The comps are made again from the master as it is now, and the words, files, pre-comps and fonts are put back. Anything changed by hand inside the old comps is lost, and they leave the Render Queue."
      ]),
      el("div", { class: "chips", style: "margin-top:12px" }, [
        button("Rebuild", { small: true, onclick: () => rebuild(state.rebuild) }),
        button("Cancel", { small: true, kind: "gh", onclick: () => { state.rebuild = null; App.repaint(); } })
      ])
    ]);
  }

  async function rebuild(markets) {
    const outputs = (state.existing && state.existing.rows[0] ? state.existing.rows[0].of : 0);
    const back = state.phase;
    const cells = markets.map(() => new Array(outputs).fill("todo"));
    state.rebuild = null;
    state.phase = "running";
    state.cancel = false;
    state.progress = { again: true, done: 0, total: markets.length * outputs, markets, cells, where: "", failed: [] };

    const missing = [];
    const left = [];
    let made = 0;
    for (let i = 0; i < markets.length && !state.cancel; i++) {
      cells[i].fill("now");
      state.progress.where = `${markets[i]} · rebuilding`;
      App.repaint();
      await paint();
      const answer = await Bridge.call("rebuildMarket", { market: markets[i] });
      cells[i].fill(answer.ok ? "ok" : "bad");
      if (answer.ok) {
        made++;
        state.progress.done += outputs;
        for (const m of answer.data.missing) missing.push(`${m} (${markets[i]})`);
        left.push(...answer.data.left);
      } else {
        state.progress.failed.push(answer.error);
      }
      App.repaint();
      await paint();
    }

    const failed = state.progress.failed;
    const stopped = state.cancel && made + failed.length < markets.length;
    state.rebuilt = {
      fine: !failed.length && !missing.length && !left.length,
      says: [
        `${made} of ${markets.length} market${markets.length === 1 ? "" : "s"} rebuilt from the master.${stopped ? " The rest were not started." : ""}`,
        ...failed,
        missing.length ? `Not found, so the master's is used: ${missing.join(", ")}.` : "",
        left.length ? `Kept, because a comp of your own uses them and the master no longer has them: ${left.join(", ")}.` : "",
        made ? `Edit › Undo brings back one market at a time.` : ""
      ].filter(Boolean).join(" ")
    };
    Pics.forgetComps();
    state.phase = back;
    state.progress = null;
    await load();
    await App.recount();
    App.repaint();
  }

  /* Drops a market Polyglot has no comps for. Nothing in the project
     changes, so this is not an undo step and does not pretend to be. */
  async function forget(markets) {
    state.error = null;
    const answer = await Bridge.call("forgetMarkets", { markets });
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    for (const code of markets) state.chosen.delete(code);
    await load();
    await App.recount();
    App.repaint();
  }

  function nameOf(code) {
    return Markets.nameOf(code);
  }

  async function unchoose(...codes) {
    for (const code of codes) state.chosen.delete(code);
    await refreshPlan();
    App.repaint();
  }

  function knownMarkets() {
    return state.existing && state.existing.rows ? state.existing.rows.length : 0;
  }

  function already() {
    if (!state.existing || !state.existing.rows.length) return 0;
    return state.existing.rows.reduce((n, r) => n + r.present, 0);
  }

  let anchor = null;

  function marketRow(m) {
    const on = state.chosen.has(m.code);
    const already = state.existing && state.existing.markets.includes(m.code);
    return el("button", {
      class: "r", type: "button", "data-market": m.code,
      onclick: (e) => {
        if (e.shiftKey && anchor) {
          const order = [...document.querySelectorAll("#body [data-market]")].map((n) => n.dataset.market);
          for (const code of UI.between(order, anchor, m.code)) state.chosen.add(code);
        } else if (on) state.chosen.delete(m.code); else state.chosen.add(m.code);
        anchor = m.code;
        refreshPlan().then(() => App.repaint());
      }
    }, [
      el("span", { class: `ck${on ? " on" : ""}`, role: "checkbox", "aria-checked": on ? "true" : "false" }),
      el("span", { class: "mn", style: "font-weight:600;min-width:28px", text: m.code }),
      el("span", { class: "label", text: m.name }),
      m.own && !already ? el("span", { class: "m w", text: "this project" }) : null,
      already ? el("span", { class: "m w", text: "localised" }) : null
    ]);
  }

  async function addGroup(name) {
    for (const code of state.groups[name]) state.chosen.add(code);
    await refreshPlan();
    App.repaint();
  }

  /* The total, before anything is made. A comp that is there already is
     filled in the grid and only the new ones are open, so adding one
     market to five shows one column to do and not six. */
  function planBox() {
    const p = state.plan;
    const markets = inOrder();
    return el("div", { class: "tally" }, [
      el("div", { class: "sum" }, [
        el("div", { class: "big" }, [String(p.comps), el("span", { text: p.already ? "new comps" : "comps" })]),
        el("div", { class: "nt" }, [
          `${p.markets} market${p.markets === 1 ? "" : "s"} × ${p.outputs} output${p.outputs === 1 ? "" : "s"}`,
          p.already ? `, ${p.already} already there` : "",
          p.precomps ? el("br") : null,
          p.precomps ? `and ${p.precomps} precomp${p.precomps === 1 ? "" : "s"} copied` : ""
        ])
      ]),
      gridWithLabels(markets.map((m) => cellsNow(m, p.outputs)), markets)
    ]);
  }

  /* The markets that exist first, then the new ones. */
  function inOrder() {
    const there = state.existing ? state.existing.rows.map((r) => r.market) : [];
    return there.filter((m) => state.chosen.has(m)).concat([...state.chosen].filter((m) => !there.includes(m)));
  }

  function cellsNow(market, outputs) {
    const row = state.existing && state.existing.rows.find((r) => r.market === market);
    return row ? row.cells.map((c) => (c ? "was" : "todo")) : new Array(outputs).fill("todo");
  }

  /* ---------- while it runs ---------- */

  function running() {
    const p = state.progress;
    return el("div", {}, [
      heading(p.again ? "Rebuilding from the master" : "Creating comps", "After Effects is busy until this finishes."),
      gap(2),
      el("div", { class: "big" }, [String(p.done), el("span", { text: `of ${p.total}` })]),
      gap(2),
      gridWithLabels(p.cells, p.markets),
      gap(2),
      el("div", { class: "mn", style: "color:var(--ink-2)", text: p.where || "…" }),
      hr(),
      note("Each square is one comp. A column is one market.")
    ]);
  }

  /* ---------- after ---------- */

  function done() {
    const e = state.existing;
    const failed = state.progress ? state.progress.failed : [];
    const comps = e ? e.rows.reduce((n, r) => n + r.present, 0) : 0;

    return el("div", {}, [
      heading(failed.length ? "Finished, with problems" : "Done",
              failed.length ? "Some comps were not created." : "Next: enter the content for each market."),
      gap(2),
      el("div", { class: "figures" }, [
        el("div", {}, [el("div", { class: "big", text: String(e ? e.markets.length : 0) }), label(e && e.markets.length === 1 ? "Market" : "Markets")]),
        el("div", {}, [el("div", { class: "big", text: String(comps) }), label("Localised comps")])
      ]),
      gap(3),
      e ? gridWithLabels(e.rows.map((r) => r.cells.map((c) => c ? "ok" : "bad")), e.rows.map((r) => r.market)) : null,
      failed.length ? gap(2) : null,
      failed.length
        ? el("div", { class: "msg bad" }, [el("b", { text: `${failed.length} failed. ` }), failed.join("; ")])
        : null,
      hr(),
      rebuildNews(),
      note("Adding a market leaves the markets already made alone: only the comps that are not there yet are created."),
      gap(2),
      /* Spike 3a: Edit > Undo reverts one market, not all of them. Saying
         so, and offering the action that does revert all of them. */
      note("Edit › Undo reverts one market at a time, because each is made in its own step."),
      gap(2),
      note("When the master changes, rebuild to bring the change to every market."),
      gap(2),
      el("div", { class: "chips" }, [
        button("Rebuild from the master…", { small: true, onclick: () => askRebuild(state.existing ? state.existing.rows.map((r) => r.market) : []) }),
        button("Remove the localised comps", { small: true, kind: "gh",
          onclick: () => removeMarkets(state.existing ? state.existing.markets.slice() : []) })
      ])
    ]);
  }

  /* ---------- the grid ---------- */

  function grid(rowsPerMarket) {
    /* rowsPerMarket is one array per market, each a list of cell states */
    const cells = [];
    for (const market of rowsPerMarket) for (const c of market) cells.push(c);
    const rows = rowsPerMarket.length ? rowsPerMarket[0].length : 0;
    return el("div", { class: "mx", style: `--rows:${rows || 1}` },
      cells.map((c) => el("i", { class: c === "todo" ? "" : c })));
  }

  /* A column is as wide as the longest code under it, and the squares
     get flatter when there are many outputs. */
  function gridWithLabels(rowsPerMarket, markets) {
    const longest = Math.max(2, ...markets.map((m) => m.length));
    const rows = rowsPerMarket.length ? rowsPerMarket[0].length : 0;
    return el("div", { class: "mx-wrap", style: `--cell-w:${longest * 8 + 2}px;--cell:${rows > 6 ? 7 : 12}px;--cell-gap:${rows > 6 ? 3 : 4}px` }, [
      grid(rowsPerMarket),
      el("div", { class: "mxc" }, markets.map((m) => el("span", { text: m })))
    ]);
  }

  /* ---------- doing it ---------- */

  async function create() {
    const markets = inOrder();
    const outputs = state.plan ? state.plan.outputs : 0;
    const cells = markets.map((m) => cellsNow(m, outputs));

    state.phase = "running";
    state.cancel = false;
    state.progress = {
      done: 0,
      total: cells.flat().filter((c) => c === "todo").length,
      markets,
      cells,
      where: "",
      failed: []
    };
    App.repaint();

    for (let i = 0; i < markets.length; i++) {
      if (state.cancel) break;
      /* what is there stays there, and a market with all of it needs
         nothing */
      const fresh = cells[i].filter((c) => c === "todo").length;
      if (!fresh) continue;
      const mark = (as) => { cells[i] = cells[i].map((c) => (c === "was" ? c : as)); };

      mark("now");
      state.progress.where = `${markets[i]} · creating`;
      App.repaint();
      await paint();

      const answer = await Bridge.call("localiseMarket", { market: markets[i] });

      if (answer.ok) {
        mark("ok");
        state.progress.done += fresh;
        state.progress.where = `${markets[i]} · ${answer.data.created} items`;
      } else {
        mark("bad");
        state.progress.failed.push(`${markets[i]}: ${answer.error}`);
      }
      App.repaint();
      await paint();
    }

    const existing = await Bridge.call("localisedState");
    state.existing = existing.ok ? existing.data : state.existing;
    state.phase = "done";
    /* There are comps now, so Content, Check and Export are no longer
       locked. The shell works that out when it reloads the project. */
    await App.recount();
    App.repaint();
  }

  /* Let the panel actually draw between markets, otherwise the grid only
     appears once everything is finished. */
  function paint() {
    return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }

  /* One market, or all of them. The host takes a list and removes each
     market's folder, so removing one leaves the rest alone. */
  async function removeMarkets(markets) {
    const answer = await Bridge.call("removeLocalised", { markets });
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    for (const code of markets) state.chosen.delete(code);
    await App.recount();
    state.phase = "choose";
    state.progress = null;
    await load();
    App.repaint();
  }

  /* ---------- footer ---------- */

  function footer() {
    if (state.phase === "running") {
      return {
        status: null,
        actions: [button(state.cancel ? "Stopping…" : "Cancel", {
          disabled: state.cancel,
          onclick: () => { state.cancel = true; App.repaint(); }
        })]
      };
    }
    if (state.phase === "done") {
      const e = state.existing;
      const comps = e ? e.rows.reduce((n, r) => n + r.present, 0) : 0;
      return {
        status: { state: "ok", text: `${comps} comp${comps === 1 ? "" : "s"}` },
        actions: [
          button("Add a market", { onclick: () => { state.phase = "choose"; App.repaint(); } }),
          button("Next: Content", { kind: "pri", arrow: true, onclick: () => App.goToTab("content") })
        ]
      };
    }

    const n = state.chosen.size;
    /* everything ticked is there already: there is nothing to create, and
       what comes next is the content */
    if (n && state.plan && !state.plan.comps) {
      return {
        status: { state: "ok", text: "All of these are in the project" },
        actions: [button("Next: Content", { kind: "pri", arrow: true, onclick: () => App.goToTab("content") })]
      };
    }
    return {
      status: { state: n ? "ink" : "todo", text: n ? `${n} market${n === 1 ? "" : "s"}` : "No markets chosen" },
      actions: [button(state.plan ? `Create ${state.plan.comps} comp${state.plan.comps === 1 ? "" : "s"}` : "Create", {
        kind: "pri", disabled: !n || !state.plan, onclick: create
      })]
    };
  }

  return { load, render, footer, onEnter, addMarkets, title: "Localise" };
})();
