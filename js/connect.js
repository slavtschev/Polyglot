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
    opening: null,       /* the one just opened, which unfolds once */
    collapsed: {}        /* groups folded away, this screen's own business */
  };

  /* Coming into the step from the rail leaves the settings behind. */
  function onEnter() {
    state.settingsFor = null;
    state.byName = null;
    say(null);
    if (next) { point(next); next = null; }
  }

  /* Check sends a person here for one variable's settings, so the step
     opens on them rather than on the list they are behind. */
  let next = null;

  function settingsNext(name) {
    next = name;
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
    App.recountSteps();
  }

  /* After Effects does not tell the panel when the layer selection
     changes, so it is read when somebody comes back to the panel: as
     the pointer arrives, which is before anything can be pressed, and
     when the panel gets focus. No button, no polling. */
  let watching = false;

  function watchFocus() {
    if (watching) return;
    watching = true;
    const look = () => {
      if (App.currentStepId() === "connect" && !state.settingsFor) refreshSelection();
    };
    window.addEventListener("focus", look);
    document.documentElement.addEventListener("pointerenter", look);
  }

  let looking = false;

  async function refreshSelection() {
    if (looking) return;
    looking = true;
    const answer = await Bridge.call("selectedLayer");
    looking = false;
    const now = answer.ok ? answer.data : { any: false, why: answer.error };
    /* nothing is redrawn unless there is something else to show */
    if (JSON.stringify(now) === JSON.stringify(state.selection)) return;
    state.selection = now;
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
      /* said beside the variable it is about, when one is open */
      state.message && !state.picked ? el("div", { class: `msg ${state.good ? "ok" : "bad"}` }, [state.message]) : null,
      state.message && !state.picked ? gap(2) : null,
      listing()
    );
    state.opening = null;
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
      class: "r pick",
      type: "button",
      "aria-expanded": open ? "true" : "false",
      onclick: () => {
        state.picked = open ? null : v.name;
        state.opening = state.picked;
        state.byName = null;
        say(null);
        App.repaint();
      }
    }, [
      UI.sq(squareFor(v)),
      el("span", { class: "label", text: v.name, style: "font-weight:600" }),
      el("span", {
        class: `m${v.connected > 0 && v.connected < v.total ? " c" : ""}`,
        text: `${v.connected} of ${v.total} output${v.total === 1 ? "" : "s"}`
      }),
      el("span", { class: `turn${open ? " open" : ""}` }, [UI.chevron()])
    ]);

    if (!open) return row;
    return el("div", { class: "opened" }, [selected(row), expanded(v)]);
  }

  /* done when every output has it, coral when only some do - a person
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

  /* What is open under a variable, in the order it is needed: the layer
     and the button that connects it, on one line; then everything else
     that can be done, on a second. Where the variable already is used to
     come first and pushed the buttons off the bottom of the panel, so it
     is one line that unfolds, and scrolls in its own box when it does. */
  function expanded(v) {
    const missing = v.outputs.filter((o) => !o.connected).length;
    const all = state.showAll.has(v.name);
    const layers = v.outputs.reduce((n, o) => n + o.layers.length, 0);
    const naming = state.byName && state.byName.variable === v.name;

    return el("div", { class: `expand${state.opening === v.name ? " unfold" : ""}` }, [
      naming ? byName() : pickedLayer(v),
      state.message
        ? el("p", { class: `under-row${state.good ? " good" : " bad"}`, text: state.message })
        : null,
      el("div", { class: "also" }, [
        el("button", {
          class: "where", type: "button", "aria-expanded": all ? "true" : "false",
          onclick: () => {
            if (all) state.showAll.delete(v.name); else state.showAll.add(v.name);
            App.repaint();
          }
        }, [
          el("span", { class: `turn${all ? " open" : ""}` }, [UI.chevron()]),
          !missing ? `In all ${v.outputs.length}` : (missing === v.outputs.length ? "Outputs" : `${missing} without it`)
        ]),
        button("By name", {
          small: true,
          title: "Connect every layer with a certain name, in all outputs",
          onclick: () => {
            const suggestion = state.selection && state.selection.any ? state.selection.layers[0].name : "";
            state.byName = naming ? null : { variable: v.name, layerName: suggestion, error: null };
            say(null);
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
           ordinary as putting it on. */
        button("Disconnect", {
          small: true,
          disabled: layers === 0,
          onclick: () => disconnect(v)
        })
      ]),
      all ? whereList(v) : null
    ]);
  }

  /* The outputs still missing it first, since those are the ones a
     person opened this to find. */
  function whereList(v) {
    const shared = sharedAcross(v);
    const order = v.outputs.filter((o) => !o.connected).concat(v.outputs.filter((o) => o.connected));
    return el("div", { class: "where-list" }, [
      ...order.map((o) => outputRow(v, o)),
      shared
        ? note(`${shared === 1 ? "One layer connects" : `${shared} layers connect`} several outputs at once, because they share a precomp. Localise gives each market its own copy.`)
        : null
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

  /* What is selected in After Effects, and the button that acts on it,
     as one thing. The swatch is the layer's label colour, as the host
     sees it. */
  function pickedLayer(v) {
    const s = state.selection;
    const any = !!(s && s.any);
    const first = any ? s.layers[0] : null;
    const more = any ? s.layers.length - 1 : 0;

    return el("div", { class: `picked${any ? "" : " none"}` }, [
      el("span", { class: "swatch", style: any ? `background:${labelColour(first.label)}` : null }),
      el("span", { class: "what", title: any ? `${first.name} in ${first.comp}` : null }, any
        ? [first.name + (more ? ` +${more}` : ""), el("em", { text: ` in ${first.comp}` })]
        : [(s && s.why) || "Select a layer in After Effects."]),
      /* pressed with nothing selected it still asks After Effects,
         which knows better than the panel's last look */
      button(more ? `Connect ${more + 1}` : "Connect", {
        kind: v.connected < v.total ? "pri" : "", small: true, title: "Connect the layer selected in After Effects",
        onclick: () => connectSelected(v)
      })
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

  /* The same line, asking for a name instead of showing a layer. */
  function byName() {
    const b = state.byName;
    const input = el("input", {
      class: "in v", type: "text", value: b.layerName, placeholder: "Layer name",
      "aria-label": "Layer name", "data-keep-focus": "connect:name",
      oninput: (e) => { b.layerName = e.target.value; },
      onkeydown: (e) => {
        if (e.key === "Enter") doByName();
        if (e.key === "Escape") { state.byName = null; App.repaint(); }
      }
    });
    if (!b.opened) {
      b.opened = true;
      queueMicrotask(() => { input.focus(); input.select(); });
    }
    return el("div", {}, [
      el("div", { class: "pair" }, [
        input,
        button("Connect", { kind: "pri", small: true, onclick: doByName }),
        UI.tool("close", "Cancel", () => { state.byName = null; App.repaint(); })
      ]),
      el("p", { class: `under-row${b.error ? " bad" : ""}`, text: b.error
        || `Every layer with this name, in all ${state.outputs} outputs and their precomps, becomes ${b.variable}.` })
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

  function point(name) {
    state.settingsFor = name;
    Settings.open(name, () => {
      state.settingsFor = null;
      reload();
    });
  }

  async function openSettings(name) {
    point(name);
    await Settings.load();
    App.repaint();
  }

  async function reveal(layer) {
    const answer = await Bridge.call("revealLayer", { comp: layer.comp, index: layer.index });
    if (!answer.ok) { say(answer.error); App.repaint(); }
  }

  /* ---------- footer ---------- */

  function connecting() {
    const v = state.variables.find((x) => x.name === state.picked);
    return !!(v && v.connected < v.total) || !!state.byName;
  }

  function footer() {
    if (state.settingsFor) return Settings.footer();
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
          /* one lime button at a time: Connect, while the variable that
             is open still has somewhere to go */
          kind: connecting() ? "" : "pri", arrow: true,
          disabled: done === 0,
          onclick: () => App.goToStep("localise")
        })
      ]
    };
  }

  return { load, render, footer, onEnter, settingsNext, title: "Connect" };
})();
