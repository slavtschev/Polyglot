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
    message: null
  };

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
    state.market = null;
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

    return el("div", {}, [
      heading("Markets", "Choose a market to enter its content."),
      gap(2),
      el("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:12px" }, [
        el("div", { class: "sg" }, [
          el("button", { class: state.filter === "all" ? "on" : "", type: "button",
            text: `All ${t.rows.length}`, onclick: () => { state.filter = "all"; App.repaint(); } }),
          el("button", { class: state.filter === "flagged" ? "on" : "", type: "button",
            text: `Flagged ${flagged.length}`, onclick: () => { state.filter = "flagged"; App.repaint(); } })
        ]),
        button("+ Market", { small: true, onclick: () => App.goToStep("localise") })
      ]),
      gap(2),
      masterRow(),
      ...shown.map(marketRow),
      shown.length === 0 ? note("Nothing flagged.") : null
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
    const note_ = row.missing
      ? `${row.missing} missing`
      : (inherited.length ? `Text = ${inherited[0].from}` : "");

    return el("button", { class: "r", type: "button", onclick: () => openMarket(row.market) }, [
      el("span", { class: `sq ${isFlagged(row) ? "warn" : "ok"}` }),
      el("span", { class: "label" }, [
        el("span", { class: "mn", style: "font-weight:600;margin-right:10px", text: row.market }),
        marketName(row.market)
      ]),
      el("span", { class: `m${row.missing ? " c" : ""}`, text: note_ }),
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
    App.repaint();
  }

  /* ---------- one market ---------- */

  function oneMarket() {
    const row = state.table.rows.find((r) => r.market === state.market);
    if (!row) { state.market = null; return marketList(); }

    const inheritFrom = row.cells.find((c) => c.from);
    const others = state.table.rows.filter((r) => r.market !== row.market).map((r) => r.market);

    return el("div", {}, [
      el("button", { class: "back", type: "button", onclick: () => { state.market = null; App.repaint(); } },
        ["‹ Markets"]),
      el("h2", { class: "t", text: `${row.market} · ${marketName(row.market)}` }),
      state.message ? gap(2) : null,
      state.message ? el("div", { class: "msg bad" }, [state.message]) : null,

      /* Text can come from another market. Footage and logo stay its own. */
      others.length ? gap(3) : null,
      others.length
        ? el("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:12px" }, [
            label("Text"),
            el("div", { class: "sg" }, [
              el("button", { class: inheritFrom ? "" : "on", type: "button", text: "Own",
                onclick: () => setOwn(row) }),
              ...others.slice(0, 2).map((m) =>
                el("button", {
                  class: inheritFrom && inheritFrom.from === m ? "on" : "",
                  type: "button", text: `Same as ${m}`,
                  onclick: () => setInherit(row, m)
                }))
            ])
          ])
        : null,

      ...row.cells.map((cell) => cell.type === "Text" ? textField(row, cell) : fileField(row, cell)),
      gap(3),
      note("Text is written into the comps when you press Enter or leave the field. Shift+Enter adds a line break.")
    ]);
  }

  function textField(row, cell) {
    const inherited = !!cell.from;
    const area = el("textarea", {
      /* serif, because this is the customer's own words rather than
         data about them - the design system's rule, and the board sets
         it on every one of these fields */
      class: `in v sf${inherited ? " inherited" : ""}`,
      rows: "1",
      value: cell.text,
      readonly: inherited || undefined,
      "aria-label": cell.variable,
      onkeydown: (e) => {
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.target.blur(); }
      },
      onblur: (e) => { if (!inherited) apply(row, cell, e.target.value); }
    });
    area.value = cell.text;
    queueMicrotask(() => { area.style.height = "auto"; area.style.height = `${area.scrollHeight}px`; });

    return el("div", { class: "field" }, [
      el("div", { class: "field-head" }, [
        el("span", { class: "nm", text: cell.variable }),
        el("span", { class: "tg", text: cell.type }),
        !cell.text && !inherited
          ? el("span", { class: "state c" }, [el("span", { class: "sq warn" }), "Missing"])
          : (inherited ? el("span", { class: "state", text: `= ${cell.from}` }) : null),
        /* How hard the text had to shrink to fit. It stays on screen
           rather than appearing only just after an edit: a person coming
           back to this market needs to see it too. */
        cell.scaledTo
          ? el("span", { class: "state c" },
               [el("span", { class: "sq warn" }), `Scaled to ${cell.scaledTo}%`])
          : null
      ]),
      area
    ]);
  }

  /* Footage and logo take a file: the name, what it is, and the one
     button that changes it. D-09 draws the thumbnail, the filename in
     mono and Replace on the right. */
  function fileField(row, cell) {
    const has = !!cell.file;
    return el("div", { class: "file-row" }, [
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
      button(has ? "Replace" : "Add file", {
        small: true,
        onclick: () => pickFile(row, cell)
      })
    ]);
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

    state.busy = true;
    App.repaint();
    const answer = await Bridge.call("setFile", {
      market: row.market, variable: cell.variable, path: picked.path
    });
    state.busy = false;

    if (!answer.ok) {
      state.error = answer.error;
    } else {
      state.error = null;
      /* the enlargement is the thing worth saying out loud */
      const big = answer.data.enlarged || [];
      state.message = big.length
        ? `Enlarged past its own size in ${big.length} comp${big.length === 1 ? "" : "s"}: ` +
          big.map((e) => `${e.comp} ${e.percent}%`).join(", ") + "."
        : null;
      await reload();
    }
    App.repaint();
  }

  /* ---------- writing ---------- */

  async function apply(row, cell, text) {
    if (text === cell.text) return;
    state.busy = cell.variable;
    const answer = await Bridge.call("setContent", { market: row.market, variable: cell.variable, text });
    state.busy = null;

    if (!answer.ok) { state.message = answer.error; App.repaint(); return; }

    const scaled = answer.data.scaled || [];
    state.message = scaled.length
      ? `Scaled to fit in ${scaled.length} comp${scaled.length === 1 ? "" : "s"}: ${scaled.map((s) => `${s.comp} ${s.percent}%`).join(", ")}.`
      : null;
    await reload();
  }

  async function setInherit(row, from) {
    for (const cell of row.cells) {
      if (cell.type !== "Text") continue;
      const answer = await Bridge.call("setContent", { market: row.market, variable: cell.variable, from });
      if (!answer.ok) { state.message = answer.error; App.repaint(); return; }
    }
    await reload();
  }

  async function setOwn(row) {
    for (const cell of row.cells) {
      if (cell.type !== "Text" || !cell.from) continue;
      const answer = await Bridge.call("setContent", { market: row.market, variable: cell.variable, text: cell.text });
      if (!answer.ok) { state.message = answer.error; App.repaint(); return; }
    }
    await reload();
  }

  const NAMES = {
    SE: "Svenska", DK: "Dansk", NO: "Norsk", FI: "Suomi", IS: "Íslenska",
    DE: "Deutsch", AT: "Österreich", CH: "Schweiz", NL: "Nederlands", BE: "België",
    ES: "Español", PT: "Português", MX: "México", BR: "Brasil", FR: "Français",
    IT: "Italiano", PL: "Polski", GR: "Ελληνικά", BG: "Български", TR: "Türkçe"
  };

  function marketName(code) {
    return NAMES[code] || code;
  }

  /* ---------- footer ---------- */

  function footer() {
    if (!state.table || !state.table.rows.length) return { status: null, actions: [] };

    if (state.market) {
      const at = state.table.rows.findIndex((r) => r.market === state.market);
      const rows = state.table.rows;
      return {
        status: { state: "ink", text: `${at + 1} of ${rows.length}` },
        actions: [
          button("Previous", { small: true, disabled: at === 0,
            onclick: () => openMarket(rows[at - 1].market) }),
          button("Next market", { small: true, disabled: at === rows.length - 1,
            onclick: () => openMarket(rows[at + 1].market) })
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

  return { load, render, footer, onEnter, title: "Content" };
})();
