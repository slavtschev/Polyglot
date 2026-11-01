/*
    variables.js  -  Setup step 3.

    A name and a type. Drag to reorder. The menu renames or deletes.
    Fit settings are set in Connect, not here.

    A rename rewrites the marks on the layers, and a delete clears them,
    so both say what they will touch before they do it.
*/

const Variables = (() => {

  const { el, label, button, note, heading, hr, gap, problem, clear, svg, append } = UI;

  const TYPES = ["Text", "Footage", "Logo"];

  let state = {
    list: null,
    error: null,
    draft: { name: "", type: "Text" },
    menuFor: null,      /* variable name whose menu is open */
    renaming: null,     /* {from, to} while renaming */
    confirmDelete: null,
    busy: false
  };

  async function load() {
    const answer = await Bridge.call("getVariables");
    state.error = answer.ok ? null : answer.error;
    state.list = answer.ok ? answer.data.variables : null;
    state.menuFor = null;
    state.renaming = null;
    state.confirmDelete = null;
  }

  async function reload() {
    await load();
    App.repaint();
  }

  function render(body) {
    clear(body);

    if (!state.list) {
      append(body,
        heading("Define the variables", "Name what changes per market and choose its type."),
        gap(2),
        state.error ? problem(state.error) : note("Reading the project…"));
      return;
    }

    if (state.renaming) { body.appendChild(renameForm()); return; }
    if (state.confirmDelete) { body.appendChild(deleteForm()); return; }

    append(body,
      heading("Define the variables", "Name what changes per market and choose its type."),
      gap(2),
      state.error ? problem(state.error) : null,
      state.error ? gap(2) : null,
      state.list.length ? el("div", {}, state.list.map(rowFor)) : emptyList(),
      state.list.length ? hr() : gap(2),
      newVariable()
    );
  }

  function emptyList() {
    return note("No variables yet. A variable is anything that changes per market — a headline, a product shot, a logo.");
  }

  /* ---------- a variable ---------- */

  function rowFor(v, i) {
    const row = el("div", {
      class: "r",
      style: "min-height:46px",
      draggable: "true",
      ondragstart: (e) => onDragStart(e, i),
      ondragover: (e) => onDragOver(e, i),
      ondragleave: (e) => e.currentTarget.classList.remove("drop-above", "drop-below"),
      ondrop: (e) => onDrop(e, i),
      ondragend: () => cleanDragMarks()
    }, [
      el("span", { class: "grip", title: "Drag to reorder" }, [gripIcon()]),
      el("span", { class: "label", text: v.name, style: "font-weight:600" }),
      el("span", { class: "m", style: "display:flex;align-items:center;gap:14px" }, [
        /* The type, and nothing else. How many outputs a variable is
           connected in is Connect's business, and that is where the
           design shows it. */
        el("span", { class: "tg", text: v.type }),
        el("button", {
          class: "dots",
          type: "button",
          "aria-label": `Menu for ${v.name}`,
          onclick: (e) => { e.stopPropagation(); openMenu(v.name, e.currentTarget); }
        }, [dotsIcon()])
      ])
    ]);
    return row;
  }

  function gripIcon() {
    return svg(8, 14,
      '<circle cx="1.5" cy="2" r="1.1" fill="currentColor"/><circle cx="6.5" cy="2" r="1.1" fill="currentColor"/>' +
      '<circle cx="1.5" cy="7" r="1.1" fill="currentColor"/><circle cx="6.5" cy="7" r="1.1" fill="currentColor"/>' +
      '<circle cx="1.5" cy="12" r="1.1" fill="currentColor"/><circle cx="6.5" cy="12" r="1.1" fill="currentColor"/>');
  }

  function dotsIcon() {
    return svg(14, 4,
      '<circle cx="2" cy="2" r="1.3" fill="currentColor"/><circle cx="7" cy="2" r="1.3" fill="currentColor"/>' +
      '<circle cx="12" cy="2" r="1.3" fill="currentColor"/>');
  }

  /* ---------- the menu ---------- */

  function openMenu(name, anchor) {
    closeMenu();
    const v = state.list.find((x) => x.name === name);
    const box = anchor.getBoundingClientRect();

    const menu = el("div", {
      class: "mnu",
      style: `top:${box.bottom + 6}px; right:${window.innerWidth - box.right}px`
    }, [
      el("button", { class: "it", type: "button", text: "Rename…",
        onclick: () => { closeMenu(); state.renaming = { from: name, to: name, error: null }; App.repaint(); } }),
      el("button", { class: "it danger", type: "button", text: "Delete…",
        onclick: () => { closeMenu(); state.confirmDelete = { name, marks: v ? v.marks : 0 }; App.repaint(); } })
    ]);

    const scrim = el("button", { class: "mnu-scrim", type: "button", "aria-label": "Close menu", onclick: closeMenu });
    document.body.append(scrim, menu);
    state.menuFor = { menu, scrim };
  }

  function closeMenu() {
    if (!state.menuFor) return;
    state.menuFor.menu.remove();
    state.menuFor.scrim.remove();
    state.menuFor = null;
  }

  /* ---------- rename ---------- */

  function renameForm() {
    const r = state.renaming;
    const input = el("input", {
      class: "in v", type: "text", value: r.to, "aria-label": "New name",
      oninput: (e) => { r.to = e.target.value; },
      onkeydown: (e) => { if (e.key === "Enter") doRename(); }
    });
    queueMicrotask(() => { input.focus(); input.select(); });

    const marked = state.list.find((v) => v.name === r.from);
    return el("div", {}, [
      heading("Rename the variable", `Currently called ${r.from}.`),
      gap(2),
      input,
      gap(2),
      r.error ? problem(r.error) : null,
      r.error ? gap(2) : null,
      note(marked && marked.marks
        ? `${marked.marks} layer${marked.marks === 1 ? "" : "s"} carry this mark. Renaming rewrites ${marked.marks === 1 ? "it" : "them"} too, in one undo step.`
        : "Nothing is marked with this variable yet.")
    ]);
  }

  async function doRename() {
    const r = state.renaming;
    state.busy = true;
    const answer = await Bridge.call("renameVariable", { from: r.from, to: r.to });
    state.busy = false;
    if (!answer.ok) { r.error = answer.error; App.repaint(); return; }
    state.renaming = null;
    await reload();
  }

  /* ---------- delete ---------- */

  function deleteForm() {
    const d = state.confirmDelete;
    return el("div", {}, [
      heading("Delete the variable", `${d.name} will be removed.`),
      gap(2),
      d.marks
        ? el("div", { class: "msg bad" }, [
            el("b", { text: `${d.marks} layer${d.marks === 1 ? "" : "s"} marked. ` }),
            `Deleting ${d.name} clears ${d.marks === 1 ? "that mark" : "those marks"}, so ${d.marks === 1 ? "the layer is" : "the layers are"} no longer connected. One undo puts it back.`
          ])
        : note("Nothing is marked with this variable, so nothing else changes."),
      gap(2),
      note("Content entered for this variable is not kept.")
    ]);
  }

  async function doDelete() {
    const answer = await Bridge.call("deleteVariable", { name: state.confirmDelete.name });
    if (!answer.ok) { state.error = answer.error; }
    state.confirmDelete = null;
    await reload();
  }

  /* ---------- new variable ---------- */

  function newVariable() {
    const input = el("input", {
      class: "in v", type: "text", placeholder: "Name", value: state.draft.name,
      "aria-label": "New variable name",
      oninput: (e) => { state.draft.name = e.target.value; refreshAddButton(); },
      onkeydown: (e) => { if (e.key === "Enter") doAdd(); }
    });

    const addButton = button("+ Add", { small: true, disabled: !state.draft.name.trim(), onclick: doAdd });
    addButton.dataset.role = "add";

    return el("div", {}, [
      label("New variable"),
      gap(),
      input,
      el("div", { style: "margin-top:12px;display:flex;gap:12px;align-items:center;justify-content:space-between" }, [
        el("div", { class: "sg" }, TYPES.map((t) =>
          el("button", {
            class: state.draft.type === t ? "on" : "",
            type: "button",
            text: t,
            onclick: () => { state.draft.type = t; App.repaint(); }
          }))),
        addButton
      ]),
      gap(2),
      note(hintFor(state.draft.type))
    ]);
  }

  /* Typing should not repaint the whole step - that would lose the caret -
     so the Add button is updated on its own. */
  function refreshAddButton() {
    const b = document.querySelector('#body [data-role="add"]');
    if (b) b.disabled = !state.draft.name.trim();
  }

  function hintFor(type) {
    if (type === "Text") return "Words or numbers. Fit settings are set in Connect.";
    if (type === "Footage") return "A still or a video, one per market. Fit settings are set in Connect.";
    return "A logo, never cropped. Position is set in Connect.";
  }

  async function doAdd() {
    const name = state.draft.name.trim();
    if (!name) return;
    const answer = await Bridge.call("addVariable", { name, type: state.draft.type });
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    state.draft.name = "";
    state.error = null;
    await reload();
  }

  /* ---------- drag to reorder ---------- */

  let dragFrom = null;

  function onDragStart(e, i) {
    dragFrom = i;
    e.currentTarget.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    /* Firefox and some CEF builds need something set */
    e.dataTransfer.setData("text/plain", String(i));
  }

  function onDragOver(e, i) {
    e.preventDefault();
    if (dragFrom === null || dragFrom === i) return;
    const box = e.currentTarget.getBoundingClientRect();
    const above = (e.clientY - box.top) < box.height / 2;
    e.currentTarget.classList.toggle("drop-above", above);
    e.currentTarget.classList.toggle("drop-below", !above);
  }

  async function onDrop(e, i) {
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const above = (e.clientY - box.top) < box.height / 2;
    cleanDragMarks();
    if (dragFrom === null) return;

    let to = above ? i : i + 1;
    if (to > dragFrom) to -= 1;
    const from = dragFrom;
    dragFrom = null;
    if (to === from) return;

    const next = state.list.slice();
    next.splice(to, 0, next.splice(from, 1)[0]);
    state.list = next;
    App.repaint();

    const answer = await Bridge.call("reorderVariables", { order: next.map((v) => v.name) });
    if (!answer.ok) { state.error = answer.error; await reload(); }
  }

  function cleanDragMarks() {
    document.querySelectorAll("#body .r").forEach((r) =>
      r.classList.remove("dragging", "drop-above", "drop-below"));
  }

  /* ---------- footer ---------- */

  function footer() {
    if (state.renaming) {
      return {
        status: null,
        actions: [
          button("Cancel", { onclick: () => { state.renaming = null; App.repaint(); } }),
          button("Rename", { kind: "pri", onclick: doRename })
        ]
      };
    }
    if (state.confirmDelete) {
      return {
        status: null,
        actions: [
          button("Cancel", { onclick: () => { state.confirmDelete = null; App.repaint(); } }),
          button(`Delete ${state.confirmDelete.name}`, { kind: "dg", onclick: doDelete })
        ]
      };
    }
    if (!state.list) return { status: null, actions: [] };

    const n = state.list.length;
    return {
      status: { state: n ? "ok" : "todo", text: n ? `${n} variable${n === 1 ? "" : "s"}` : "No variables yet" },
      actions: [button("Next: Connect", { kind: "pri", arrow: true, disabled: n === 0, onclick: () => App.goToStep("connect") })]
    };
  }

  return { load, render, footer, title: "Variables" };
})();
