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
    cancel: false,
    error: null
  };

  async function load() {
    /* The catalogue is static config for the panel, not something After
       Effects knows, so it is read straight from the extension folder.
       The manifest allows file access, which a CEP panel needs to read
       its own files. */
    const [cat, existing] = await Promise.all([
      catalogue(),
      Bridge.call("localisedState")
    ]);

    if (cat) {
      state.markets = cat.markets;
      state.groups = cat.groups;
    } else {
      state.error = "Polyglot could not read its list of markets (config/markets.json).";
    }
    state.existing = existing.ok ? existing.data : null;
    state.error = existing.ok ? null : existing.error;

    if (state.existing && state.existing.markets.length) {
      state.chosen = new Set(state.existing.markets);
      if (state.phase === "choose" && state.existing.complete) state.phase = "done";
    }
    await refreshPlan();
  }

  let cached = null;

  async function catalogue() {
    if (cached) return cached;
    try {
      const response = await fetch("config/markets.json");
      if (!response.ok) return null;
      cached = await response.json();
      return cached;
    } catch (e) {
      return null;
    }
  }

  async function refreshPlan() {
    if (!state.chosen.size) { state.plan = null; return; }
    const answer = await Bridge.call("localisePlan", { markets: [...state.chosen] });
    state.plan = answer.ok ? answer.data : null;
    if (!answer.ok) state.error = answer.error;
  }

  function onEnter() {
    if (state.phase === "running") return;
    state.phase = "choose";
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

    const shown = state.markets.filter((m) => {
      const q = state.query.toLowerCase();
      return !q || m.code.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) || m.english.toLowerCase().includes(q);
    });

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
      state.plan ? hr() : null,
      state.plan ? planBox() : null,
      /* Markets already made stay reachable from here. Rebuilding the
         comps from the master is its own screen in the design (D-07) and
         is not built yet; removing one market, or all of them, is here. */
      already() ? hr() : null,
      already() ? localisedSection() : null
    ]);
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
    return el("div", {}, [
      label("Already localised"),
      gap(),
      note(`${already()} comp${already() === 1 ? "" : "s"} in the project. Ticking a market that is already there creates nothing new.`),
      gap(2),
      ...e.markets.map((code, i) => {
        const row_ = el("div", { class: `r${i === e.markets.length - 1 ? " last" : ""}` }, [
          el("span", { class: "sq ok" }),
          el("span", { class: "label" }, [
            el("span", { class: "mn", style: "font-weight:600;margin-right:10px", text: code }),
            nameOf(code)
          ]),
          button("Remove", { small: true, kind: "gh", onclick: () => removeMarkets([code]) })
        ]);
        return row_;
      }),
      gap(2),
      e.markets.length > 1
        ? el("div", { class: "chips" }, [
            button("Remove them all", { small: true, kind: "gh", onclick: () => removeMarkets(e.markets.slice()) })
          ])
        : null
    ]);
  }

  function nameOf(code) {
    const found = (state.markets || []).find((m) => m.code === code);
    return found ? found.name : code;
  }

  async function unchoose(...codes) {
    for (const code of codes) state.chosen.delete(code);
    await refreshPlan();
    App.repaint();
  }

  function already() {
    if (!state.existing || !state.existing.rows.length) return 0;
    return state.existing.rows.reduce((n, r) => n + r.present, 0);
  }

  function marketRow(m) {
    const on = state.chosen.has(m.code);
    const already = state.existing && state.existing.markets.includes(m.code);
    return el("button", {
      class: "r", type: "button",
      onclick: () => {
        if (on) state.chosen.delete(m.code); else state.chosen.add(m.code);
        refreshPlan().then(() => App.repaint());
      }
    }, [
      el("span", { class: `ck${on ? " on" : ""}`, role: "checkbox", "aria-checked": on ? "true" : "false" }),
      el("span", { class: "mn", style: "font-weight:600;min-width:28px", text: m.code }),
      el("span", { class: "label", text: m.name }),
      already ? el("span", { class: "m k", text: "localised" }) : null
    ]);
  }

  async function addGroup(name) {
    for (const code of state.groups[name]) state.chosen.add(code);
    await refreshPlan();
    App.repaint();
  }

  /* The total, before anything is made. */
  function planBox() {
    const p = state.plan;
    return el("div", { class: "bx tally" }, [
      el("div", {}, [
        label("Will create"),
        el("div", { class: "big", style: "margin-top:8px" }, [String(p.comps), el("span", { text: "comps" })]),
        el("div", { class: "mn", style: "margin-top:6px;color:var(--ink-3)",
          text: `${p.markets} market${p.markets === 1 ? "" : "s"} × ${p.outputs} output${p.outputs === 1 ? "" : "s"}` }),
        p.precompsPerMarket
          ? el("div", { class: "mn", style: "margin-top:4px;color:var(--ink-3)",
              text: `+ ${p.precompsPerMarket * p.markets} precomps copied` })
          : null
      ]),
      grid([...state.chosen].map(() => new Array(p.outputs).fill("todo")))
    ]);
  }

  /* ---------- while it runs ---------- */

  function running() {
    const p = state.progress;
    return el("div", {}, [
      heading("Creating comps", "After Effects is busy until this finishes."),
      gap(2),
      el("div", { class: "big", style: "font:600 28px/1 var(--font-sans);letter-spacing:-.03em" },
        [String(p.done), el("span", { style: "font:500 13px/1 var(--font-sans);color:var(--ink-2);margin-left:6px", text: `of ${p.total}` })]),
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
        el("div", {}, [el("div", { class: "big", text: String(e ? e.markets.length : 0) }), gap(), label("Markets localised")]),
        el("div", {}, [el("div", { class: "big", text: String(comps) }), gap(), label("Comps created")])
      ]),
      gap(3),
      e ? gridWithLabels(e.rows.map((r) => r.cells.map((c) => c ? "ok" : "bad")), e.markets) : null,
      failed.length ? gap(2) : null,
      failed.length
        ? el("div", { class: "msg bad" }, [el("b", { text: `${failed.length} failed. ` }), failed.join("; ")])
        : null,
      hr(),
      note("To add or remove a market, or rebuild the comps from the master, return to this step."),
      gap(2),
      /* Spike 3a: Edit > Undo reverts one market, not all of them. Saying
         so, and offering the action that does revert all of them. */
      note("Edit › Undo reverts one market at a time, because each is made in its own step."),
      gap(2),
      el("div", { class: "chips" }, [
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
    return el("div", { class: "mx-wrap" }, [
      el("div", { class: "mx", style: `--rows:${rows || 1}` },
        cells.map((c) => el("i", { class: c === "todo" ? "" : c })))
    ]);
  }

  function gridWithLabels(rowsPerMarket, markets) {
    return el("div", { class: "mx-wrap" }, [
      grid(rowsPerMarket).firstChild,
      el("div", { class: "mxc" }, markets.map((m) => el("span", { text: m })))
    ]);
  }

  /* ---------- doing it ---------- */

  async function create() {
    const markets = [...state.chosen];
    const outputs = state.plan ? state.plan.outputs : 0;

    state.phase = "running";
    state.cancel = false;
    state.progress = {
      done: 0,
      total: markets.length * outputs,
      markets,
      cells: markets.map(() => new Array(outputs).fill("todo")),
      where: "",
      failed: []
    };
    App.repaint();

    for (let i = 0; i < markets.length; i++) {
      if (state.cancel) break;

      state.progress.cells[i] = new Array(outputs).fill("now");
      state.progress.where = `${markets[i]} · creating`;
      App.repaint();
      await paint();

      const answer = await Bridge.call("localiseMarket", { market: markets[i] });

      if (answer.ok) {
        state.progress.cells[i] = new Array(outputs).fill("ok");
        state.progress.done += outputs;
        state.progress.where = `${markets[i]} · ${answer.data.created} items`;
      } else {
        state.progress.cells[i] = new Array(outputs).fill("bad");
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
    await App.refreshLocked();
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
    await App.refreshLocked();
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
        status: { state: "ok", text: `All ${comps} created` },
        actions: [button("Next: Content", { kind: "pri", arrow: true, onclick: () => App.goToTab("content") })]
      };
    }

    const n = state.chosen.size;
    return {
      status: { state: n ? "ok" : "todo", text: n ? `${n} market${n === 1 ? "" : "s"}` : "No markets chosen" },
      actions: [button(state.plan ? `Create ${state.plan.comps} comps` : "Create", {
        kind: "pri", disabled: !n || !state.plan, onclick: create
      })]
    };
  }

  return { load, render, footer, onEnter, title: "Localise" };
})();
