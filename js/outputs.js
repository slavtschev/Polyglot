/*
    outputs.js  -  Setup step 2.

    The project's folders, with its comps inside them. Ticking a folder
    ticks everything in it; a folder whose comps are only partly ticked
    shows the part mark. Comps selected in After Effects' Project panel
    arrive already ticked, which is the quickest way in for someone who has
    just picked them in the host.

    Selection lives here while the step is open and goes to the store when
    the user moves on, so a half-made choice is never written to the
    project.
*/

const Outputs = (() => {

  const { el, label, button, note, heading, gap, problem, clear, svg, append } = UI;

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
    state.open = new Set(foldersWorthOpening(state.tree));
  }

  function ticketedInProject(nodes, out = []) {
    for (const n of nodes) {
      if (n.kind === "comp" && n.selectedInProject) out.push(n.id);
      else if (n.children) ticketedInProject(n.children, out);
    }
    return out;
  }

  /* Open the folders on the way to something already chosen, so the user
     sees their selection rather than having to hunt for it. A folder with
     nothing chosen inside stays shut, however near the top it sits. With
     nothing chosen at all, open the top level so the panel is not a wall
     of closed folders. */
  function foldersWorthOpening(nodes, depth = 0, out = [], anyChosen = null) {
    if (anyChosen === null) {
      anyChosen = state.chosen.size > 0;
    }
    for (const n of nodes) {
      if (n.kind !== "folder") continue;
      if (anyChosen ? hasChosen(n) : depth === 0) out.push(n.id);
      foldersWorthOpening(n.children, depth + 1, out, anyChosen);
    }
    return out;
  }

  function hasChosen(node) {
    return comps(node).some((c) => state.chosen.has(c.id));
  }

  /* Every comp at or below a node. */
  function comps(node, out = []) {
    for (const n of (node.children || [])) {
      if (n.kind === "comp") out.push(n);
      else comps(n, out);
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
      el("div", {}, rows(state.tree, 0)),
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

  /* One row per folder or comp, indented by depth with a hairline guide
     for each level above it. */
  function rows(nodes, depth, out = []) {
    for (const node of nodes) {
      out.push(rowFor(node, depth));
      if (node.kind === "folder" && state.open.has(node.id)) {
        rows(node.children, depth + 1, out);
      }
    }
    return out;
  }

  function rowFor(node, depth) {
    const isFolder = node.kind === "folder";
    const inside = isFolder ? comps(node) : [];
    const picked = isFolder ? inside.filter((c) => state.chosen.has(c.id)).length : 0;
    const mark = isFolder
      ? (picked === 0 ? "" : (picked === inside.length ? "on" : "part"))
      : (state.chosen.has(node.id) ? "on" : "");

    const guides = [];
    for (let i = 0; i < depth; i++) {
      guides.push(el("span", { class: "g", style: `left:${6 + i * 22}px` }));
    }

    const caret = isFolder
      ? el("button", {
          class: "cv",
          type: "button",
          "aria-label": state.open.has(node.id) ? "Collapse" : "Expand",
          onclick: (e) => { e.stopPropagation(); toggleOpen(node.id); }
        }, [state.open.has(node.id) ? caretDown() : caretRight()])
      : el("span", { class: "cv" });

    /* The whole line works, not only the box on it: a comp is ticked,
       a folder opens, and the box ticks what a folder holds. */
    return el("div", { class: "tr go", style: `padding-left:${depth * 22}px`,
      onclick: (e) => { if (isFolder) toggleOpen(node.id); else toggle(node, e); } }, [
      ...guides,
      caret,
      el("button", {
        class: `ck ${mark}`.trim(),
        type: "button",
        role: "checkbox",
        "aria-checked": mark === "on" ? "true" : (mark === "part" ? "mixed" : "false"),
        "aria-label": node.name,
        onclick: (e) => { e.stopPropagation(); toggle(node, e); }
      }),
      el("span", {
        class: `nm ${isFolder ? "folder" : "comp"}${isFolder && picked === 0 ? " quiet" : ""}`,
        text: node.name
      }),
      el("span", {
        class: "m",
        text: isFolder
          ? `${picked} of ${inside.length}`
          : `${node.width} × ${node.height}`
      })
    ]);
  }

  function caretDown() {
    return svg(9, 9, '<path d="M1 2.5h7L4.5 7z" fill="currentColor"/>');
  }

  function caretRight() {
    return svg(9, 9, '<path d="M2.5 1v7L7 4.5z" fill="currentColor"/>');
  }

  function toggleOpen(id) {
    if (state.open.has(id)) state.open.delete(id);
    else state.open.add(id);
    App.repaint();
  }

  function compsOnScreen(nodes) {
    return nodes.reduce((all, n) => all.concat(
      n.kind === "comp" ? [n.id] : (state.open.has(n.id) ? compsOnScreen(n.children) : [])), []);
  }

  /* Ticking a folder ticks everything in it; untick clears the lot. */
  let anchor = null;

  function toggle(node, e) {
    if (e && e.shiftKey && anchor !== null && node.kind === "comp") {
      /* everything between, as in any list */
      for (const id of UI.between(compsOnScreen(state.tree), anchor, node.id)) state.chosen.add(id);
    } else if (node.kind === "comp") {
      if (state.chosen.has(node.id)) state.chosen.delete(node.id);
      else state.chosen.add(node.id);
    } else {
      const inside = comps(node);
      const allOn = inside.every((c) => state.chosen.has(c.id));
      for (const c of inside) {
        if (allOn) state.chosen.delete(c.id);
        else state.chosen.add(c.id);
      }
    }
    if (node.kind === "comp") anchor = node.id;
    App.repaint();
  }

  function footer() {
    const n = state.chosen.size;
    return {
      status: state.loaded && !state.error
        ? {
            state: n ? "ok" : "todo",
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
