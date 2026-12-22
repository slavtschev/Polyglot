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
    busy: false,
    /* Groups are a heading over the list, so what is folded away and
       what is being searched for are the panel's business and are not
       stored in the project. */
    collapsed: {},
    search: "",
    grouping: null,     /* {name, group, error} while filing a variable */
    renamingGroup: null,/* {from, to, error} */
    duplicating: null,  /* {from, to, error} while copying one */
    /* Names ticked for something to be done to all of them at once.
       Filing twenty variables one at a time is twenty trips through
       the same menu. */
    picked: new Set()
  };

  async function load() {
    const answer = await Bridge.call("getVariables");
    state.error = answer.ok ? null : answer.error;
    state.list = answer.ok ? answer.data.variables : null;
    state.menuFor = null;
    state.renaming = null;
    state.confirmDelete = null;
    state.grouping = null;
    state.renamingGroup = null;
    state.duplicating = null;
    /* a variable that has gone cannot stay ticked */
    if (state.list) {
      const here = new Set(state.list.map((v) => v.name));
      for (const name of [...state.picked]) if (!here.has(name)) state.picked.delete(name);
    }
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
    if (state.duplicating) { body.appendChild(duplicateForm()); return; }
    if (state.grouping) { body.appendChild(groupForm()); return; }
    if (state.renamingGroup) { body.appendChild(groupRenameForm()); return; }

    append(body,
      heading("Define the variables", "Name what changes per market and choose its type."),
      gap(2),
      state.error ? problem(state.error) : null,
      state.error ? gap(2) : null,
      searchBox(),
      pickedBar(),
      state.list.length ? listing() : emptyList(),
      state.list.length ? hr() : gap(2),
      newVariable()
    );
  }

  /* A project with no variables yet. This was lost in the rewrite that
     added groups, while the line that calls it stayed - so every
     project that had not defined a variable yet opened a blank tab. */
  function emptyList() {
    return note("No variables yet. A variable is anything that changes per market — a headline, a product shot, a logo.");
  }

  /* Past eight or so, reading down the list to find one variable costs
     more than typing three letters. Below that a search box is one more
     thing on screen for nothing. */
  function searchBox() {
    if (!state.list || state.list.length < 9) return null;
    const input = el("input", {
      class: "in v", type: "search", placeholder: "Search variables",
      value: state.search, "aria-label": "Search variables",
      "data-keep-focus": "variables:search",
      oninput: (e) => { state.search = e.target.value; App.repaint(); }
    });
    return el("div", { style: "margin-bottom:14px" }, [input]);
  }

  /* What can be done to everything ticked. Only shown once something
     is: an empty bar above every list would be furniture. */
  /* Several picked: what can be done to a set, above the list. One
     picked has its actions under the row itself instead - see
     rowActions - because on a long list a bar at the top is a scroll
     away from the thing it acts on. */
  function pickedBar() {
    const n = state.picked.size;
    if (n < 2) return null;
    return el("div", { class: "picked-bar" }, [
      el("span", { class: "nm", text: `${n} chosen` }),
      button("Group…", { small: true, kind: "pri",
        onclick: () => {
          state.grouping = { names: [...state.picked], group: "", error: null };
          App.repaint();
        } }),
      button("Clear", { small: true,
        onclick: () => { state.picked.clear(); App.repaint(); } })
    ]);
  }

  /* Everything the three dots held, where the eye already is. */
  function rowActions(v) {
    return el("div", { class: "row-acts" }, [
      button("Duplicate…", { small: true, kind: "pri",
        onclick: () => {
          state.duplicating = { from: v.name, to: `${v.name} 2`, error: null };
          App.repaint();
        } }),
      button("Rename…", { small: true,
        onclick: () => { state.renaming = { from: v.name, to: v.name, error: null }; App.repaint(); } }),
      button(v.group ? "Group…" : "Put in a group…", { small: true,
        onclick: () => {
          state.grouping = { name: v.name, group: v.group || "", error: null };
          App.repaint();
        } }),
      button("Delete…", { small: true,
        onclick: () => { state.confirmDelete = { name: v.name, marks: v.marks }; App.repaint(); } })
    ]);
  }

  /* Clicking a row picks that one and nothing else, the way a list
     behaves everywhere: clicking the second row used to add it to the
     first, so two were picked, the row's own actions went away, and
     Duplicate was nowhere to be found. Adding to a selection is the
     square's job. */
  function pickOnly(name) {
    const alone = state.picked.size === 1 && state.picked.has(name);
    state.picked.clear();
    if (!alone) state.picked.add(name);
    App.repaint();
  }

  function togglePick(name) {
    if (state.picked.has(name)) state.picked.delete(name); else state.picked.add(name);
    App.repaint();
  }

  /* The list itself: sections while nothing is typed, a flat list of
     what matches while something is. Searching across groups and then
     showing the headings anyway would hide how few results there are. */
  function listing() {
    const found = state.list.filter((v) => Groups.matches(v, state.search));

    if (state.search.trim()) {
      return found.length
        ? el("div", {}, found.map((v, i) => rowFor(v, i, true)))
        : note(`Nothing matches “${state.search.trim()}”.`);
    }

    const order = Groups.flat(state.list);
    const at = (v) => order.indexOf(v);

    return el("div", {}, Groups.sections(state.list).map((section) => {
      const folded = !!state.collapsed[section.name];
      return el("div", { class: "grp" }, [
        section.name
          ? Groups.head(section, {
              folded,
              onFold: () => { state.collapsed[section.name] = !folded; App.repaint(); },
              menu: el("button", {
                class: "dots",
                type: "button",
                "aria-label": `Menu for the group ${section.name}`,
                onclick: (e) => { e.stopPropagation(); openGroupMenu(section, e.currentTarget); }
              }, [dotsIcon()])
            })
          : (Groups.any(state.list) ? Groups.looseHead(section, true) : null),
        folded ? null : el("div", {}, section.items.map((v) => rowFor(v, at(v), false)))
      ]);
    }));
  }

  /* ---------- a variable ---------- */

  function rowFor(v, i, searching) {
    /* While a search is on, what is on screen is not the stored order,
       so dragging it would reorder something other than what is seen. */
    const picked = state.picked.has(v.name);
    /* The row itself is the selector. Everything a person can do to a
       variable used to be behind the three dots, which is two clicks
       and a read of a menu before anything happens; now the row picks
       it and the actions are on the bar above the list. */
    const row = el("div", {
      class: `r pick${picked ? " on" : ""}`,
      style: "min-height:46px",
      role: "button",
      tabindex: "0",
      "aria-pressed": picked ? "true" : "false",
      onclick: () => pickOnly(v.name),
      onkeydown: (e) => {
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); pickOnly(v.name); }
      },
      draggable: searching ? "false" : "true",
      ondragstart: (e) => onDragStart(e, i),
      ondragover: (e) => onDragOver(e, i),
      ondragleave: (e) => e.currentTarget.classList.remove("drop-above", "drop-below"),
      ondrop: (e) => onDrop(e, i, v),
      ondragend: () => cleanDragMarks()
    }, [
      searching
        ? el("span", { class: "grip", style: "opacity:0" }, [gripIcon()])
        : el("span", { class: "grip", title: "Drag to reorder" }, [gripIcon()]),
      /* Ticking several and filing them in one go: twenty variables
         through the same menu one at a time is the thing this is
         here to stop. */
      /* The square adds to the selection; the row replaces it. */
      el("button", {
        class: "tick-box",
        type: "button",
        role: "checkbox",
        "aria-checked": picked ? "true" : "false",
        "aria-label": `Add ${v.name} to the selection`,
        onclick: (e) => { e.stopPropagation(); togglePick(v.name); }
      }, [UI.sq(picked ? "ok" : "todo")]),
      el("span", { class: "label", style: "font-weight:600" }, [
        v.name,
        /* The group is shown on the row only while searching, where
           there are no headings to read it from. */
        searching && v.group ? el("span", { class: "in-grp", text: v.group }) : null
      ]),
      el("span", { class: "m", style: "display:flex;align-items:center;gap:14px" }, [
        /* The type, and nothing else. How many outputs a variable is
           connected in is Connect's business, and that is where the
           design shows it. */
        el("span", { class: "tg", text: v.type })
      ])
    ]);

    if (picked && state.picked.size === 1) {
      return el("div", { class: "picked-wrap" }, [row, rowActions(v)]);
    }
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

  function closeMenu() {
    if (!state.menuFor) return;
    state.menuFor.menu.remove();
    state.menuFor.scrim.remove();
    state.menuFor = null;
  }

  function openGroupMenu(section, anchor) {
    closeMenu();
    const box = anchor.getBoundingClientRect();

    const menu = el("div", {
      class: "mnu",
      style: `top:${box.bottom + 6}px; right:${window.innerWidth - box.right}px`
    }, [
      el("button", { class: "it", type: "button", text: "Rename the group…",
        onclick: () => {
          closeMenu();
          state.renamingGroup = { from: section.name, to: section.name, error: null };
          App.repaint();
        } }),
      el("button", { class: "it", type: "button", text: "Take the group apart",
        onclick: () => { closeMenu(); dissolve(section); } })
    ]);

    const scrim = el("button", { class: "mnu-scrim", type: "button", "aria-label": "Close menu", onclick: closeMenu });
    document.body.append(scrim, menu);
    state.menuFor = { menu, scrim };
  }

  /* ---------- groups ---------- */

  function groupForm() {
    const g = state.grouping;
    const names = g.names || [g.name];
    const input = el("input", {
      class: "in v", type: "text", value: g.group, placeholder: "No group",
      "aria-label": "Group",
      /* The button underneath says either "put them there" or "take
         them out" depending on this field, so it repaints as the field
         is typed into rather than lagging a word behind. */
      "data-keep-focus": "variables:group",
      oninput: (e) => { g.group = e.target.value; App.repaint(); },
      onkeydown: (e) => { if (e.key === "Enter") doGroup(); }
    });
    if (!g.touched) {
      g.touched = true;
      queueMicrotask(() => { input.focus(); input.select(); });
    }

    const already = Groups.names(state.list).filter((n) => n !== g.group);

    return el("div", {}, [
      heading(names.length === 1 ? "Put it in a group" : "Put them in a group",
        names.length === 1
          ? `Where ${names[0]} sits in the list.`
          : `Where ${names.join(", ")} sit in the list.`),
      gap(2),
      input,
      gap(2),
      already.length
        ? el("div", { class: "chips" }, already.map((n) =>
            button(n, { small: true, kind: "gh", onclick: () => { g.group = n; doGroup(); } })))
        : null,
      already.length ? gap(2) : null,
      g.error ? problem(g.error) : null,
      g.error ? gap(2) : null,
      note("A group is a heading, nothing more. It does not touch the layers, and the marks on them do not change. Leave it empty to take the variable out of its group.")
    ]);
  }

  async function doGroup() {
    const g = state.grouping;
    const answer = await Bridge.call("setVariableGroup", {
      names: g.names || [g.name],
      group: g.group.trim()
    });
    if (!answer.ok) { g.error = answer.error; App.repaint(); return; }
    state.grouping = null;
    state.picked.clear();
    await reload();
  }

  function groupRenameForm() {
    const r = state.renamingGroup;
    const input = el("input", {
      class: "in v", type: "text", value: r.to, "aria-label": "New group name",
      oninput: (e) => { r.to = e.target.value; },
      onkeydown: (e) => { if (e.key === "Enter") doRenameGroup(); }
    });
    queueMicrotask(() => { input.focus(); input.select(); });

    const count = state.list.filter((v) => (v.group || "") === r.from).length;
    return el("div", {}, [
      heading("Rename the group", `Currently called ${r.from}.`),
      gap(2),
      input,
      gap(2),
      r.error ? problem(r.error) : null,
      r.error ? gap(2) : null,
      note(`${count} variable${count === 1 ? "" : "s"} ${count === 1 ? "is" : "are"} in it. Nothing in the project changes: no layer carries a group.`)
    ]);
  }

  async function doRenameGroup() {
    const r = state.renamingGroup;
    const answer = await Bridge.call("renameGroup", { from: r.from, to: r.to.trim() });
    if (!answer.ok) { r.error = answer.error; App.repaint(); return; }
    state.renamingGroup = null;
    await reload();
  }

  /* Takes the heading away and leaves the variables where they are. */
  async function dissolve(section) {
    const answer = await Bridge.call("renameGroup", { from: section.name, to: "" });
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    await reload();
  }

  /* ---------- duplicate ---------- */

  /* The name is the only thing a duplicate needs, and it is almost
     always a small change to the one it came from - so the field opens
     with that name in it, selected. */
  function duplicateForm() {
    const d = state.duplicating;
    const source = state.list.find((v) => v.name === d.from);
    const input = el("input", {
      class: "in v", type: "text", value: d.to, "aria-label": "Name of the copy",
      oninput: (e) => { d.to = e.target.value; },
      onkeydown: (e) => { if (e.key === "Enter") doDuplicate(); }
    });
    queueMicrotask(() => { input.focus(); input.select(); });

    return el("div", {}, [
      heading("Duplicate the variable", `A copy of ${d.from}.`),
      gap(2),
      input,
      gap(2),
      d.error ? problem(d.error) : null,
      d.error ? gap(2) : null,
      note(source
        ? `Same type (${source.type})${source.group ? `, same group (${source.group})` : ""}, same fit settings. The copy starts unconnected: a mark on a layer names one variable, so nothing is connected to this one yet.`
        : "The copy starts unconnected.")
    ]);
  }

  async function doDuplicate() {
    const d = state.duplicating;
    const answer = await Bridge.call("duplicateVariable", { name: d.from, to: d.to.trim() });
    if (!answer.ok) { d.error = answer.error; App.repaint(); return; }
    state.duplicating = null;
    await reload();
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
    const typed = Groups.split(state.draft.name);
    const input = el("input", {
      class: "in v", type: "text", placeholder: "Name", value: state.draft.name,
      "aria-label": "New variable name",
      /* Repaints on every keystroke so the line underneath can say what
         a slash just did; the caret survives because the field says to
         keep it (js/app.js). */
      "data-keep-focus": "variables:new",
      oninput: (e) => { state.draft.name = e.target.value; App.repaint(); },
      onkeydown: (e) => { if (e.key === "Enter") doAdd(); }
    });

    const addButton = button("+ Add", { small: true, disabled: !typed.name, onclick: doAdd });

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
      /* Typing a slash is how a group is made, and the line under the
         field is where that is learnt: a person types "Headline /
         Awareness" once, sees what it did, and knows the rest. */
      typed.group && typed.name
        ? note(`Goes in the group ${typed.group}, called ${typed.name}.`)
        : note(`${hintFor(state.draft.type)} Type “Headline ${Groups.separator} Awareness” to put it in a group.`)
    ]);
  }

  function hintFor(type) {
    if (type === "Text") return "Words or numbers. Fit settings are set in Connect.";
    if (type === "Footage") return "A still or a video, one per market. Fit settings are set in Connect.";
    return "A logo, never cropped. Position is set in Connect.";
  }

  async function doAdd() {
    const typed = Groups.split(state.draft.name);
    const name = typed.name;
    if (!name) return;
    const answer = await Bridge.call("addVariable", { name, type: state.draft.type, group: typed.group });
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

  async function onDrop(e, i, onto) {
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const above = (e.clientY - box.top) < box.height / 2;
    cleanDragMarks();
    if (dragFrom === null) return;

    let to = above ? i : i + 1;
    if (to > dragFrom) to -= 1;
    const from = dragFrom;
    dragFrom = null;

    /* Rows are indexed in the order on screen, which is the sections
       one after another rather than the stored order. */
    const next = Groups.flat(state.list);
    const moved = next[from];
    const joining = (onto.group || "") !== (moved.group || "");
    if (to === from && !joining) return;

    next.splice(to, 0, next.splice(from, 1)[0]);
    if (joining) moved.group = onto.group || "";
    state.list = next;
    App.repaint();

    /* Dropping a row into another group is one gesture, so the move and
       the regrouping are one call and one undo step. */
    const order = Groups.flat(next).map((v) => v.name);
    const answer = joining
      ? await Bridge.call("setVariableGroup", { name: moved.name, group: moved.group, order })
      : await Bridge.call("reorderVariables", { order });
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
    if (state.grouping) {
      const many = (state.grouping.names || []).length > 1;
      return {
        status: null,
        actions: [
          button("Cancel", { onclick: () => { state.grouping = null; App.repaint(); } }),
          button(state.grouping.group.trim() ? (many ? "Put them there" : "Put it there")
                                             : (many ? "Take them out" : "Take it out"),
            { kind: "pri", onclick: doGroup })
        ]
      };
    }
    if (state.renamingGroup) {
      return {
        status: null,
        actions: [
          button("Cancel", { onclick: () => { state.renamingGroup = null; App.repaint(); } }),
          button("Rename", { kind: "pri", onclick: doRenameGroup })
        ]
      };
    }
    if (state.duplicating) {
      return {
        status: null,
        actions: [
          button("Cancel", { onclick: () => { state.duplicating = null; App.repaint(); } }),
          button("Duplicate", { kind: "pri", onclick: doDuplicate })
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
