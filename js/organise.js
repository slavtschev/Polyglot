/*
    organise.js  -  Setup step 1.

    Two checks, a suggested folder structure, and the fonts. The checks only
    report: nothing here changes the project except choosing a font.

    The structure is a suggestion and says so. BUILD-BRIEF.md is explicit
    about that, and it is why it is set as a listing rather than as
    something to tick off.
*/

const Organise = (() => {

  const { el, label, row, button, select, search, note, heading, hr, gap, problem, selected, clear } = UI;

  /* The suggestion, with what each folder is for. Lime marks the one
     Polyglot creates, because lime means the system did it. */
  const STRUCTURE = [
    { name: "Assets",    note: "imported files",                   items: ["background.png", "scene.mp4"] },
    { name: "Precomps",  note: "comps used inside other comps",    items: ["bg_loop", "grain"] },
    { name: "Output",    note: "comps you deliver, one per format", items: ["BlackFriday_16x9", "BlackFriday_9x16"] },
    { name: "Localised", note: "created by Polyglot", ours: true,  items: [] }
  ];

  let state = {
    checks: null,
    fonts: null,
    settings: null,
    error: null,
    picking: null,       /* {market} while the font chooser is open, else null */
    naming: null,        /* what the localised comps are called */
    naming_busy: false,
    stored: null,        /* what Polyglot has written into this project */
    forgetting: null,    /* "all" or "some" while the confirm is showing */
    forgot: null,        /* what was, in words */
    chosen: new Set(),   /* the stored items ticked, by id */
    anchor: null,
    made: null,          /* a market just added, to show which row it is */
    opened: {}           /* the kinds of thing unfolded */
  };

  async function load() {
    const [checks, fonts, settings, naming, stored] = await Promise.all([
      Bridge.call("organiseChecks"),
      Bridge.call("installedFonts"),
      Bridge.call("fontSettings"),
      Bridge.call("namingSettings"),
      Bridge.call("storedData")
    ]);
    state.stored = stored.ok ? stored.data : null;

    state.error = !checks.ok ? checks.error : null;
    state.checks = checks.ok ? checks.data : null;
    state.fonts = fonts.ok ? fonts.data : { available: false, why: fonts.error, families: [] };
    state.settings = settings.ok ? settings.data : { defaultFont: null, marketFonts: {} };
    state.naming = naming.ok ? naming.data : null;
  }

  function render(body) {
    clear(body);

    /* The shell paints once before load() has answered, so that the panel
       is never blank while After Effects is being asked. */
    if (!state.settings) {
      body.appendChild(heading("Organise the project",
        "A tidy project makes the next steps easier. Organise it before you continue."));
      body.appendChild(gap(2));
      body.appendChild(note("Reading the project\u2026"));
      return;
    }

    if (state.picking) {
      /* the error belongs above the step being corrected, not on the
         page behind it - a refused font name is read right where it was
         typed */
      body.appendChild(el("div", {}, [
        state.error ? problem(state.error) : null,
        state.error ? gap(2) : null,
        fontChooser()
      ]));
      return;
    }
    body.appendChild(el("div", {}, [
      heading("Organise the project",
              "A tidy project makes the next steps easier. Organise it before you continue."),
      state.error ? gap(2) : null,
      state.error ? problem(state.error, "Polyglot could not read the project.") : null,
      gap(2),
      state.checks ? checksSection() : null,
      hr(),
      structureSection(),
      hr(),
      state.naming ? namingSection() : null,
      state.naming ? hr() : null,
      fontsSection(),
      state.stored ? hr() : null,
      state.stored ? storedSection() : null
    ]));
  }

  /* ---------- what is stored ---------- */

  /* Polyglot's own data lives in the project file, so a project that
     was saved from another one carries it. Shown rather than hidden,
     item by item, and any of it can be forgotten on its own: one
     market's words, a preset nobody uses, the files a variable
     collected. */
  const KINDS = [
    { kind: "variable", label: "Variables" },
    { kind: "output",   label: "Output comps" },
    { kind: "content",  label: "Content, by market" },
    { kind: "files",    label: "Files collected, by variable" },
    { kind: "font",     label: "Fonts" },
    { kind: "preset",   label: "Export presets" },
    { kind: "market",   label: "Markets you added" },
    { kind: "accepted", label: "Check" }
  ];

  function idOf(item) {
    return `${item.kind}\u0000${item.key}`;
  }

  function storedSection() {
    const d = state.stored;
    const items = d.items || [];
    const chosen = items.filter((i) => state.chosen.has(idOf(i)));

    return el("div", {}, [
      heading("What Polyglot has stored", `In ${d.project}, inside the project file itself. Tick anything it should forget.`),
      gap(2),
      state.forgot
        ? el("div", { class: "msg ok" }, [el("b", { text: "Forgotten. " }), state.forgot])
        : null,
      state.forgot ? gap(2) : null,
      items.length
        ? el("div", { class: "bx stored" }, KINDS.map((k) => storedKind(k, items)))
        : note("Nothing yet."),
      gap(2),
      state.forgetting ? forgetConfirm(chosen) : (items.length
        ? el("div", { class: "chips" }, [
            button(chosen.length ? `Forget ${chosen.length} item${chosen.length === 1 ? "" : "s"}…` : "Forget chosen…", {
              small: true, disabled: !chosen.length,
              onclick: () => { state.forgetting = "some"; App.repaint(); showConfirm(); }
            }),
            chosen.length
              ? button("Clear", { small: true, kind: "gh", onclick: () => { state.chosen.clear(); App.repaint(); } })
              : null,
            el("span", { style: "margin-left:auto" }, [
              button("Forget everything…", { small: true, kind: "gh",
                onclick: () => { state.forgetting = "all"; App.repaint(); showConfirm(); } })
            ])
          ])
        : null),
      gap(2),
      note("Save As and Collect Files carry this with the project, which is what keeps a copy working — and what makes a copy start with the original's content.")
    ]);
  }

  /* One kind of thing: the box ticks all of them, the rest of the line
     unfolds it. */
  function storedKind(k, items) {
    const mine = items.filter((i) => i.kind === k.kind);
    if (!mine.length) return null;
    const on = mine.filter((i) => state.chosen.has(idOf(i))).length;
    const open = !!state.opened[k.kind];

    return el("div", {}, [
      el("div", { class: "tr" }, [
        box(on === mine.length ? "on" : (on ? "part" : ""), `All of ${k.label}`, () => {
          for (const i of mine) {
            if (on === mine.length) state.chosen.delete(idOf(i)); else state.chosen.add(idOf(i));
          }
          state.forgetting = null;
          App.repaint();
        }),
        el("button", {
          class: "open", type: "button", "aria-expanded": open ? "true" : "false",
          onclick: () => { state.opened[k.kind] = !open; App.repaint(); }
        }, [
          el("span", { class: "nm folder", text: k.label }),
          el("span", { class: "m", text: on ? `${on} of ${mine.length}` : String(mine.length) }),
          el("span", { class: `turn${open ? " open" : ""}` }, [UI.chevron()])
        ])
      ]),
      open ? el("div", { class: "kids" }, mine.map((i) => storedItem(i, mine))) : null
    ]);
  }

  function storedItem(item, siblings) {
    const id = idOf(item);
    const on = state.chosen.has(id);
    return el("button", {
      class: "tr", type: "button", role: "checkbox", "aria-checked": on ? "true" : "false",
      onclick: (e) => {
        if (e.shiftKey && state.anchor) {
          for (const i of UI.between(siblings.map(idOf), state.anchor, id)) state.chosen.add(i);
        } else if (on) state.chosen.delete(id); else state.chosen.add(id);
        state.anchor = id;
        state.forgetting = null;
        App.repaint();
      }
    }, [
      el("span", { class: `ck${on ? " on" : ""}` }),
      el("span", { class: "nm", text: item.label }),
      el("span", { class: "m", text: item.detail })
    ]);
  }

  function box(mark, says, onclick) {
    return el("button", { class: `ck ${mark}`.trim(), type: "button", role: "checkbox",
      "aria-checked": mark === "on" ? "true" : (mark === "part" ? "mixed" : "false"),
      "aria-label": says, onclick });
  }

  /* The question opens at the foot of a long page: bring all of it up,
     buttons included, rather than leave the answer below the fold. */
  function showConfirm() {
    /* after the paint, which puts the page back where it was */
    setTimeout(() => {
      const box = document.querySelector("#body .forget-ask");
      if (box) box.scrollIntoView({ block: "nearest" });
    }, 0);
  }

  function forgetConfirm(chosen) {
    const all = state.forgetting === "all";
    const marked = chosen.filter((i) => i.kind === "variable").length;
    return el("div", { class: "forget-ask" }, [
      el("div", { class: "msg bad" }, [
        el("b", { text: all ? "Everything stored, all of it. "
          : `${chosen.map((i) => i.label).slice(0, 6).join(", ")}${chosen.length > 6 ? ` and ${chosen.length - 6} more` : ""}. ` }),
        "Comps, folders and files stay exactly where they are — this forgets, it does not delete.",
        all ? " Setup starts from nothing afterwards."
          : (marked ? ` Layers keep the ${marked === 1 ? "variable's mark" : "variables' marks"}, so adding the same name again connects them again.` : "")
      ]),
      gap(2),
      el("div", { class: "chips" }, [
        button(all ? "Forget it all" : `Forget ${chosen.length}`, { kind: "dg", small: true,
          onclick: () => (all ? forgetEverything() : forgetChosen(chosen)) }),
        button("Keep", { small: true, onclick: () => { state.forgetting = null; App.repaint(); } })
      ])
    ]);
  }

  async function forgetChosen(chosen) {
    const answer = await Bridge.call("forgetStored", {
      items: chosen.map((i) => ({ kind: i.kind, key: i.key }))
    });
    await forgotten(answer, chosen.length === 1 ? `${chosen[0].label} is gone.` : `${chosen.length} items are gone.`);
  }

  async function forgetEverything() {
    await forgotten(await Bridge.call("forgetEverything"), "Setup starts from nothing.");
  }

  async function forgotten(answer, said) {
    state.forgetting = null;
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    state.chosen.clear();
    state.anchor = null;
    state.forgot = said;
    /* the tabs and the strip read the store as well */
    await App.refresh();
  }

  /* The chooser is a screen of its own, so it opens at its top. Drawn
     as part of the page it kept the page's scroll, and since Fonts is
     far down that page it opened in the middle of the list. */
  function screen() {
    return state.picking ? `fonts:${state.picking.stage}` : "";
  }

  /* The cursor waits in the screen's first field. */
  function focusFirst() {
    setTimeout(() => {
      const field = document.querySelector("#body input");
      if (field) field.focus();
    }, 0);
  }

  function onEnter() {
    state.picking = null;
    state.forgot = null;
    state.forgetting = null;
    state.chosen.clear();
  }

  /* ---------- the two checks ---------- */

  function checksSection() {
    const c = state.checks;
    return el("div", {}, [
      label("Checks"),
      gap(),
      row({
        state: c.inFolders.passed ? "ok" : "warn",
        text: "Items are inside folders",
        meta: c.inFolders.passed
          ? "all in folders"
          : `${c.inFolders.loose} at the top level`,
        metaTone: c.inFolders.passed ? "" : "c"
      }),
      row({
        state: c.clearNames.passed ? "ok" : "warn",
        text: "Comps have clear names",
        meta: c.clearNames.passed ? "all named" : c.clearNames.items.slice(0, 2).join(", "),
        metaTone: c.clearNames.passed ? "" : "c",
        last: true
      })
    ]);
  }

  /* ---------- the suggestion ---------- */

  function structureSection() {
    const lines = [];
    for (const folder of STRUCTURE) {
      lines.push(el("div", { class: "f" }, [
        `${folder.name} /`,
        el("span", { class: `c${folder.ours ? " k" : ""}`, text: `  # ${folder.note}` })
      ]));
      for (const item of folder.items) {
        lines.push(el("div", { class: "i", text: item }));
      }
    }
    return el("div", {}, [
      label("Suggested folder structure"),
      gap(),
      el("div", { class: "bx tree" }, lines),
      gap(),
      note("One way to organise. Use your own structure if you prefer.")
    ]);
  }

  /* ---------- what the localised comps are called ---------- */

  function namingSection() {
    const n = state.naming;
    const shown = n.preview.map((p) => ({ from: p.from, to: nameWith(p.from, n.place) }));

    return el("div", {}, [
      label("Names of the localised comps"),
      gap(),
      el("div", { class: "sg", style: "display:inline-flex" }, [
        choice("Prefix", "prefix", n.place),
        choice("Suffix", "suffix", n.place)
      ]),
      gap(2),
      /* The project's own comps, not an invented example: the answer to
         "what will this do to mine" should be on the screen. */
      /* Two lines per comp. A localised name is long - the market code
         on top of a format on top of a campaign - and on a 460px panel
         one line of it either scrolls sideways or is read as truncated. */
      shown.length
        ? el("div", { class: "bx tree rename" }, shown.map((p) =>
            el("div", { class: "pr" }, [
              el("div", { class: "was", text: p.from }),
              el("div", { class: "now", text: `\u2192 ${p.to}` })
            ])))
        : note("Choose the output comps first and this shows what they will be called."),
      n.localised ? gap(2) : null,
      n.localised
        ? note(`${n.localised} comp${n.localised === 1 ? "" : "s"} ${n.localised === 1 ? "has" : "have"} already been made. Changing this renames ${n.localised === 1 ? "it" : "them"}, because Polyglot finds a localised comp by its name and two schemes in one project would leave half of them unfindable.`)
        : null
    ]);
  }

  function choice(text, value, current) {
    return el("button", {
      class: value === current ? "on" : "",
      type: "button",
      text,
      disabled: state.naming_busy,
      onclick: () => setNaming(value)
    });
  }

  /* The panel works out the preview itself, so moving the toggle shows
     the answer without a trip to After Effects for every press. */
  function nameWith(base, place) {
    /* A strip is only ever carried, never set: see host/localise.jsx. */
    let stem = String(base);
    const what = String(state.naming.strip || "");
    if (what && stem.length > what.length &&
        stem.substring(0, what.length).toLowerCase() === what.toLowerCase()) {
      stem = stem.substring(what.length);
    }
    const market = state.naming.market;
    return place === "suffix" ? `${stem}_${market}` : `${market}_${stem}`;
  }

  async function setNaming(place) {
    state.naming_busy = true;
    App.repaint();
    const answer = await Bridge.call("setNaming", { place });
    state.naming_busy = false;
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    state.error = null;
    await load();
    App.repaint();
  }

  /* ---------- fonts ---------- */

  function fontsSection() {
    const { defaultFont, marketFonts } = state.settings;
    /* the project's own markets are here with or without a font: this is
       where they are made, so this is where they are seen */
    const own = Markets.all().filter((m) => m.own).map((m) => m.code);
    const markets = [...new Set([...Object.keys(marketFonts), ...own])].sort();

    const children = [
      heading("Fonts and markets", "Fonts are used for all connected text. A market can have its own."),
      gap(2),
      label("Default font"),
      gap()
    ];

    if (!state.fonts.available) {
      children.push(
        el("div", { class: "msg bad" }, [
          el("b", { text: "Fonts cannot be listed here. " }),
          state.fonts.why || "This version of After Effects cannot list installed fonts from a script."
        ]),
        gap()
      );
    }

    /* A font can still be named by hand where it cannot be picked, so
       the control is offered either way. */
    children.push(el("div", { class: "pair" }, [
      select(defaultFont, {
        placeholder: state.fonts.available ? "Choose a font" : "Name a font",
        onclick: () => openChooser(null)
      }),
      defaultFont
        ? button("Remove", { small: true, kind: "gh", onclick: clearDefaultFont })
        : null
    ]));
    children.push(gap(),
      note(defaultFont
        ? "Every connected text layer is set in this font, in the weight it was designed in where the family has one. A market below can use a different one."
        : "Without a default font Polyglot writes the words and leaves each layer in the font it already has."));

    children.push(gap(3), label("Markets"), gap());

    if (markets.length === 0) {
      children.push(note("No market fonts yet. Markets not listed use the default font."));
    } else {
      markets.forEach((market, i) => {
        children.push(fontRow(market, marketFonts[market] || null, i === markets.length - 1));
      });
    }

    children.push(el("div", { class: "row-end" }, [
      button("+ Market font", { small: true, title: "Give a market a font of its own", onclick: () => openChooser("") }),
      button("+ New market", { small: true, title: "Add a market Polyglot does not list", onclick: () => openMaker("") })
    ]));
    children.push(gap(2), note("Markets not listed use the default font."));

    return el("div", {}, children);
  }

  /* One market's font: the market, the font it is set in, and the two
     things you can do to it. Changing it is the row; taking it off is a
     button of its own, because hunting for Remove inside the chooser is
     not an answer to "how do I undo this". */
  function fontRow(market, font, last) {
    /* a market made here goes when it is removed, until it has comps */
    const goes = Markets.isOwn(market) && !(state.settings.markets || []).includes(market);
    return el("div", { class: `r${last ? " last" : ""}${state.made === market ? " fresh" : ""}` }, [
      el("button", { class: "lk", type: "button", onclick: () => openChooser(market) }, [
        el("span", { class: "mn", text: market, style: "font-weight:600;margin-right:10px" }),
        document.createTextNode(marketName(market))
      ]),
      el("span", { class: "m", text: font || "default font" }),
      goes
        ? button("Remove", { small: true, kind: "gh", title: `Remove the market ${market} from this project`, onclick: () => removeMarket(market) })
        : (font ? button("Remove", { small: true, kind: "gh", title: `Set ${market} in the default font again`, onclick: () => clearMarketFont(market) }) : null)
    ]);
  }

  /* ---------- choosing a font ---------- */

  /* market "" means "a new market font", and that needs the market
     chosen before the font. Anything else is editing a market that
     already has one, or null for the default font, and both go straight
     to the font. */
  function openChooser(market) {
    state.error = null;
    state.picking = {
      market,
      stage: market === "" ? "market" : "font",
      query: "",
      chosen: null,
      making: null         /* {code, name, font} while a market is being made */
    };
    App.repaint();
    focusFirst();
  }

  /* ---------- a new market, with its font ---------- */

  function openMaker(code) {
    state.error = null;
    state.picking = { market: null, stage: "make", query: "", chosen: null,
                      making: { code: code || "", name: "", font: null, busy: false } };
    App.repaint();
    focusFirst();
  }

  function marketMaker(pick) {
    const d = pick.making;
    const why = Markets.whyNot(d.code, d.name);
    const clash = Markets.all().find((m) => m.code.toLowerCase() === d.code.trim().toLowerCase());
    const typed = (key) => (e) => { d[key] = e.target.value; state.error = null; App.repaint(); };
    const go = (e) => { if (e.key === "Enter" && !Markets.whyNot(d.code, d.name)) makeMarket(pick); };

    return el("div", {}, [
      heading("New market", "It joins this project's markets, so Localise offers it too."),
      gap(2),
      el("div", { class: "make-market" }, [
        el("label", {}, [
          el("span", { class: "l", text: "Code" }),
          el("input", { class: "in v mn", type: "text", placeholder: "NORD", maxlength: "12", value: d.code,
            "data-keep-focus": "make:code", oninput: typed("code"), onkeydown: go })
        ]),
        el("label", {}, [
          el("span", { class: "l", text: "Name" }),
          el("input", { class: "in v", type: "text", placeholder: "Nordics", value: d.name,
            "data-keep-focus": "make:name", oninput: typed("name"), onkeydown: go })
        ])
      ]),
      gap(),
      /* why the button is off, once something has been typed */
      note(d.code && why && (d.name || why !== "A market needs a name.") ? why
        : "The code becomes part of every comp name, so keep it short."),
      /* already on the list: the font is what is left to do for it */
      clash ? gap() : null,
      clash ? el("div", { class: "chips" }, [button(`Set a font for ${clash.name}`, { small: true, onclick: () => {
        state.error = null;
        const font = d.font;
        state.picking = { market: clash.code, stage: "font", query: "", chosen: font, making: null };
        App.repaint();
        focusFirst();
      } })]) : null,
      gap(3),
      label("Font"),
      gap(),
      el("div", { class: "pair" }, [
        select(d.font, {
          placeholder: "The default font",
          onclick: () => {
            state.error = null;
            pick.stage = "font";
            pick.query = "";
            pick.chosen = d.font;
            App.repaint();
            focusFirst();
          }
        }),
        d.font ? button("Remove", { small: true, kind: "gh", onclick: () => { d.font = null; App.repaint(); } }) : null
      ]),
      gap(),
      note("Leave it as it is and the market uses the default font. It can be changed at any time.")
    ]);
  }

  /* The market first, then its font. Were the font refused, the market
     would still be there: the row is on the page with the reason above
     it, and the font can be chosen again from it. */
  async function makeMarket(pick) {
    const d = pick.making;
    if (d.busy) return;
    d.busy = true;
    state.error = null;
    App.repaint();

    const code = d.code.trim();
    const made = await Markets.add(code, d.name);
    d.busy = false;
    if (!made.ok) { state.error = made.error; App.repaint(); return; }

    if (d.font) {
      const set = await Bridge.call("setMarketFont", Object.assign({ market: code }, choiceOf(d.font)));
      if (!set.ok) state.error = `${code} was added, but its font was not set. ${set.error}`;
    }
    state.picking = null;
    state.made = code;
    await reload();
    App.repaint();
    state.made = null;
  }

  /* What is shown, read again, with an error that is on screen kept. */
  async function reload() {
    const said = state.error;
    await load();
    state.error = said || state.error;
  }

  function choiceOf(font) {
    return state.fonts.available ? { family: font } : { postScriptName: font };
  }

  async function removeMarket(code) {
    const answer = await Markets.forget(code);
    state.error = answer.ok ? null : answer.error;
    await reload();
    App.repaint();
  }

  /* The markets this project knows, plus the whole catalogue and the
     project's own custom markets, minus those that already have a font
     of their own. This used to be a short hard-coded list of its own,
     which left a market somebody had added nowhere to be found. */
  function marketsToOffer() {
    const taken = state.settings.marketFonts || {};
    const fromProject = state.settings.markets || [];
    const all = new Set([...fromProject, ...Markets.all().map((m) => m.code)]);
    return [...all].filter((m) => !(m in taken)).sort();
  }

  function marketChooser(pick) {
    const codes = marketsToOffer().filter((m) => {
      const q = pick.query.toLowerCase();
      return !q || m.toLowerCase().includes(q) || marketName(m).toLowerCase().includes(q);
    });

    const list = codes.map((code) => {
      const node = row({ as: "button", text: "", onclick: () => {
        pick.market = code;
        pick.stage = "font";
        pick.query = "";
        App.repaint();
        focusFirst();
      } });
      clear(node.querySelector(".label"));
      node.querySelector(".label").append(
        el("span", { class: "mn", text: code, style: "font-weight:600;margin-right:10px" }),
        document.createTextNode(marketName(code))
      );
      return node;
    });

    /* What was typed starts the new market off, where it can be a code. */
    const typed = pick.query.trim();
    const code = Markets.whyNot(typed, "x") === null ? typed.toUpperCase() : "";

    return el("div", {}, [
      heading("Which market?", "The font you choose next is used for this market only."),
      gap(2),
      search("Search markets", (e) => { pick.query = e.target.value; App.repaint(); }, pick.query),
      gap(2),
      el("div", {}, list.length ? list : [note(typed ? `No market matches “${typed}”.` : "Every market Polyglot knows already has a font.")]),
      list.length ? null : gap(2),
      list.length ? null : el("div", { class: "chips" }, [
        button(code ? `+ New market ${code}` : "+ New market", { small: true, onclick: () => openMaker(code) })])
    ]);
  }

  /* each row is drawn in its own font, which is slow by the thousand */
  const SHOWN = 40;

  function fontChooser() {
    const pick = state.picking;
    if (pick.stage === "market") return marketChooser(pick);
    if (pick.stage === "make") return marketMaker(pick);
    const forMarket = pick.market !== null && pick.market !== "";
    const forWhat = pick.making ? `For ${pick.making.name.trim() || pick.making.code.trim() || "the new market"}.`
      : forMarket
      ? `For ${marketName(pick.market)} (${pick.market}).`
      : "The default font for all connected text.";

    if (!state.fonts.available) {
      return fontByName(pick, forWhat);
    }

    const families = state.fonts.families.filter((f) =>
      f.family.toLowerCase().includes(pick.query.toLowerCase()));

    const inUse = fontsInUse();
    const sample = specimenFor(pick.market);
    const list = families.slice(0, SHOWN).map((f) => {
      const node = row({
        as: "button",
        text: f.family,
        /* the specimen, not the style: the question being asked is
           whether this face has the characters the market needs, and
           "Regular" never answered it */
        meta: sample,
        metaTone: "spec",
        onclick: () => { pick.chosen = f.family; App.repaint(); }
      });
      /* drawn in the font itself, so the row is the answer */
      const m = node.querySelector(".m");
      if (m) { m.style.fontFamily = `"${f.family}", var(--font-sans)`; }
      return f.family === pick.chosen ? selected(node) : node;
    });

    return el("div", {}, [
      heading("Choose a font", forWhat),
      gap(2),
      /* first, and staying put: two thousand families are searched, not
         scrolled */
      el("div", { class: "stay" }, [
        search("Search installed fonts", (e) => { pick.query = e.target.value; App.repaint(); }, pick.query)]),
      gap(2),
      inUse.length && !pick.query ? label("Already in this project") : null,
      inUse.length && !pick.query ? gap() : null,
      inUse.length && !pick.query
        ? el("div", {}, inUse.map((u, i) => {
            const node = row({
              as: "button",
              text: u.font,
              meta: u.where,
              last: i === inUse.length - 1,
              onclick: () => { pick.chosen = u.font; App.repaint(); }
            });
            return u.font === pick.chosen ? selected(node) : node;
          }))
        : null,
      inUse.length && !pick.query ? gap(3) : null,
      inUse.length && !pick.query ? label("Installed fonts") : null,
      inUse.length && !pick.query ? gap() : null,
      el("div", {}, list.length ? list : [note("No installed font matches that.")]),
      gap(2),
      note(families.length > SHOWN
        ? `The first ${SHOWN} of ${families.length}. Search to find the others.`
        : "Only installed fonts are listed.")
    ]);
  }

  /* The fonts this project already uses, and what uses them.

     A font set for one market is a perfectly good default, and a
     default is a perfectly good market font. Nothing stopped either
     before - the list simply never said so, and a name picked out of
     two thousand installed families does not look like the same
     decision twice. */
  function fontsInUse() {
    const { defaultFont, marketFonts } = state.settings;
    const order = [];
    const where = {};

    const add = (font, used) => {
      if (!font) return;
      if (!where[font]) { where[font] = []; order.push(font); }
      where[font].push(used);
    };

    add(defaultFont, "default");
    for (const market of Object.keys(marketFonts || {}).sort()) {
      add(marketFonts[market], market);
    }
    return order.map((font) => ({ font, where: where[font].join(", ") }));
  }

  /* Where After Effects cannot list fonts, it can still be told one.
     It takes the PostScript name - no spaces, ArialMT rather than Arial.

     The host tries the name on a throwaway layer, which catches one
     thing only: a name After Effects refuses outright. It cannot tell
     whether the font is installed - After Effects accepts a name it has
     never heard of and substitutes a face when it draws - so the note
     says so rather than implying a check that is not happening.

     The field is not repainted as it is typed: that would take the
     cursor out of it on every keystroke. The value is read when the
     button is pressed instead. */
  function fontByName(pick, forWhat) {
    const input = el("input", {
      class: "in v",
      type: "text",
      placeholder: "PostScript name, e.g. ArialMT",
      value: pick.chosen || ""
    });
    pick.input = input;
    const inUse = fontsInUse();

    return el("div", {}, [
      heading("Name the font", forWhat),
      gap(2),
      label("PostScript name"),
      gap(),
      input,
      inUse.length ? gap() : null,
      inUse.length
        ? el("div", { class: "chips" }, [
            el("span", { class: "l", style: "margin-right:4px", text: "In this project" }),
            ...inUse.map((u) => button(u.font, {
              small: true,
              /* the same name again, without retyping it: a font one
                 market uses is often the one the next market wants */
              onclick: () => { input.value = u.font; input.focus(); }
            }))
          ])
        : null,
      gap(2),
      note("This version of After Effects cannot list the fonts installed on " +
           "this computer, so the font has to be named. After Effects wants " +
           "the PostScript name, which has no spaces in it: Arial is ArialMT, " +
           "Helvetica Neue Bold is HelveticaNeue-Bold."),
      gap(),
      note("Polyglot cannot tell whether that font is installed: this " +
           "version of After Effects does not say. If the name is wrong, " +
           "After Effects quietly draws a different face, so check one " +
           "localised comp by eye.")
    ]);
  }

  /* ---------- the footer, which belongs to the step ---------- */

  function footer() {
    if (!state.settings) {
      return { status: null, actions: [] };
    }
    if (state.picking) {
      const pick = state.picking;
      const cancel = button("Cancel", {
        onclick: () => {
          state.error = null;
          /* back out of the font to the market it was for */
          if (pick.making && pick.stage === "font") pick.stage = "make"; else state.picking = null;
          App.repaint();
        }
      });

      /* choosing the market is a step of its own: nothing to confirm,
         picking one moves on */
      if (pick.stage === "market") {
        return { status: null, actions: [cancel] };
      }

      if (pick.stage === "make") {
        const d = pick.making;
        return { status: null, actions: [cancel, button(d.busy ? "Adding…" : "Add market", {
          kind: "pri", disabled: d.busy || !!Markets.whyNot(d.code, d.name), onclick: () => makeMarket(pick) })] };
      }

      const actions = [cancel];
      const current = (state.settings.marketFonts || {})[pick.market];
      if (pick.market && current) {
        actions.push(button("Use default", { title: "Set this market in the default font again", onclick: () => clearMarketFont(pick.market) }));
      }
      actions.push(button("Use font", {
        kind: "pri",
        disabled: state.fonts.available ? !pick.chosen : false,
        onclick: () => useFont(pick)
      }));
      return { status: null, actions };
    }

    const c = state.checks;
    const toLookAt = c ? [c.inFolders.passed, c.clearNames.passed].filter((p) => !p).length : 0;

    return {
      status: c
        ? {
            state: toLookAt ? "warn" : "ok",
            text: toLookAt
              ? `${toLookAt} check${toLookAt === 1 ? "" : "s"} to look at`
              : "Both checks passed"
          }
        : null,
      actions: [button("Next: Outputs", { kind: "pri", arrow: true, onclick: () => App.goToStep("outputs") })]
    };
  }

  async function useFont(pick) {
    state.error = null;
    const forMarket = pick.market !== null && pick.market !== "";
    const byName = !state.fonts.available;
    const typed = byName && pick.input ? pick.input.value.trim() : "";

    if (byName && !typed) {
      state.error = "Polyglot needs the font's PostScript name.";
      App.repaint();
      return;
    }

    /* a market still being made has nowhere to keep it yet */
    if (pick.making) {
      pick.making.font = byName ? typed : pick.chosen;
      pick.stage = "make";
      App.repaint();
      return;
    }

    const choice = choiceOf(byName ? typed : pick.chosen);
    const answer = forMarket
      ? await Bridge.call("setMarketFont", Object.assign({ market: pick.market }, choice))
      : await Bridge.call("setDefaultFont", choice);

    if (!answer.ok) {
      /* the name stays in the field so it can be corrected rather than
         retyped */
      state.error = answer.error;
      if (byName) {
        pick.chosen = typed;
        App.repaint();
        return;
      }
    } else {
      state.settings = await currentSettings();
    }
    state.picking = null;
    App.repaint();
  }

  /* Sending no font at all is how the host is told to forget one. */
  async function clearMarketFont(market) {
    const answer = await Bridge.call("setMarketFont", { market });
    if (!answer.ok) {
      state.error = answer.error;
    } else {
      state.settings = await currentSettings();
    }
    state.picking = null;
    App.repaint();
  }

  async function clearDefaultFont() {
    const answer = await Bridge.call("setDefaultFont", {});
    if (!answer.ok) {
      state.error = answer.error;
    } else {
      state.settings = await currentSettings();
    }
    state.picking = null;
    App.repaint();
  }

  async function currentSettings() {
    const answer = await Bridge.call("fontSettings");
    return answer.ok ? answer.data : state.settings;
  }

  /* A few characters a market's language actually needs, so a font
     without them shows it. The board draws this column as a specimen
     set in the font itself; "Regular" told nobody anything.

     Latin markets get the accented characters that catch a thin
     webfont; the others get their own script. */
  const SPECIMENS = {
    BG: "Аа Бб Чч", GR: "Αα Ββ Γγ", JP: "Aa あア漢", KR: "Aa 가나다",
    CN: "Aa 汉字体", IL: "Aa אבג", SA: "Aa أبج", TR: "Aa Çğİşü",
    PL: "Aa Ąćęłż", DE: "Aa Äöüß", AT: "Aa Äöüß", SE: "Aa Åäö",
    DK: "Aa Æøå", NO: "Aa Æøå", FI: "Aa Äöå", FR: "Aa Éèçà",
    ES: "Aa Ññáé", MX: "Aa Ññáé", IT: "Aa Àèìòù", NL: "Aa Ëïĳ"
  };

  function specimenFor(market) {
    if (market && SPECIMENS[market]) {
      return SPECIMENS[market];
    }
    return "Aa Bb Cc";
  }

  function marketName(code) {
    return Markets.nameOf(String(code));
  }

  return { load, render, footer, onEnter, screen, title: "Organise" };
})();
