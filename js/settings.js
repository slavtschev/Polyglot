/*
    settings.js  -  the fit settings behind Connect.

    Opened from a variable in Connect. What it shows depends on the type:

      Text     one switch: scale down to fit the box. Only paragraph text
               can be scaled, so a point text layer says so instead of
               pretending.
      Footage  fit and video length for every layer. Per layer, a focus
               point while it fills the frame, since that crops, and one
               of nine positions for any other fit.
      Pre-comp the same, without the length.

    A layer that differs from the rest says so in white, so the
    exceptions are visible without opening anything.
*/

const Settings = (() => {

  const { el, label, button, note, heading, hr, gap, problem, clear, selected, append } = UI;

  let state = {
    onClose: null,
    data: null,
    error: null,
    openLayer: null,     /* ref of the layer whose exception is open */
    variable: null,
    busy: false,         /* while the fit switch writes the text again */
    said: null           /* what that write came to */
  };

  function open(variableName, onClose) {
    state.variable = variableName;
    state.onClose = onClose;
    state.data = null;
    state.error = null;
    state.openLayer = null;
    state.busy = false;
    state.said = null;
  }

  async function load() {
    if (!state.variable) return;
    const answer = await Bridge.call("variableSettings", { variable: state.variable });
    state.error = answer.ok ? null : answer.error;
    state.data = answer.ok ? answer.data : null;
  }

  async function reload() {
    await load();
    App.repaint();
  }

  function render(body) {
    clear(body);
    const d = state.data;

    if (!d) {
      append(body,
        heading(state.variable || "Settings", ""),
        gap(2),
        state.error ? problem(state.error) : note("Reading the project…"));
      return;
    }

    append(body,
      el("div", {}, [
        el("div", { style: "display:flex;align-items:center;gap:10px" }, [
          el("h2", { class: "t", text: d.variable }),
          el("span", { class: "tg", text: d.type })
        ]),
        el("p", { class: "s", text:
          `${d.layerCount} layer${d.layerCount === 1 ? "" : "s"}, connected in ${d.connected} of ${d.total} output${d.total === 1 ? "" : "s"}` })
      ]),
      gap(2),
      label("Settings for all layers"),
      forAllSection(d),
      hr(),
      ...footnotesFor(d),
      gap(2),
      label("Layers"),
      gap(),
      d.layers.length ? el("div", {}, d.layers.map((l) => layerRow(d, l))) : note("Not connected to any layer yet."),
      gap(2),
      ...tailNotesFor(d)
    );
  }

  /* ---------- the settings that apply to every layer ---------- */

  function forAllSection(d) {
    if (d.type === "Text") {
      return el("div", {}, [
        el("div", { class: "set" }, [
          el("button", {
            class: `sw${d.forAll.autoScale ? " on" : ""}`,
            type: "button",
            role: "switch",
            "aria-checked": d.forAll.autoScale ? "true" : "false",
            "aria-label": "Scale text down to fit its box",
            disabled: state.busy,
            onclick: () => changeFit(!d.forAll.autoScale)
          }),
          el("span", { text: state.busy ? "Writing\u2026" : "Scale text down to fit its box" })
        ]),
        state.said ? gap(2) : null,
        state.said ? el("div", { class: "msg ok", text: state.said }) : null
      ]);
    }

    return el("div", {}, [
      settingRow("Fit", d.choices.fit, d.forAll.fit, (v) => change({ fit: v })),
      d.type === "Footage"
        ? settingRow("If a video is a different length", d.choices.length, d.forAll.length, (v) => change({ length: v }))
        : null
    ]);
  }

  function settingRow(text, options, value, onPick) {
    return el("div", { class: "set" }, [
      el("span", { text }),
      el("div", { class: "sg" }, options.map((o) =>
        el("button", { class: o === value ? "on" : "", type: "button", text: o, onclick: () => onPick(o) })))
    ]);
  }

  /* The same call Content makes, rather than only writing the setting:
     the fit is worked out as the text is written, so a switch that did
     not write again would leave the comps as they were until somebody
     edited the words. */
  async function changeFit(on) {
    state.busy = true;
    state.said = null;
    App.repaint();

    const answer = await Bridge.call("setTextFit", { variable: state.variable, on });
    state.busy = false;
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }

    const d = answer.data;
    state.said = !d.markets.length
      ? "Saved. No market has text for this yet."
      : `Written again in ${d.markets.length} market${d.markets.length === 1 ? "" : "s"}.`;
    await reload();
  }

  async function change(forAll) {
    const answer = await Bridge.call("setVariableSettings", { variable: state.variable, forAll });
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    await reload();
  }

  /* ---------- the layers, and their exceptions ---------- */

  function layerRow(d, l) {
    const own = describeException(d, l);
    /* nothing is set per layer for text, so those are lines to read
       and not buttons that do nothing */
    const still = d.type === "Text";
    const row = el(still ? "div" : "button", {
      class: "r",
      type: still ? null : "button",
      "aria-expanded": still ? null : (state.openLayer === l.ref ? "true" : "false"),
      onclick: still ? null : () => {
        state.openLayer = state.openLayer === l.ref ? null : l.ref;
        App.repaint();
      }
    }, [
      el("span", { class: "mn", style: "font-weight:600;min-width:46px", text: l.format }),
      el("span", { class: "label", text: l.path ? `${l.path} › ${l.layer}` : l.layer }),
      el("span", { class: `m w${own.own ? " k" : ""}`, text: own.text }),
      still ? null : el("span", { class: `turn${state.openLayer === l.ref ? " open" : ""}` }, [UI.chevron()])
    ]);

    if (state.openLayer !== l.ref) return row;
    return el("div", {}, [selected(row), exceptionFor(d, l)]);
  }

  /* Text says what the layer is, because that decides whether scaling can
     happen at all. Footage says whether this layer differs. */
  function describeException(d, l) {
    if (d.type === "Text") {
      if (l.kind === "paragraph") return { own: false, text: "Paragraph text" };
      if (l.kind === "point") return { own: false, text: "Point text · cannot scale" };
      if (l.kind === "not text") return { own: false, text: "Not a text layer" };
      return { own: false, text: "Missing" };
    }
    if (d.forAll.fit === "Fill") {
      return l.exception
        ? { own: true, text: "Own focus point" }
        : { own: false, text: "Same as above" };
    }
    if (l.exception && l.exception.focus) return { own: true, text: "Own position" };
    const position = (l.exception && l.exception.position) || "middle centre";
    return { own: !!(l.exception && l.exception.position), text: `Position: ${shortPosition(position)}` };
  }

  function shortPosition(p) {
    return p === "middle centre" ? "centre" : p.replace("middle ", "").replace(" centre", "");
  }

  function exceptionFor(d, l) {
    return d.forAll.fit === "Fill" ? focusPicker(l) : positionPicker(l);
  }

  /* A position as the point it stands for, as PGFit.gridFocus has it,
     so what was set for one fit still shows after changing to another. */
  function pointOf(position) {
    const [v, h] = position.split(" ");
    return { x: { left: 0, centre: 0.5, right: 1 }[h], y: { top: 0, middle: 0.5, bottom: 1 }[v] };
  }

  /* The focus point: where in the footage the interesting part is. Click
     the picture to put it somewhere. */
  function focusPicker(l) {
    const own = l.exception || {};
    const focus = own.focus || pointOf(own.position || "middle centre");
    const pic = el("button", {
      class: "focus",
      type: "button",
      style: `aspect-ratio:${l.shows ? `${l.shows.width} / ${l.shows.height}` : "16 / 9"}`,
      "aria-label": "Set the focus point",
      onclick: (e) => {
        const box = e.currentTarget.getBoundingClientRect();
        setException(l, { focus: {
          x: round2((e.clientX - box.left) / box.width),
          y: round2((e.clientY - box.top) / box.height)
        } });
      }
    }, [
      l.shows ? Pics.of(l.shows.path, `focus/${l.ref}`) : null,
      el("i", { style: `left:${focus.x * 100}%; top:${focus.y * 100}%` })
    ]);
    /* the whole picture, whatever its shape, and never a tall one that
       pushes the page away */
    const wide = l.shows ? Math.min(220, Math.round(190 * l.shows.width / l.shows.height)) : 220;

    return el("div", { class: "layer-open" }, [
      el("div", { style: "display:flex;gap:14px;align-items:flex-start" }, [
        el("div", { style: `flex:0 1 ${wide}px;min-width:0` }, [pic]),
        el("div", { style: "flex:1 1 90px;min-width:90px" }, [
          label("Focus point"),
          el("div", { class: "mn", style: "margin-top:6px", text: `${Math.round(focus.x * 100)} %, ${Math.round(focus.y * 100)} %` }),
          el("p", { class: "nt", style: "margin-top:8px", text: "Click what must stay in view. This is the master's picture." })
        ])
      ]),
      l.exception
        ? el("div", { style: "margin-top:12px" }, [
            button("Reset to same as above", { small: true, kind: "gh", onclick: () => setException(l, null) })
          ])
        : null
    ]);
  }

  function positionPicker(l) {
    const positions = state.data.choices.positions;
    const own = l.exception || {};
    /* a focus point set while it filled is none of the nine */
    const current = own.focus ? null : (own.position || "middle centre");

    return el("div", { class: "layer-open" }, [
      el("div", { style: "display:flex;gap:14px;align-items:flex-start;justify-content:space-between" }, [
        el("div", {}, [
          label("Position in the layer"),
          el("p", { class: "nt", style: "margin-top:8px;max-width:190px", text:
            "Where one with a different shape sits inside the layer's size." })
        ]),
        el("div", { class: "grid3" }, positions.map((p) =>
          el("button", {
            class: p === current ? "on" : "",
            type: "button",
            "aria-label": p,
            "aria-pressed": p === current ? "true" : "false",
            onclick: () => setException(l, { position: p })
          })))
      ]),
      l.exception
        ? el("div", { style: "margin-top:12px" }, [
            button("Reset to same as above", { small: true, kind: "gh", onclick: () => setException(l, null) })
          ])
        : null
    ]);
  }

  function round2(n) {
    return Math.max(0, Math.min(1, Math.round(n * 100) / 100));
  }

  async function setException(l, exception) {
    const answer = await Bridge.call("setLayerException", { variable: state.variable, ref: l.ref, exception });
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    await reload();
  }

  /* ---------- the notes, which carry the rules ---------- */

  function footnotesFor(d) {
    if (d.type === "Text") {
      return [
        note("Text is scaled down until it fits its box. Check flags text scaled below 70%."),
        gap(),
        /* Spike 4a: there is no measurement to scale against yet, so the
           switch records the intent and nothing scales. Saying so beats a
           setting that quietly does nothing. */
        note("The size shown is worked out, not measured: After Effects hides paragraph text that overflows its box, so it cannot be measured directly. Polyglot leaves a small margin, so text errs on the small side.")
      ];
    }
    if (d.type === "Pre-comp") {
      return [note("A pre-comp of the same size goes exactly where the master's was. Any other size follows this fit. The layer keeps its place in time.")];
    }
    return [
      note(d.fitChosen
        ? { Fill: "Fill covers the layer's size. What is left over runs past it.",
            Fit: "Fit never crops. The file stays inside the layer's size." }[d.forAll.fit] || "Anything past the layer's size still shows."
        : "Files with a transparent background, such as logos, start on Fit so they are never cropped. Choose a fit to use it for every file."),
      gap(),
      note("Check flags footage enlarged above 120%.")
    ];
  }

  function tailNotesFor(d) {
    if (d.type === "Text") {
      return [
        note("Scaling needs paragraph text, because only a text box has a size to fit. Alignment and size stay as set in the comp. The font comes from Organise."),
        gap(),
        note("A layer inside a precomp is fine. Polyglot copies that precomp for each market.")
      ];
    }
    if (d.type === "Pre-comp") {
      return [note("Pre-comps are chosen per market in Content. One with connected layers inside is copied for each market, so its words stay that market's own.")];
    }
    return [note("Files are chosen per market in Content: add a file or paste a link.")];
  }

  function footer() {
    return {
      status: null,
      actions: [button("Back to Connect", { onclick: () => { state.variable = null; if (state.onClose) state.onClose(); } })]
    };
  }

  return { open, load, render, footer, title: "Settings" };
})();
