/*
    connect.js  -  Setup step 4.

    A list of variables with how many outputs each is connected in. The one
    you pick opens underneath: its outputs, the layer selected in After
    Effects, and the two ways to connect.

    A partial count is not an error. BUILD-BRIEF.md: a variable "need not
    appear in every output". So a variable connected in some outputs is
    coral - a person should look - not red, and never blocks the step.
*/

const Connect = (() => {

  const { el, label, button, note, heading, gap, problem, clear, selected, append } = UI;

  let state = {
    variables: null,
    outputs: 0,
    error: null,
    picked: null,        /* the variable name that is open */
    selection: null,     /* what is selected in After Effects */
    byName: null,        /* {layerName} while connecting by name */
    settingsFor: null,   /* a variable name while its settings are open */
    showAll: new Set(),  /* variables whose whole output list is open */
    message: null,
    good: false,         /* whether that message is good news */
    collapsed: {}        /* groups folded away, this screen's own business */
  };

  /* Coming into the step from the rail leaves the settings behind. */
  function onEnter() {
    state.settingsFor = null;
  }

  async function load() {
    if (state.settingsFor) {
      await Settings.load();
      return;
    }
    const [connect, selection] = await Promise.all([
      Bridge.call("connectState"),
      Bridge.call("selectedLayer")
    ]);

    state.error = connect.ok ? null : connect.error;
    state.variables = connect.ok ? connect.data.variables : null;
    state.outputs = connect.ok ? connect.data.outputs : 0;
    state.selection = selection.ok ? selection.data : { any: false, why: "" };

    watchFocus();

    if (state.variables && !state.variables.some((v) => v.name === state.picked)) {
      /* Open the most actionable one: a variable with nothing connected
         first, then one only partly connected, then simply the first. */
      const next = state.variables.find((v) => v.connected === 0)
        || state.variables.find((v) => v.connected < v.total)
        || state.variables[0];
      state.picked = next ? next.name : null;
    }
  }

  async function reload() {
    await load();
    App.repaint();
  }

  /* After Effects does not tell the panel when the layer selection
     changes. It does, though, hand focus back to the panel the moment the
     user clicks on it after choosing a layer, so that is when this
     re-reads. No button, no polling. */
  let watching = false;

  function watchFocus() {
    if (watching) return;
    watching = true;
    window.addEventListener("focus", () => {
      if (App.currentStepId() === "connect") refreshSelection();
    });
  }

  async function refreshSelection() {
    const answer = await Bridge.call("selectedLayer");
    state.selection = answer.ok ? answer.data : { any: false, why: answer.error };
    App.repaint();
  }

  function render(body) {
    if (state.settingsFor) {
      Settings.render(body);
      return;
    }
    clear(body);

    if (!state.variables) {
      append(body,
        heading("Connect layers", "Choose a variable, select its layer in After Effects, then connect it."),
        gap(2),
        state.error ? problem(state.error, "Polyglot could not read the project.") : note("Reading the project…"));
      return;
    }
    if (state.byName) { body.appendChild(byNameForm()); return; }

    if (!state.variables.length) {
      append(body,
        heading("Connect layers", "Choose a variable, select its layer in After Effects, then connect it."),
        gap(2),
        note("No variables yet. Go back to Variables and name what changes per market."));
      return;
    }

    append(body,
      heading("Connect layers", "Choose a variable, select its layer in After Effects, then connect it."),
      gap(2),
      state.message ? el("div", { class: `msg ${state.good ? "ok" : "bad"}` }, [state.message]) : null,
      state.message ? gap(2) : null,
      listing()
    );
  }

  /* The same sections Setup shows, in the same order: this is the
     second of the three screens that read the variable list down, and
     a person who filed them should find them filed here too. */
  function listing() {
    if (!Groups.any(state.variables)) {
      return el("div", {}, state.variables.map(variableBlock));
    }
    return el("div", {}, Groups.sections(state.variables).map((section) => {
      const folded = !!state.collapsed[section.name];
      return el("div", { class: "grp" }, [
        section.name
          ? Groups.head(section, {
              folded,
              onFold: () => { state.collapsed[section.name] = !folded; App.repaint(); }
            })
          : Groups.looseHead(section, true),
        folded ? null : el("div", {}, section.items.map(variableBlock))
      ]);
    }));
  }

  /* ---------- one variable ---------- */

  function variableBlock(v) {
    const open = v.name === state.picked;
    const row = el("button", {
      class: "r",
      type: "button",
      style: open ? "min-height:40px;border:0;padding:0 12px" : "min-height:38px",
      onclick: () => { state.picked = open ? null : v.name; say(null); App.repaint(); }
    }, [
      UI.sq(squareFor(v)),
      el("span", { class: "label", text: v.name, style: "font-weight:600" }),
      el("span", {
        class: `m${v.connected > 0 && v.connected < v.total ? " c" : ""}`,
        text: `${v.connected} of ${v.total} output${v.total === 1 ? "" : "s"}`
      })
    ]);

    if (!open) return row;
    return el("div", {}, [selected(row), expanded(v)]);
  }

  /* lime when every output has it, coral when only some do - a person
     should look - and hollow when none do yet */
  function squareFor(v) {
    if (v.connected === 0) return "todo";
    return v.connected === v.total ? "ok" : "warn";
  }

  /* Output comps share their precomps until Localise copies them per
     market. So one layer inside a shared precomp connects several outputs
     at once, and a count of 5 of 5 can come from a single layer. Saying so
     is better than letting the number look like five separate pieces of
     work. */
  function sharedAcross(v) {
    const seen = new Map();
    for (const o of v.outputs) {
      for (const l of o.layers) {
        if (!l.ref) continue;
        seen.set(l.ref, (seen.get(l.ref) || 0) + 1);
      }
    }
    return [...seen.values()].filter((n) => n > 1).length;
  }

  /* How many outputs are listed before the list becomes a wall. Five
     formats is the normal shape of a campaign; a project with twenty
     turned every variable into a page of rows nobody read. */
  const SHOW = 4;

  function expanded(v) {
    const shared = sharedAcross(v);
    const missing = v.outputs.filter((o) => !o.connected);
    const all = state.showAll.has(v.name);
    const short = v.outputs.length <= SHOW;

    /* What a person needs first is the outputs still missing it. The
       rest are the answer to "show me everything", and wait behind it. */
    const shown = (all || short) ? v.outputs : missing;
    const hidden = v.outputs.length - shown.length;
    const layers = v.outputs.reduce((n, o) => n + o.layers.length, 0);

    return el("div", { class: "expand" }, [
      (hidden === 0 && !all)
        ? null
        : el("div", { class: "out-row" }, [
            el("span", { class: "nm", text: missing.length
              ? `${missing.length} output${missing.length === 1 ? "" : "s"} without it`
              : `In all ${v.outputs.length} outputs` }),
            el("button", {
              class: "st on", type: "button",
              onclick: () => {
                if (all) state.showAll.delete(v.name); else state.showAll.add(v.name);
                App.repaint();
              }
            }, [all ? "show fewer" : `show all ${v.outputs.length}`])
          ]),
      ...shown.map((o) => outputRow(v, o)),
      shared
        ? note(`${shared === 1 ? "One layer connects" : `${shared} layers connect`} several outputs at once, because they share a precomp. Localise gives each market its own copy.`)
        : null,
      pickedLayer(),
      el("div", { style: "display:flex;gap:8px;margin-top:12px;flex-wrap:wrap" }, [
        button("Connect selected layer", {
          kind: "pri", small: true,
          onclick: () => connectSelected(v)
        }),
        button("Connect by layer name", {
          small: true,
          onclick: () => {
            const suggestion = state.selection && state.selection.any ? state.selection.layers[0].name : "";
            state.byName = { variable: v.name, layerName: suggestion, error: null };
            App.repaint();
          }
        }),
        /* Fit settings are set in Connect, says the design board, and
           this is the way through to them. */
        button("Settings", {
          small: true,
          disabled: v.connected === 0,
          onclick: () => openSettings(v.name)
        }),
        /* A connection is a mark on a layer, so taking it off is as
           ordinary as putting it on, and there was no way to do it. */
        button("Disconnect", {
          small: true, kind: "gh",
          disabled: layers === 0,
          onclick: () => disconnect(v)
        })
      ])
    ]);
  }

  /* One output: which layers carry the variable, by name, because
     "connected" never answered the question a person actually has -
     is it on the layer I meant? */
  function outputRow(v, o) {
    const where = o.layers.length
      ? o.layers.map((l) => l.layer + (l.inPrecomp ? ` · ${l.comp}` : "")).join(", ")
      : "not connected";

    return el("div", { class: "out-row" }, [
      el("span", { class: "nm", text: o.comp }),
      o.connected
        ? el("button", {
            class: "st on", type: "button",
            title: o.layers.map((l) => `${l.layer} in ${l.comp}`).join(", "),
            onclick: () => reveal(o.layers[0])
          }, [where])
        : el("span", { class: "st", text: where })
    ]);
  }

  /* What is selected in After Effects, shown before the button that acts
     on it. The swatch is the layer's label colour, as the host sees it. */
  function pickedLayer() {
    const s = state.selection;
    if (!s || !s.any) {
      return el("div", { class: "picked none" }, [
        el("span", { class: "swatch" }),
        el("div", { style: "line-height:1.25" }, [
          el("div", { class: "l", text: "Nothing selected" }),
          el("div", { class: "what", style: "color:var(--ink-3)", text: s && s.why ? s.why : "Select a layer in After Effects." })
        ])
      ]);
    }
    const first = s.layers[0];
    const more = s.layers.length - 1;
    return el("div", { class: "picked" }, [
      el("span", { class: "swatch", style: `background:${labelColour(first.label)}` }),
      el("div", { style: "line-height:1.25" }, [
        el("div", { class: "l", text: s.layers.length > 1 ? `${s.layers.length} layers selected` : "Selected layer" }),
        el("div", { class: "what" }, [
          first.name + (more ? ` +${more}` : " "),
          el("em", { text: ` in ${first.comp}` })
        ])
      ])
    ]);
  }

  /* After Effects' label palette, so the swatch means what it means in
     the timeline. */
  const LABELS = ["#8a8a86", "#d0b36a", "#c48f9e", "#8fb58a", "#9b8ec4", "#c4a68f", "#7d9bc4", "#8fc4bd",
                  "#c4c48f", "#b58a8a", "#8aa5c4", "#a9c48f", "#c48fb5", "#8fb5c4", "#c4b58f", "#9ec48f"];

  function labelColour(n) {
    return LABELS[(n || 0) % LABELS.length];
  }

  /* ---------- actions ---------- */

  async function connectSelected(v) {
    const answer = await Bridge.call("connectSelected", { variable: v.name });
    if (!answer.ok) { say(answer.error); App.repaint(); return; }

    const replaced = answer.data.replaced || [];
    const connected = answer.data.connected || [];

    /* Say what was connected, not only what went wrong. The whole
       question in this step is whether the variable landed on the layer
       the person meant, and silence was no answer. */
    if (replaced.length) {
      say(`Took ${replaced.length === 1 ? "a layer" : `${replaced.length} layers`} off ${[...new Set(replaced.map((r) => r.was))].join(", ")}. One undo puts it back.`);
    } else if (connected.length) {
      say(`${v.name} is now ${connected.map((c) => `${c.layer} in ${c.comp}`).join(", ")}.`, true);
    } else {
      say(null);
    }
    await reload();
  }

  /* One variable off every layer it is on, everywhere. The mark is the
     connection, so this writes nothing else. */
  async function disconnect(v) {
    const answer = await Bridge.call("disconnect", { variable: v.name });
    if (!answer.ok) { say(answer.error); App.repaint(); return; }
    const n = answer.data.cleared || 0;
    say(n
      ? `${v.name} taken off ${n} layer${n === 1 ? "" : "s"}. Edit › Undo puts it back.`
      : `Nothing was connected to ${v.name}.`, true);
    await reload();
  }

  function say(message, good) {
    state.message = message;
    state.good = !!good;
  }

  function byNameForm() {
    const b = state.byName;
    const input = el("input", {
      class: "in v", type: "text", value: b.layerName, placeholder: "Layer name",
      "aria-label": "Layer name",
      oninput: (e) => { b.layerName = e.target.value; },
      onkeydown: (e) => { if (e.key === "Enter") doByName(); }
    });
    queueMicrotask(() => { input.focus(); input.select(); });

    return el("div", {}, [
      heading("Connect by layer name", `Every layer with this name, in all ${state.outputs} outputs, becomes ${b.variable}.`),
      gap(2),
      input,
      gap(2),
      b.error ? problem(b.error) : null,
      b.error ? gap(2) : null,
      note("Layers inside precomps are included. A layer already connected to another variable is moved to this one.")
    ]);
  }

  async function doByName() {
    const b = state.byName;
    const answer = await Bridge.call("connectByName", { variable: b.variable, layerName: b.layerName });
    if (!answer.ok) { b.error = answer.error; App.repaint(); return; }

    const d = answer.data;
    state.byName = null;
    state.picked = b.variable;
    if (d.connected === 0) {
      say(`No layer called "${b.layerName}" in any output.`);
    } else if (d.missedIn.length) {
      say(`Connected ${d.connected}. Nothing called "${b.layerName}" in ${d.missedIn.join(", ")}.`);
    } else {
      say(`${b.variable} is now every layer called "${b.layerName}", in all ${state.outputs} outputs.`, true);
    }
    await reload();
  }

  async function openSettings(name) {
    state.settingsFor = name;
    Settings.open(name, () => {
      state.settingsFor = null;
      reload();
    });
    await Settings.load();
    App.repaint();
  }

  async function reveal(layer) {
    const answer = await Bridge.call("revealLayer", { comp: layer.comp, index: layer.index });
    if (!answer.ok) { say(answer.error); App.repaint(); }
  }

  /* ---------- footer ---------- */

  function footer() {
    if (state.settingsFor) return Settings.footer();
    if (state.byName) {
      return {
        status: null,
        actions: [
          button("Cancel", { onclick: () => { state.byName = null; App.repaint(); } }),
          button("Connect", { kind: "pri", onclick: doByName })
        ]
      };
    }
    if (!state.variables) return { status: null, actions: [] };

    const total = state.variables.length;
    const done = state.variables.filter((v) => v.connected === v.total && v.total > 0).length;
    const none = state.variables.filter((v) => v.connected === 0).length;

    return {
      status: {
        state: done === total ? "ok" : (none === total ? "todo" : "warn"),
        text: `${done} of ${total} variable${total === 1 ? "" : "s"} connected`
      },
      actions: [
        button("Next: Localise", {
          kind: "pri", arrow: true,
          disabled: done === 0,
          onclick: () => App.goToStep("localise")
        })
      ]
    };
  }

  return { load, render, footer, onEnter, title: "Connect" };
})();
