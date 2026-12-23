/*
    check.js  -  the Check tab.

    "Only exceptions" is the whole design. This lists what needs a person
    and nothing else, with the quiet checks - fonts, files, comp names -
    underneath, lifted above only when one of them has failed.

    Docked, the list and one item are two screens. From 760px they are
    side by side, the list on the left and the frames on the right.

    An item is looked at in the comps themselves: the market's beside the
    master's it was made from, each a frame After Effects draws. The other
    formats are underneath, and picking one shows it large.

    One lime button. For a missing file it is Add file, because nothing
    is decided until there is one; for everything else it is Accept.
*/

const Check = (() => {

  const { el, label, button, note, heading, hr, gap, problem, clear, svg, append } = UI;

  let state = {
    data: null,
    error: null,
    item: null,      /* the key of the item being reviewed */
    comp: null,      /* the format shown large, or null for the worst */
    explaining: false,/* the what-is-checked box is open */
    group: "issue",  /* issue | market */
    busy: false,
    opened: null     /* the comp just opened in After Effects */
  };

  async function load() {
    const answer = await Bridge.call("checkItems");
    state.error = answer.ok ? null : answer.error;
    state.data = answer.ok ? answer.data : null;
    if (state.data) counted(state.data.items.filter((i) => !i.accepted).length);
  }

  async function reload() {
    await load();
    App.repaint();
  }

  function onEnter() {
    pick(null);
    /* the words and files may have changed since it was last open */
    Pics.forgetComps();
  }

  function pick(key) {
    state.item = key;
    state.comp = null;
    state.opened = null;
    state.error = null;
  }

  /* Wide enough for both at once. Dragging the panel over the line
     draws it again, and nothing else about resizing does. */
  const WIDE = window.matchMedia("(min-width: 760px)");
  WIDE.addEventListener("change", () => App.repaint());

  function screen() {
    return WIDE.matches ? "both" : (state.item || "");
  }

  /* The list scrolls by itself when it is beside an item. */
  let listAt = 0;

  function both() {
    if (!current()) pick((state.data.items.find((i) => !i.accepted) || state.data.items[0]).key);
    const left = el("div", { class: "side", onscroll: () => { listAt = left.scrollTop; } }, [list()]);
    queueMicrotask(() => { left.scrollTop = listAt; });
    return el("div", { class: "beside" }, [left, el("div", { class: "main" }, [review()])]);
  }

  /* What the shell puts on the tab. Every tab that reads the project
     counts the same items and says so here, so the number is right
     before this tab is ever opened and after words change in Content. */
  let flagged = 0;

  function counted(n) {
    flagged = n;
  }

  function flagCount() {
    return flagged;
  }

  function render(body) {
    clear(body);
    if (!state.data) {
      append(body, heading("Check", ""), gap(2),
        state.error ? problem(state.error) : note("Reading the project…"));
      return;
    }
    body.appendChild(WIDE.matches && state.data.items.length ? both() : (state.item ? review() : list()));
  }

  /* ---------- the list ---------- */

  function list() {
    const open = state.data.items.filter((i) => !i.accepted);
    const failed = state.data.passed.filter((p) => !p.passed);
    const ordered = state.group === "market" ? byMarket(state.data.items) : state.data.items;

    return el("div", {}, [
      open.length
        ? el("div", {}, [
            el("div", { class: "big" }, [String(open.length), el("span", { text: "flagged" })]),
            el("p", { class: "s", style: "margin-top:12px", text: `Missing content, text scaled below ${state.data.thresholds.text}%, footage enlarged past ${state.data.thresholds.footage}%.` })
          ])
        : heading(!state.data.markets && failed.length ? "The project needs a look" : "Nothing flagged",
            state.data.markets
              ? (state.data.items.length ? "Everything flagged has been accepted." : "Every market is filled in and nothing was scaled too far.")
              : "No market is localised, so only the project itself is checked. Words and files join once there is one."),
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
      note("Polyglot goes through every localised comp after the content is written and flags only what a person has to decide. Nothing here is a failure of the panel: these are the places where a market's own words or files did not fit what the master was designed for."),
      gap(),
      note("Missing — a market with no text or no file of its own, which renders with the master's. Scaled — words that had to shrink below 70% of the designed size to fit their box. Enlarged — a file blown up past 120%, where it starts to soften."),
      gap(),
      note("Opening an item shows the market's comp beside the master's, in every format it is in. Text outside the frame is not checked yet, so look for it in the frames. Accept keeps what is there and hides the item until the content changes; the other actions take you to where it is fixed. The quiet checks underneath — fonts, files, comp names — are about the project rather than one market, and are lifted above the list when one fails."),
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
      class: `item${item.accepted ? " done" : ""}${WIDE.matches && item.key === state.item ? " at" : ""}`,
      type: "button",
      "aria-current": WIDE.matches && item.key === state.item ? "true" : null,
      onclick: () => { pick(item.key); App.repaint(); }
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
    if (!item) { pick(null); return list(); }

    return el("div", {}, [
      WIDE.matches ? null : el("button", { class: "back", type: "button",
        onclick: () => { pick(null); App.repaint(); } },
        ["‹ All items"]),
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
      el("div", { class: "nt" }, [el("span", { class: "mn", text: item.market }), ` · ${item.variable}`]),
      el("h2", { class: "t", style: "margin-top:6px;font-size:26px", text: headlineFor(item) }),
      el("p", { class: "s", text: explainFor(item) }),
      gap(2),
      ...framesFor(item),
      item.type === "Text" ? gap(2) : null,
      item.type === "Text" ? compare(item) : null,
      gap(2),
      el("div", { class: "actions-2" }, actionsFor(item)),
      gap(2),
      note(footnoteFor(item))
    ]);
  }

  function headlineFor(item) {
    if (item.issue === "scaled") return `Text scaled to ${Math.round(item.percent)}%`;
    if (item.issue === "missing-file") return "File is missing";
    if (item.issue === "missing-comp") return "Pre-comp is missing";
    if (item.issue === "enlarged") return `Enlarged to ${Math.round(item.percent)}%`;
    return "Text is missing";
  }

  function explainFor(item) {
    if (item.issue === "scaled") {
      return `Text scaled below ${state.data.thresholds.text}% is flagged.`;
    }
    if (item.issue === "missing-file") {
      return `The master's file is used in ${item.market} until one is added.`;
    }
    if (item.issue === "missing-comp") {
      return `${item.file} was deleted from the project, so ${item.market} has nothing there.`;
    }
    if (item.issue === "enlarged") {
      return `${Pics.nameOf(item.file)} is smaller than its layer. Past ${state.data.thresholds.footage}% it starts to soften.`;
    }
    return `The master's words are used in ${item.market} until its own are entered.`;
  }

  /* ---------- the comps it is in ---------- */

  function framesOf(item) {
    const all = (state.data.frames && state.data.frames[item.market]) || [];
    const mine = all.filter((f) => (item.comps || []).includes(f.comp));
    return mine.length ? mine : all;
  }

  /* The market's comp and the master's, side by side, and the formats to
     choose between underneath. */
  function framesFor(item) {
    const frames = framesOf(item);
    if (!frames.length) return [note("None of this market's comps use it.")];
    const shown = frames.find((f) => f.comp === state.comp)
      || frames.find((f) => f.comp === item.worstComp) || frames[0];

    return [
      el("div", { class: "versus" }, [
        side("Master", shown.master, `master/${shown.master.id}`),
        side(item.market, shown, `market/${shown.id}`)
      ]),
      frames.length > 1 ? el("div", { class: "formats" }, frames.map((f) => format(item, f, f === shown))) : null
    ].filter(Boolean);
  }

  function side(name, f, slot) {
    return el("figure", {}, [
      el("figcaption", { class: "l", text: name }),
      el("div", { class: "frame", title: f.comp, style: `aspect-ratio:${f.width} / ${f.height};--shape:${f.width / f.height}` },
        [Pics.of(`comp:${f.id}`, `check/${slot}`)])
    ]);
  }

  /* One format: the comp small, and what this came out at in it. Coral
     where that is over the line. */
  function format(item, f, on) {
    const percent = (item.fit || {})[f.comp];
    const known = typeof percent === "number";
    const bad = known && (item.issue === "enlarged"
      ? percent > state.data.thresholds.footage
      : percent < state.data.thresholds.text);
    return el("button", { class: `format${bad ? " bad" : ""}${on ? " on" : ""}`, type: "button", title: f.comp,
      "aria-pressed": on ? "true" : "false",
      onclick: () => { state.comp = f.comp; App.repaint(); } }, [
      el("span", { class: "frame", style: `aspect-ratio:${f.width} / ${f.height};--shape:${f.width / f.height}` },
        [Pics.of(`comp:${f.id}`, `check/small/${f.id}`)]),
      el("b", { text: formatName(f) }),
      known ? el("span", { class: "mn", text: `${Math.round(percent)}%` }) : null
    ]);
  }

  /* "9x16" where the name says so, and the size where it does not. */
  function formatName(f) {
    const m = String(f.master.comp).match(/(?:^|_)([\d.]+x[\d.]+)(?:_|$)/);
    return m ? m[1] : `${f.width}×${f.height}`;
  }

  function compare(item) {
    const master = state.data.masterText && state.data.masterText[item.variable];
    return el("div", { class: "bx compare" }, [
      label("Master"),
      el("div", { class: "l", text: item.market }),
      el("span", { class: "words was", text: master || "—" }),
      el("span", { class: "words", text: item.text || "—" })
    ]);
  }

  /* What can be done, the main one first and the only one in lime. With
     a file missing that is getting one; otherwise it is Accept. */
  function actionsFor(item) {
    const none = item.issue === "missing-file" || item.issue === "missing-comp";
    const accept = button(item.accepted ? "Accepted" : "Accept", {
      kind: none || item.accepted ? "" : "pri",
      title: item.accepted ? "Press to flag it again" : null,
      onclick: () => toggleAccept(item)
    });
    /* The comp being looked at. A market whose comps are gone has none,
       and then the button says so by being off rather than by doing
       nothing when pressed. */
    const frames = framesOf(item);
    const comp = state.comp || item.worstComp || (frames[0] && frames[0].comp);
    const open = button("Open comp", { disabled: !comp, onclick: () => openComp_(comp, item.variable) });
    const edit = (text) => button(text, { kind: none ? "pri" : "", onclick: () => goEdit(item) });

    if (item.issue === "missing-comp") return [edit("Choose another"), accept, open];
    if (item.issue === "missing-file") return [edit("Add file"), accept, open];
    if (item.issue === "enlarged") return [accept, edit(item.type === "Pre-comp" ? "Swap pre-comp" : "Replace file"), open];
    if (item.issue === "scaled") {
      return [accept, edit("Edit text"), button("Change settings", { onclick: () => goSettings(item) }), open];
    }
    return [accept, edit("Edit text"), open];
  }

  function footnoteFor(item) {
    if (item.type === "Pre-comp") {
      return "Accept hides this until another pre-comp is chosen.";
    }
    if (item.issue === "enlarged") {
      return "Replace file opens the files for this variable. Accept keeps this one, and the item comes back if the file changes.";
    }
    if (item.issue === "missing-file") {
      return `Add file opens the files for this variable: in the project, on disk or from a link. Accept keeps the master's file instead, and the item comes back if the content changes.`;
    }
    if (item.issue === "scaled") {
      return "Accept hides the item until the text changes. Edit text opens it in Content, and Change settings opens this variable's settings in Connect.";
    }
    return `Accept keeps the master's words for ${item.market}. The item comes back if the content changes.`;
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
    pick(null);
    Content.openAt(item.market, item.variable);
    App.goToTab("content");
  }

  function goSettings(item) {
    pick(null);
    Connect.settingsNext(item.variable);
    App.goToStep("connect");
  }

  /* ---------- footer ---------- */

  function footer() {
    if (!state.data) return { status: null, actions: [] };

    if (state.item && current()) {
      const items = state.data.items;
      const at = items.findIndex((i) => i.key === state.item);
      const left = items.filter((i) => !i.accepted).length;
      return {
        status: { state: "ink", text: `${at + 1} of ${items.length}` },
        actions: [
          button("Previous", { disabled: at <= 0,
            onclick: () => { pick(items[at - 1].key); App.repaint(); } }),
          button("Next item", { disabled: at >= items.length - 1,
            onclick: () => { pick(items[at + 1].key); App.repaint(); } }),
          /* the list is on screen too, so the way on is as well; lime
             once nothing else is */
          WIDE.matches ? button("Next: Export", { kind: left ? "" : "pri", arrow: true, onclick: () => App.goToTab("export") }) : null
        ].filter(Boolean)
      };
    }

    const total = state.data.items.length;
    const accepted = state.data.items.filter((i) => i.accepted).length;
    return {
      status: total
        ? { state: accepted === total ? "ok" : "warn", text: `${accepted} of ${total} accepted` }
        : { state: "ok", text: "Nothing flagged" },
      actions: [button("Next: Export", { kind: "pri", arrow: true, onclick: () => App.goToTab("export") })]
    };
  }

  return { load, render, footer, onEnter, screen, flagCount, counted, title: "Check" };
})();
