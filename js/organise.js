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
    picking: null        /* {market} while the font chooser is open, else null */
  };

  async function load() {
    const [checks, fonts, settings] = await Promise.all([
      Bridge.call("organiseChecks"),
      Bridge.call("installedFonts"),
      Bridge.call("fontSettings")
    ]);

    state.error = !checks.ok ? checks.error : null;
    state.checks = checks.ok ? checks.data : null;
    state.fonts = fonts.ok ? fonts.data : { available: false, why: fonts.error, families: [] };
    state.settings = settings.ok ? settings.data : { defaultFont: null, marketFonts: {} };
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
      body.appendChild(fontChooser());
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
      children.push(el("div", { class: "msg bad" }, [
        el("b", { text: "Fonts cannot be listed here. " }),
        state.fonts.why || "This version of After Effects cannot list installed fonts from a script."
      ]));
    } else {
      children.push(select(defaultFont, {
        placeholder: "Choose a font",
        onclick: () => openChooser(null)
      }));
    }

    children.push(gap(3), label("Market fonts"), gap());

    if (markets.length === 0) {
      children.push(note("No market fonts yet. Markets not listed use the default font."));
    } else {
      markets.forEach((market, i) => {
        children.push(row({
          as: "button",
          text: "",
          meta: marketFonts[market],
          last: i === markets.length - 1,
          onclick: () => openChooser(market)
        }));
        /* the market code is mono, the name is not */
        const node = children[children.length - 1];
        clear(node.querySelector(".label"));
        node.querySelector(".label").append(
          el("span", { class: "mn", text: market, style: "font-weight:600;margin-right:10px" }),
          document.createTextNode(marketName(market))
        );
      });
    }

    if (state.fonts.available) {
      children.push(el("div", { class: "row-end" }, [
        button("+ Add market font", { small: true, onclick: () => openChooser("") })
      ]));
    }
    children.push(gap(2), note("Markets not listed use the default font."));

    return el("div", {}, children);
  }

  /* ---------- choosing a font ---------- */

  function openChooser(market) {
    state.picking = { market, query: "", chosen: null };
    App.repaint();
  }

  function fontChooser() {
    const pick = state.picking;
    const forMarket = pick.market !== null && pick.market !== "";
    const families = state.fonts.families.filter((f) =>
      f.family.toLowerCase().includes(pick.query.toLowerCase()));

    const list = families.slice(0, 40).map((f) => {
      const node = row({
        as: "button",
        text: f.family,
        meta: f.style,
        onclick: () => { pick.chosen = f.family; App.repaint(); }
      });
      return f.family === pick.chosen ? selected(node) : node;
    });

    return el("div", {}, [
      heading("Choose a font",
              forMarket ? `For ${marketName(pick.market)} (${pick.market}).` : "The default font for all connected text."),
      gap(2),
      search("Search installed fonts", (e) => { pick.query = e.target.value; App.repaint(); }),
      gap(2),
      el("div", {}, list.length ? list : [note("No installed font matches that.")]),
      gap(2),
      note("Only installed fonts are listed.")
    ]);
  }

  /* ---------- the footer, which belongs to the step ---------- */

  function footer() {
    if (!state.settings) {
      return { status: null, actions: [] };
    }
    if (state.picking) {
      const pick = state.picking;
      return {
        status: null,
        actions: [
          button("Cancel", { onclick: () => { state.picking = null; App.repaint(); } }),
          button("Use font", {
            kind: "pri",
            disabled: !pick.chosen,
            onclick: () => useFont(pick)
          })
        ]
      };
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
    const forMarket = pick.market !== null && pick.market !== "";
    const answer = forMarket
      ? await Bridge.call("setMarketFont", { market: pick.market, family: pick.chosen })
      : await Bridge.call("setDefaultFont", { family: pick.chosen });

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
