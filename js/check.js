/*
    check.js  -  the Check tab.

    "Only exceptions" is the whole design. This lists what needs a person
    and nothing else, with the quiet checks - fonts, files, comp names -
    underneath, lifted above only when one of them has failed.

    Board D-10 draws list and review side by side in a 1472px panel;
    D-11 draws them as two screens in 460px, which is what a docked panel
    is. These are the two screens.

    The actions depend on the issue, as the board says: scaled text offers
    Accept, Edit text, Change settings and Open comp; a missing file
    leads with Add file.
*/

const Check = (() => {

  const { el, label, button, note, heading, hr, gap, problem, clear, svg, append } = UI;

  let state = {
    data: null,
    error: null,
    item: null,      /* the key of the item being reviewed */
    explaining: false,/* the what-is-checked box is open */
    group: "issue",  /* issue | market */
    busy: false,
    opened: null     /* the comp just opened in After Effects */
  };

  async function load() {
    const answer = await Bridge.call("checkItems");
    state.error = answer.ok ? null : answer.error;
    state.data = answer.ok ? answer.data : null;
  }

  async function reload() {
    await load();
    App.repaint();
  }

  function onEnter() {
    state.item = null;
    state.opened = null;
  }

  /* what the shell puts on the tab */
  function flagCount() {
    if (!state.data) return 0;
    return state.data.items.filter((i) => !i.accepted).length;
  }

  function render(body) {
    clear(body);
    if (!state.data) {
      append(body, heading("Check", ""), gap(2),
        state.error ? problem(state.error) : note("Reading the project…"));
      return;
    }
    body.appendChild(state.item ? review() : list());
  }

  /* ---------- the list ---------- */

  function list() {
    const open = state.data.items.filter((i) => !i.accepted);
    const failed = state.data.passed.filter((p) => !p.passed);
    const ordered = state.group === "market" ? byMarket(state.data.items) : state.data.items;

    return el("div", {}, [
      heading(
        open.length ? `${open.length} item${open.length === 1 ? "" : "s"} to review`
          : (!state.data.markets && state.data.passed.some((p) => !p.passed) ? "The project needs a look" : "Nothing to review"),
        open.length
          ? "Missing content, text scaled too small or outside the frame, footage enlarged too much."
          : (state.data.markets
              ? "Every market is filled in and nothing was scaled too far."
              : "No market is localised, so only the project itself is checked. Words and files join once there is one.")),
      gap(2),

      /* What this tab is. It reads as a list of complaints with no
         statement of what it checked or what to do about it, and the
         answer to "how is this meant to work" should be on the screen
         rather than in a handover document. */
      explain(),

      /* a failed quiet check is lifted above the list */
      ...failed.map((p) => el("div", { class: "msg bad", style: "margin-bottom:10px" }, [
        el("b", { text: `${p.name}: ` }), p.says
      ])),

      state.data.items.length
        ? el("div", { class: "sg", style: "margin-bottom:8px" }, [
            el("button", { class: state.group === "issue" ? "on" : "", type: "button", text: "By issue",
              onclick: () => { state.group = "issue"; App.repaint(); } }),
            el("button", { class: state.group === "market" ? "on" : "", type: "button", text: "By market",
              onclick: () => { state.group = "market"; App.repaint(); } })
          ])
        : null,

      state.data.items.length
        ? el("div", {}, ordered.map(itemRow))
        : (state.data.markets ? note("Nothing is missing and nothing was scaled too far.") : null),

      gap(3),
      label("Passed"),
      gap(),
      ...state.data.passed.map((p) => el("div", { class: "r" }, [
        el("span", { class: `sq ${p.passed ? "ok" : "warn"}` }),
        el("span", { class: "label", text: p.name }),
        el("span", { class: `m${p.passed ? "" : " c"}`, text: p.says })
      ]))
    ]);
  }

  function explain() {
    if (!state.explaining) {
      return el("div", { style: "margin-bottom:12px" }, [
        el("button", {
          class: "ask", type: "button", text: "What is checked?",
          onclick: () => { state.explaining = true; App.repaint(); }
        })
      ]);
    }
    return el("div", { class: "bx", style: "padding:12px 14px;margin-bottom:12px" }, [
      note("Polyglot goes through every localised comp after the content is written and lists only what a person has to decide. Nothing here is a failure of the panel: these are the places where a market's own words or files did not fit what the master was designed for."),
      gap(),
      note("Missing content — a market with no text or no file of its own, which renders with the master's. Scaled text — words that had to shrink below 70% of the designed size to fit their box. Footage enlarged — a file blown up past 120%, where it starts to soften."),
      gap(),
      note("Opening an item shows every format it appears in and what it came out at in each. Accept keeps what is there and hides the item until the content changes; the other actions take you to where it is fixed. The quiet checks underneath — fonts, files, comp names — are about the project rather than one market, and are lifted above the list when one fails."),
      gap(2),
      el("div", { class: "chips" }, [
        button("Close", { small: true, onclick: () => { state.explaining = false; App.repaint(); } })
      ])
    ]);
  }

  function byMarket(items) {
    return items.slice().sort((a, b) =>
      a.market === b.market ? 0 : (a.market < b.market ? -1 : 1));
  }

  function itemRow(item) {
    return el("button", {
      class: `item${item.accepted ? " done" : ""}`,
      type: "button",
      onclick: () => { state.item = item.key; App.repaint(); }
    }, [
      el("span", { class: `sq ${item.accepted ? "ink" : "warn"}` }),
      el("div", { class: "what" }, [
        el("div", { class: "who" }, [
          el("span", { class: "mn", text: item.market }),
          el("span", { class: "dot", text: "·" }),
          item.variable
        ]),
        el("div", { class: "says", text: item.accepted ? `${item.says} Accepted.` : item.says })
      ]),
      el("span", { class: "chev" }, [svg(8, 12, '<path d="M1.5 1.5L6 6l-4.5 4.5"/>', { stroke: true })])
    ]);
  }

  /* ---------- reviewing one ---------- */

  function current() {
    return state.data.items.find((i) => i.key === state.item) || null;
  }

  function review() {
    const item = current();
    if (!item) { state.item = null; return list(); }

    return el("div", {}, [
      el("button", { class: "back", type: "button",
        onclick: () => { state.item = null; state.opened = null; App.repaint(); } },
        ["‹ Items"]),
      state.error ? problem(state.error) : null,
      state.error ? gap(2) : null,
      state.opened
        ? el("div", { class: "msg ok", style: "margin-bottom:10px" }, [
            el("b", { text: `${state.opened.comp} ` }),
            state.opened.selected
              ? `is open, with ${state.opened.selected === 1 ? "the layer" : `${state.opened.selected} layers`} selected${state.opened.inside ? ` — it is a precomp inside ${state.opened.inside}, which is open behind it` : ""}.`
              : "is open in After Effects, but the layer was not found in it."
          ])
        : null,
      label(`${item.market} · ${item.variable}`),
      el("h2", { class: "t", style: "margin-top:10px;font-size:26px", text: headlineFor(item) }),
      el("p", { class: "s", text: explainFor(item) }),
      gap(3),
      ...bodyFor(item),
      gap(3),
      el("div", { class: "actions-2" }, actionsFor(item)),
      gap(2),
      note(footnoteFor(item))
    ]);
  }

  function headlineFor(item) {
    if (item.issue === "scaled") return `Text scaled to ${Math.round(item.percent)}%`;
    if (item.issue === "missing-file") return "No file added";
    if (item.issue === "missing-comp") return "Pre-comp is gone";
    if (item.issue === "enlarged") return `Enlarged to ${Math.round(item.percent)}%`;
    return "No text entered";
  }

  function explainFor(item) {
    if (item.issue === "scaled") {
      return `Text scaled below ${state.data.thresholds.text}% is flagged.`;
    }
    if (item.issue === "missing-file") {
      return `The master file is used in ${item.market}.`;
    }
    if (item.issue === "missing-comp") {
      return `${item.file} was deleted from the project, so ${item.market} has nothing there.`;
    }
    if (item.issue === "enlarged") {
      return `${Pics.nameOf(item.file)} is smaller than its layer. Past ${state.data.thresholds.footage}% it starts to soften.`;
    }
    return `The master text is used in ${item.market}.`;
  }

  function bodyFor(item) {
    if (item.issue === "scaled") {
      return [formatsFor(item), gap(2), compare(item)];
    }
    if (item.issue === "enlarged") {
      return [formatsFor(item)];
    }
    if (item.issue === "missing-comp") return [];
    if (item.issue === "missing-file") {
      return [el("div", { style: "display:flex;gap:16px" }, [
        el("div", { style: "flex:1" }, [
          label("Master"), gap(),
          el("div", { class: "th", style: "width:100%;height:96px;border-radius:4px" })
        ]),
        el("div", { style: "flex:1" }, [
          el("div", { class: "l", style: "color:var(--coral)", text: item.market }), gap(),
          el("div", { class: "th no", style: "width:100%;height:96px;border-radius:4px;display:flex;align-items:center;justify-content:center;color:var(--coral);font:500 22px/1 var(--font-mono);background:var(--coral-a)", text: "+" })
        ])
      ])];
    }
    return [compare(item)];
  }

  /* Each format with what the text came out at there. The one that
     failed is outlined in coral. */
  function formatsFor(item) {
    const fit = item.fit || {};
    const names = Object.keys(fit).sort();
    if (!names.length) return note("No per-format figures recorded yet.");

    return el("div", { class: "formats" }, names.map((comp) => {
      const percent = fit[comp];
      const bad = item.issue === "enlarged"
        ? percent > state.data.thresholds.footage
        : percent < state.data.thresholds.text;
      const shape = shapeOf(comp);
      return el("div", { class: `format${bad ? " bad" : ""}` }, [
        el("div", { class: "frame", style: `width:${shape.w}px;height:${shape.h}px` }),
        el("div", { class: "cap" }, [
          el("b", { text: formatName(comp) }),
          el("span", { class: "mn", text: `${Math.round(percent)}%` })
        ])
      ]);
    }));
  }

  /* The format suffix tells us the shape, so the frames are drawn in
     proportion without rendering anything. */
  function shapeOf(comp) {
    const name = formatName(comp);
    const m = name.match(/^([\d.]+)[x:]([\d.]+)$/);
    const h = 64;
    if (!m) return { w: 64, h };
    const ratio = parseFloat(m[1]) / parseFloat(m[2]);
    return { w: Math.max(18, Math.round(h * ratio)), h };
  }

  /* A localised comp is <comp>_<FORMAT>_<MARKET>, so the format sits in
     the middle; taking the last segment gives the market instead. */
  function formatName(comp) {
    const m = String(comp).match(/_([\d.]+x[\d.]+)(?:_|$)/);
    return m ? m[1] : String(comp);
  }

  function compare(item) {
    const master = state.data.masterText && state.data.masterText[item.variable];
    return el("div", { class: "bx compare" }, [
      label("Master"),
      el("div", { class: "l", text: item.market }),
      el("span", { class: "sf was", text: master || "—" }),
      el("span", { class: "sf", text: item.text || "—" })
    ]);
  }

  /* The board: the buttons depend on the issue. */
  function actionsFor(item) {
    const accept = button(item.accepted ? "Accepted" : "Accept", {
      kind: item.accepted ? "" : "pri",
      onclick: () => toggleAccept(item)
    });
    /* The worst comp where one is known - that is the one worth
       looking at - and otherwise the market's first. A market whose
       comps are gone has none, and then the button says so by being
       off rather than by doing nothing when pressed. */
    const comp = item.worstComp || firstComp(item);
    const openComp = button("Open comp", {
      disabled: !comp,
      onclick: () => openComp_(comp, item.variable)
    });

    if (item.issue === "missing-comp") {
      return [
        button("Choose another", { kind: "pri", onclick: () => goEdit(item) }),
        accept,
        openComp
      ];
    }
    if (item.issue === "missing-file") {
      return [
        button("Add file", { kind: "pri", onclick: () => goEdit(item) }),
        accept,
        openComp
      ];
    }
    if (item.issue === "enlarged") {
      return [
        button(item.type === "Pre-comp" ? "Swap pre-comp" : "Replace file", { kind: "pri", onclick: () => goEdit(item) }),
        accept,
        openComp
      ];
    }
    if (item.issue === "scaled") {
      return [
        accept,
        button("Edit text", { onclick: () => goEdit(item) }),
        button("Change settings", { onclick: () => goSettings(item) }),
        openComp
      ];
    }
    return [
      button("Edit text", { kind: "pri", onclick: () => goEdit(item) }),
      accept,
      openComp
    ];
  }

  function footnoteFor(item) {
    if (item.type === "Pre-comp") {
      return "Accept hides this until another pre-comp is chosen.";
    }
    if (item.issue === "enlarged") {
      return "Replace file opens the files for this variable. Accept keeps this one, and the item comes back if the file changes.";
    }
    if (item.issue === "missing-file") {
      return `Add file opens the files for this variable: in the project, on disk or from a link. Accept keeps the master file instead, and the item comes back if the content changes.`;
    }
    if (item.issue === "scaled") {
      return "Accept hides the item until the text changes. Edit text opens the cell in Content. Change settings opens this variable in Connect. The percentage is worked out, not measured — see Spike 4a.";
    }
    return `Accept keeps the master text for ${item.market}. It comes back if the content changes.`;
  }

  function firstComp(item) {
    const fit = item.fit || {};
    const names = Object.keys(fit);
    if (names.length) return names[0];
    return (item.comps && item.comps.length) ? item.comps[0] : null;
  }

  async function toggleAccept(item) {
    const answer = await Bridge.call("acceptCheckItem", {
      key: item.key, against: item.against || "", undo: item.accepted === true
    });
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    await reload();
  }

  async function openComp_(comp, variable) {
    if (!comp) return;
    const answer = await Bridge.call("openComp", { comp, variable });
    /* Say which one opened: After Effects comes forward and the panel
       may be behind it, so the only trace left is here. */
    state.error = answer.ok ? null : answer.error;
    state.opened = answer.ok
      ? { comp: answer.data.comp, inside: answer.data.inside, selected: answer.data.selected }
      : null;
    App.repaint();
  }

  /* Content, opened at the market and field the item is about. It
     used to land on the list of markets, which leaves a person to
     find their way back to the thing they just pressed a button
     about. */
  function goEdit(item) {
    state.item = null;
    Content.openAt(item.market, item.variable);
    App.goToTab("content");
  }

  function goSettings(item) {
    state.item = null;
    App.goToTab("setup");
    App.goToStep("connect");
  }

  /* ---------- footer ---------- */

  function footer() {
    if (!state.data) return { status: null, actions: [] };

    if (state.item) {
      const items = state.data.items;
      const at = items.findIndex((i) => i.key === state.item);
      return {
        status: { state: "ink", text: `${at + 1} of ${items.length}` },
        actions: [
          button("Previous", { disabled: at <= 0,
            onclick: () => { state.item = items[at - 1].key; App.repaint(); } }),
          button("Next item", { disabled: at >= items.length - 1,
            onclick: () => { state.item = items[at + 1].key; App.repaint(); } })
        ]
      };
    }

    const total = state.data.items.length;
    const accepted = state.data.counts.accepted;
    return {
      status: total
        ? { state: accepted === total ? "ok" : "warn", text: `${accepted} of ${total} accepted` }
        : { state: "ok", text: "Nothing to review" },
      actions: [button("Next: Export", { kind: "pri", arrow: true, onclick: () => App.goToTab("export") })]
    };
  }

  return { load, render, footer, onEnter, flagCount, title: "Check" };
})();
