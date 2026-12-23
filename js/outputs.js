/*
    outputs.js  -  Setup step 2.

    The project's folders, with its comps inside them, as comptree.js
    shows them. Comps selected in After Effects' Project panel
    arrive already ticked, which is the quickest way in for someone who has
    just picked them in the host.

    Selection lives here while the step is open and goes to the store when
    the user moves on, so a half-made choice is never written to the
    project.
*/

const Outputs = (() => {

  const { el, label, button, note, heading, gap, problem, clear, append } = UI;

  let state = {
    tree: null,
    error: null,
    chosen: new Set(),      /* comp ids */
    missing: [],            /* chosen comps the project no longer has */
    open: new Set(),        /* folder ids that are expanded */
    loaded: false
  };

  async function load() {
    const [tree, stored] = await Promise.all([
      Bridge.call("projectTree"),
      Bridge.call("getOutputs")
    ]);

    state.error = tree.ok ? null : tree.error;
    state.tree = tree.ok ? tree.data.tree : null;
    state.loaded = true;
    /* Output comps deleted from the project since they were chosen. They
       are stored by id, so they silently stopped counting. */
    state.missing = (stored.ok && stored.data.missing) ? stored.data.missing : [];

    if (!state.tree) return;

    /* What was chosen before wins. With nothing stored, whatever is
       selected in the Project panel is the starting point. */
    const saved = (stored.ok && stored.data.outputs.length)
      ? stored.data.outputs.map((o) => o.id)
      : ticketedInProject(state.tree);

    state.chosen = new Set(saved);
    state.open = new Set(CompTree.foldersWorthOpening(state));
  }

  function ticketedInProject(nodes, out = []) {
    for (const n of nodes) {
      if (n.kind === "comp" && n.selectedInProject) out.push(n.id);
      else if (n.children) ticketedInProject(n.children, out);
    }
    return out;
  }

  function render(body) {
    clear(body);

    if (!state.loaded) {
      append(body,
        heading("Select the output comps", "Shown as in the project. Tick a folder to select everything in it."),
        gap(2), note("Reading the project…"));
      return;
    }
    if (state.error) {
      append(body,
        heading("Select the output comps", "Shown as in the project."),
        gap(2), problem(state.error));
      return;
    }
    if (!state.tree.length) {
      append(body,
        heading("Select the output comps", "Shown as in the project."),
        gap(2),
        note("There are no comps in this project yet. Make the comps you deliver, then come back."));
      return;
    }

    append(body,
      heading("Select the output comps", "Shown as in the project. Tick a folder to select everything in it."),
      gap(2),
      state.missing.length ? missingBox() : null,
      state.missing.length ? gap(2) : null,
      el("div", {}, CompTree.rows(state)),
      gap(2),
      note("Comps selected in the Project panel are ticked automatically.")
    );
  }

  function missingBox() {
    const n = state.missing.length;
    return el("div", { class: "msg bad" }, [
      el("b", { text: `${n} chosen output${n === 1 ? "" : "s"} no longer in the project. ` }),
      state.missing.join(", "),
      el("span", { text: " — " }),
      button("Forget them", { small: true, kind: "gh", onclick: forgetMissing })
    ]);
  }

  async function forgetMissing() {
    const answer = await Bridge.call("forgetMissingOutputs");
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    await load();
    App.repaint();
  }

  function footer() {
    const n = state.chosen.size;
    return {
      status: state.loaded && !state.error
        ? {
            state: n ? "ink" : "todo",
            text: n ? `${n} comp${n === 1 ? "" : "s"} selected` : "No comps selected yet"
          }
        : null,
      actions: [
        button("Next: Variables", {
          kind: "pri",
          arrow: true,
          disabled: n === 0,
          onclick: save
        })
      ]
    };
  }

  async function save() {
    const outputs = [...state.chosen].map((id) => ({ id }));
    const answer = await Bridge.call("setOutputs", { outputs });
    if (!answer.ok) {
      state.error = answer.error;
      App.repaint();
      return;
    }
    App.goToStep("variables");
  }

  return { load, render, footer, title: "Outputs" };
})();
