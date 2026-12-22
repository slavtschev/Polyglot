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
    strip: null,         /* the prefix field while it is being edited */
    naming_busy: false
  };

  async function load() {
    const [checks, fonts, settings, naming] = await Promise.all([
      Bridge.call("organiseChecks"),
      Bridge.call("installedFonts"),
      Bridge.call("fontSettings"),
      Bridge.call("namingSettings")
    ]);

    state.error = !checks.ok ? checks.error : null;
    state.checks = checks.ok ? checks.data : null;
    state.fonts = fonts.ok ? fonts.data : { available: false, why: fonts.error, families: [] };
    state.settings = settings.ok ? settings.data : { defaultFont: null, marketFonts: {} };
    state.naming = naming.ok ? naming.data : null;
    state.strip = null;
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
      fontsSection()
    ]));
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
    const strip = state.strip === null ? n.strip : state.strip;
    const shown = n.preview.map((p) => ({ from: p.from, to: nameWith(p.from, n.place, strip) }));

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
      gap(2),
      stripField(strip),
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
      onclick: () => setNaming(value, state.strip === null ? state.naming.strip : state.strip)
    });
  }

  /* The master's own prefix. Suggested rather than asked for: a project
     that puts MASTER_ on one output puts it on all of them, and that is
     something Polyglot can see for itself. */
  function stripField(strip) {
    const suggestion = state.naming.suggestion;
    const field = el("input", {
      class: "in v mn", type: "text", value: strip,
      placeholder: "Nothing to remove",
      "aria-label": "Remove from the start of the name",
      "data-keep-focus": "naming:strip",
      oninput: (e) => { state.strip = e.target.value; App.repaint(); }
    });

    return el("div", {}, [
      el("div", { class: "l", style: "margin-bottom:8px", text: "Remove from the start" }),
      el("div", { class: "pair" }, [
        field,
        button(state.naming_busy ? "\u2026" : "Apply", {
          small: true,
          disabled: state.naming_busy || strip === state.naming.strip,
          onclick: () => setNaming(state.naming.place, strip)
        })
      ]),
      suggestion && suggestion !== strip
        ? el("div", { class: "chips", style: "margin-top:10px" }, [
            el("span", { class: "m", text: `Every output starts with ${suggestion}` }),
            button(`Remove ${suggestion}`, { small: true, kind: "gh",
              onclick: () => setNaming(state.naming.place, suggestion) })
          ])
        : null,
      strip
        ? null
        : el("div", { class: "m", style: "margin-top:8px", text: "A master called MASTER_BlackFriday becomes SE_MASTER_BlackFriday unless the old prefix comes off." })
    ]);
  }

  /* The panel works out the preview itself, so moving the toggle shows
     the answer without a trip to After Effects for every press. */
  function nameWith(base, place, strip) {
    let stem = String(base);
    const what = String(strip || "");
    if (what && stem.length > what.length &&
        stem.substring(0, what.length).toLowerCase() === what.toLowerCase()) {
      stem = stem.substring(what.length);
    }
    const market = state.naming.market;
    return place === "suffix" ? `${stem}_${market}` : `${market}_${stem}`;
  }

  async function setNaming(place, strip) {
    state.naming_busy = true;
    App.repaint();
    const answer = await Bridge.call("setNaming", { place, strip });
    state.naming_busy = false;
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    state.error = null;
    state.strip = null;
    await load();
    App.repaint();
  }

  /* ---------- fonts ---------- */

  function fontsSection() {
    const { defaultFont, marketFonts } = state.settings;
    const markets = Object.keys(marketFonts).sort();

    const children = [
      heading("Fonts", "Used for all connected text. A market can use a different font."),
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

    children.push(gap(3), label("Market fonts"), gap());

    if (markets.length === 0) {
      children.push(note("No market fonts yet. Markets not listed use the default font."));
    } else {
      markets.forEach((market, i) => {
        children.push(fontRow(market, marketFonts[market], i === markets.length - 1));
      });
    }

    children.push(el("div", { class: "row-end" }, [
      button("+ Add market font", { small: true, onclick: () => openChooser("") })
    ]));
    children.push(gap(2), note("Markets not listed use the default font."));

    return el("div", {}, children);
  }

  /* One market's font: the market, the font it is set in, and the two
     things you can do to it. Changing it is the row; taking it off is a
     button of its own, because hunting for Remove inside the chooser is
     not an answer to "how do I undo this". */
  function fontRow(market, font, last) {
    return el("div", { class: `r${last ? " last" : ""}` }, [
      el("button", { class: "lk", type: "button", onclick: () => openChooser(market) }, [
        el("span", { class: "mn", text: market, style: "font-weight:600;margin-right:10px" }),
        document.createTextNode(marketName(market))
      ]),
      el("span", { class: "m", text: font }),
      button("Remove", { small: true, kind: "gh", onclick: () => clearMarketFont(market) })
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
      chosen: null
    };
    App.repaint();
  }

  /* The markets this project knows, plus the ones Polyglot ships names
     for, minus those that already have a font of their own. */
  function marketsToOffer() {
    const taken = state.settings.marketFonts || {};
    const fromProject = state.settings.markets || [];
    const all = new Set([...fromProject, ...Object.keys(NAMES)]);
    return [...all].filter((m) => !(m in taken)).sort();
  }

  function marketChooser(pick) {
    const codes = marketsToOffer().filter((m) => {
      const q = pick.query.toLowerCase();
      return !q || m.toLowerCase().includes(q) || marketName(m).toLowerCase().includes(q);
    });

    const list = codes.slice(0, 40).map((code) => {
      const node = row({ as: "button", text: "", onclick: () => {
        pick.market = code;
        pick.stage = "font";
        pick.query = "";
        App.repaint();
      } });
      clear(node.querySelector(".label"));
      node.querySelector(".label").append(
        el("span", { class: "mn", text: code, style: "font-weight:600;margin-right:10px" }),
        document.createTextNode(marketName(code))
      );
      return node;
    });

    return el("div", {}, [
      heading("Which market?", "The font you choose next is used for this market only."),
      gap(2),
      search("Search markets", (e) => { pick.query = e.target.value; App.repaint(); }, pick.query),
      gap(2),
      el("div", {}, list.length ? list : [note("Every market Polyglot knows already has a font.")]),
      gap(2),
      note("Markets not listed here use the default font.")
    ]);
  }

  function fontChooser() {
    const pick = state.picking;
    if (pick.stage === "market") {
      return marketChooser(pick);
    }
    const forMarket = pick.market !== null && pick.market !== "";
    const forWhat = forMarket
      ? `For ${marketName(pick.market)} (${pick.market}).`
      : "The default font for all connected text.";

    if (!state.fonts.available) {
      return fontByName(pick, forWhat);
    }

    const families = state.fonts.families.filter((f) =>
      f.family.toLowerCase().includes(pick.query.toLowerCase()));

    const inUse = fontsInUse();
    const sample = specimenFor(pick.market);
    const list = families.slice(0, 40).map((f) => {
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
      search("Search installed fonts", (e) => { pick.query = e.target.value; App.repaint(); }, pick.query),
      gap(2),
      el("div", {}, list.length ? list : [note("No installed font matches that.")]),
      gap(2),
      note("Only installed fonts are listed.")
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
        onclick: () => { state.picking = null; App.repaint(); }
      });

      /* choosing the market is a step of its own: nothing to confirm,
         picking one moves on */
      if (pick.stage === "market") {
        return { status: null, actions: [cancel] };
      }

      const actions = [cancel];
      const current = (state.settings.marketFonts || {})[pick.market];
      if (pick.market && current) {
        actions.push(button("Remove", { onclick: () => clearMarketFont(pick.market) }));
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

    const choice = byName ? { postScriptName: typed } : { family: pick.chosen };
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

  /* Only the markets Polyglot knows; the rest arrive with Localise. */
  const NAMES = {
    BG: "Bulgarian", JP: "Japanese", SE: "Swedish", DK: "Danish", DE: "German",
    AT: "Austrian", NL: "Dutch", ES: "Spanish", MX: "Mexican", FR: "French",
    IT: "Italian", NO: "Norwegian", FI: "Finnish", GR: "Greek", PL: "Polish",
    TR: "Turkish", IL: "Hebrew", SA: "Arabic", KR: "Korean", CN: "Chinese"
  };

  function marketName(code) {
    return NAMES[String(code).toUpperCase()] || String(code);
  }

  return { load, render, footer, title: "Organise" };
})();
