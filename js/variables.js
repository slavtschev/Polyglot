/*
    variables.js  -  Setup step 3.

    A name and a type. Everything done to a variable is done where it
    stands: renamed in its own row, copied to the line below, deleted from
    the row. None of it opens another screen.

      click            choose it
      Shift + click    choose everything between
      Cmd/Ctrl + click add it to what is chosen, as the square does
      double click     rename it
      right click      everything, as a menu
      drag             reorder, or move to another group

    A rename rewrites the marks on the layers and a delete clears them, so
    both say what they will touch.
*/

const Variables = (() => {

  const { el, label, button, note, heading, hr, gap, problem, clear, svg, append, tool } = UI;

  const TYPES = ["Text", "Footage", "Pre-comp"];

  let state = {
    list: null,
    error: null,
    draft: { name: "", type: "Text" },
    renaming: null,      /* {from, to, error} while a name is a field */
    deleting: null,      /* the names a delete is being asked about */
    renamingGroup: null, /* {from, to, error} */
    /* Groups are a heading over the list, so what is folded away and
       what is being searched for are the panel's business and are not
       stored in the project. */
    collapsed: {},
    search: "",
    picked: new Set(),
    anchor: null,        /* where a Shift + click measures from */
    fresh: new Set()     /* copies just made, lit up once */
  };

  /* Nothing in progress is dropped here: After Effects coming forward
     reads the project again, and that must not close a name somebody
     is halfway through typing. */
  async function load() {
    const answer = await Bridge.call("getVariables");
    state.error = answer.ok ? null : answer.error;
    state.list = answer.ok ? answer.data.variables : null;

    /* what has gone cannot stay chosen, or half renamed */
    const here = new Set((state.list || []).map((v) => v.name));
    for (const name of [...state.picked]) if (!here.has(name)) state.picked.delete(name);
    if (state.renaming && !here.has(state.renaming.from)) state.renaming = null;
    if (state.deleting && !state.deleting.every((n) => here.has(n))) state.deleting = null;
  }

  function onEnter() {
    state.renaming = null;
    state.renamingGroup = null;
    state.deleting = null;
    state.picked.clear();
    state.anchor = null;
  }

  async function reload() {
    await load();
    App.repaint();
    App.recountSteps();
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

    append(body,
      heading("Define the variables", "Name what changes per market and choose its type."),
      gap(2),
      state.error ? problem(state.error) : null,
      state.error ? gap(2) : null,
      searchBox(),
      state.list.length ? listing() : emptyList(),
      state.list.length ? hr() : gap(2),
      newVariable()
    );
    state.fresh.clear();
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

  /* ---------- choosing ---------- */

  /* The names in the order they are on screen, which is what a range
     runs through: a folded group is not in it. */
  function onScreen() {
    if (state.search.trim()) {
      return state.list.filter((v) => Groups.matches(v, state.search)).map((v) => v.name);
    }
    return Groups.sections(state.list)
      .filter((s) => !s.name || !state.collapsed[s.name])
      .reduce((all, s) => all.concat(s.items.map((v) => v.name)), []);
  }

  /* As a list behaves everywhere else. `adds` is the square, which
     adds without a key held. */
  function choose(e, name, adds) {
    state.deleting = null;
    if (e.shiftKey && state.anchor) {
      state.picked = new Set(UI.between(onScreen(), state.anchor, name));
    } else if (adds || e.metaKey || e.ctrlKey) {
      if (state.picked.has(name)) state.picked.delete(name); else state.picked.add(name);
      state.anchor = name;
    } else {
      const alone = state.picked.size === 1 && state.picked.has(name);
      state.picked = new Set(alone ? [] : [name]);
      state.anchor = alone ? null : name;
    }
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
              naming: state.renamingGroup && state.renamingGroup.from === section.name ? groupField() : null,
              menu: tool("dots", `Menu for the group ${section.name}`,
                (e) => openGroupMenu(section, e.currentTarget), { cls: "end" })
            })
          : (Groups.any(state.list) ? Groups.looseHead(section, true) : null),
        folded ? null : el("div", {}, section.items.map((v) => rowFor(v, at(v), false)))
      ]);
    }));
  }

  /* ---------- a variable ---------- */

  function rowFor(v, i, searching) {
    if (state.deleting && state.deleting.length === 1 && state.deleting[0] === v.name) {
      return deleteRow(v);
    }
    const picked = state.picked.has(v.name);
    const naming = state.renaming && state.renaming.from === v.name;

    const row = el("div", {
      class: `r pick${picked ? " on" : ""}${picked && state.picked.size === 1 ? " alone" : ""}${state.fresh.has(v.name) ? " fresh" : ""}`,
      role: "button",
      tabindex: naming ? null : "0",
      "aria-pressed": picked ? "true" : "false",
      "data-keep-focus": naming ? null : `variable:${v.name}`,
      onclick: (e) => {
        if (naming) return;
        if (twice(e, v.name)) { startRename(v.name); return; }
        choose(e, v.name);
      },
      oncontextmenu: (e) => { e.preventDefault(); openRowMenu(v, { x: e.clientX, y: e.clientY }); },
      onkeydown: (e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); choose(e, v.name); }
        if (e.key === "F2") { e.preventDefault(); startRename(v.name); }
        if (e.key === "Escape") { state.picked.clear(); App.repaint(); }
        if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(chosenWith(v.name)); }
      },
      /* While a search is on, what is on screen is not the stored
         order, so dragging it would reorder something other than what
         is seen. */
      draggable: searching || naming ? "false" : "true",
      ondragstart: (e) => onDragStart(e, i),
      ondragover: (e) => onDragOver(e, i),
      ondragleave: (e) => e.currentTarget.classList.remove("drop-above", "drop-below"),
      ondrop: (e) => onDrop(e, i, v),
      ondragend: () => cleanDragMarks()
    }, [
      searching
        ? el("span", { class: "grip", style: "opacity:0" }, [gripIcon()])
        : el("span", { class: "grip", title: "Drag to reorder" }, [gripIcon()]),
      el("button", {
        class: "tick-box",
        type: "button",
        role: "checkbox",
        "aria-checked": picked ? "true" : "false",
        "aria-label": `Add ${v.name} to the selection`,
        onclick: (e) => { e.stopPropagation(); choose(e, v.name, true); }
      }, [UI.sq(picked ? "ok" : "todo")]),
      naming ? nameField() : el("span", { class: "label name" }, [
        el("span", { class: "nm", text: v.name, title: "Double-click to rename" }),
        /* The group is shown on the row only while searching, where
           there are no headings to read it from. */
        searching && v.group ? el("span", { class: "in-grp", text: v.group }) : null
      ]),
      naming ? null : el("span", { class: "row-tools" }, [
        el("span", { class: "tg", text: v.type }),
        /* on the right, all three: beside the name, the pencil was
           where people click to choose the row */
        el("span", { class: "slide" }, [
          tool("pencil", `Rename ${v.name}`, () => startRename(v.name)),
          tool("copy", `Duplicate ${v.name}`, () => duplicate([v.name])),
          tool("bin", `Delete ${v.name}`, () => remove([v.name]), { danger: true })
        ])
      ])
    ]);

    if (!naming) return row;
    const r = state.renaming;
    return el("div", {}, [row, r.error || v.marks
      ? el("p", { class: `under-row${r.error ? " bad" : ""}`, text: r.error
          || `${layers(v.marks)} marked with it. The mark${v.marks === 1 ? "" : "s"} will be renamed too.` })
      : null]);
  }

  /* A second click on the same name soon after the first. Timed here
     because the first click redraws the row, and a browser's own
     double click wants both on the same element. */
  let last = { name: null, at: 0 };

  function twice(e, name) {
    const now = Date.now();
    const yes = !e.shiftKey && !e.metaKey && !e.ctrlKey &&
      last.name === name && now - last.at < 400 && !!e.target.closest(".nm");
    last = yes ? { name: null, at: 0 } : { name, at: now };
    return yes;
  }

  function layers(n) {
    return `${n} layer${n === 1 ? " is" : "s are"}`;
  }

  /* The row that was used, or everything chosen if it is one of them. */
  function chosenWith(name) {
    return state.picked.has(name) ? onScreen().filter((n) => state.picked.has(n)) : [name];
  }

  function gripIcon() {
    return svg(8, 14,
      '<circle cx="1.5" cy="2" r="1.1" fill="currentColor"/><circle cx="6.5" cy="2" r="1.1" fill="currentColor"/>' +
      '<circle cx="1.5" cy="7" r="1.1" fill="currentColor"/><circle cx="6.5" cy="7" r="1.1" fill="currentColor"/>' +
      '<circle cx="1.5" cy="12" r="1.1" fill="currentColor"/><circle cx="6.5" cy="12" r="1.1" fill="currentColor"/>');
  }

  /* ---------- the menus ---------- */

  /* Right click. Nothing here that cannot be done another way except
     filing one variable on its own. */
  function openRowMenu(v, at) {
    const names = chosenWith(v.name);
    const many = names.length > 1;
    UI.menu(at, [
      many ? null : UI.menuItem("Rename", () => startRename(v.name)),
      UI.menuItem(many ? `Duplicate ${names.length}` : "Duplicate", () => duplicate(names)),
      UI.menuItem("Group…", () => openGroupPicker(names, at)),
      UI.menuItem(many ? `Delete ${names.length}` : "Delete", () => remove(names), { danger: true })
    ]);
  }

  function openGroupMenu(section, anchor) {
    UI.menu(anchor, [
      UI.menuItem("Rename the group", () => {
        state.renamingGroup = { from: section.name, to: section.name, error: null };
        App.repaint();
      }),
      UI.menuItem("Take the group apart", () => dissolve(section))
    ]);
  }

  /* ---------- groups ---------- */

  /* The groups there are, and a field for one there is not. */
  function openGroupPicker(names, at) {
    const grouped = names.some((n) => state.list.find((v) => v.name === n).group);
    const field = el("input", {
      class: "in v", type: "text", placeholder: "New group", "aria-label": "New group",
      onkeydown: (e) => {
        if (e.key === "Enter" && field.value.trim()) { UI.closeMenu(); group(names, field.value.trim()); }
      }
    });
    UI.menu(at, [
      el("div", { class: "l", style: "padding:6px 12px 10px", text: `Group ${names.length === 1 ? names[0] : `${names.length} variables`}` }),
      ...Groups.names(state.list).map((g) => UI.menuItem(g, () => group(names, g))),
      el("div", { style: "padding:4px" }, [field]),
      grouped ? UI.menuItem("Take out of the group", () => group(names, "")) : null
    ]);
    field.focus();
  }

  async function group(names, to) {
    await write("setVariableGroup", { names, group: to }, () => state.picked.clear());
  }

  function groupField() {
    const r = state.renamingGroup;
    return inline({
      value: r.to, says: "New group name", key: "variables:group",
      oninput: (text) => { r.to = text; },
      done: () => {
        if (r.busy || state.renamingGroup !== r) return;
        r.busy = true;
        state.renamingGroup = null;
        const to = r.to.trim();
        /* an empty name would take the group apart, which has a menu
           item of its own and should not happen by accident */
        if (!to || to === r.from) { App.repaint(); return; }
        write("renameGroup", { from: r.from, to });
      },
      cancel: () => { state.renamingGroup = null; App.repaint(); }
    }, r);
  }

  /* Takes the heading away and leaves the variables where they are. */
  async function dissolve(section) {
    await write("renameGroup", { from: section.name, to: "" });
  }

  /* ---------- a name, edited where it stands ---------- */

  /* Enter or a click elsewhere keeps it, Escape does not. */
  function inline(o, r) {
    const input = el("input", {
      class: "in v inline", type: "text", value: o.value, "aria-label": o.says,
      "data-keep-focus": o.key,
      onclick: (e) => e.stopPropagation(),
      oninput: (e) => o.oninput(e.target.value),
      onkeydown: (e) => {
        e.stopPropagation();
        if (e.key === "Enter") o.done();
        if (e.key === "Escape") o.cancel();
      },
      /* a repaint takes the field away too, and that is not leaving it */
      onblur: () => setTimeout(() => {
        if (input.isConnected && document.activeElement !== input) o.done();
      }, 0)
    });
    if (!r.opened) {
      r.opened = true;
      queueMicrotask(() => { input.focus(); input.select(); });
    }
    return input;
  }

  function startRename(name) {
    state.picked = new Set([name]);
    state.anchor = name;
    state.deleting = null;
    state.renaming = { from: name, to: name, error: null };
    App.repaint();
  }

  function nameField() {
    const r = state.renaming;
    return inline({
      value: r.to, says: "New name", key: "variables:rename",
      oninput: (text) => { r.to = text; },
      done: () => rename(r),
      cancel: () => { state.renaming = null; App.repaint(); }
    }, r);
  }

  async function rename(r) {
    if (r.busy || state.renaming !== r) return;
    const to = r.to.trim();
    if (!to || to === r.from) { state.renaming = null; App.repaint(); return; }

    r.busy = true;
    const answer = await Bridge.call("renameVariable", { from: r.from, to });
    r.busy = false;
    if (!answer.ok) { r.error = answer.error; App.repaint(); return; }
    state.renaming = null;
    state.picked = new Set([to]);
    state.anchor = to;
    await reload();
  }

  /* ---------- duplicate ---------- */

  /* No name is asked for. The copy is under the original, chosen and
     lit, with the next free name; a double click changes it. */
  async function duplicate(names) {
    await write("duplicateVariable", { names }, (data) => {
      state.picked = new Set(data.names);
      state.anchor = data.names[0];
      state.fresh = new Set(data.names);
    });
  }

  /* ---------- delete ---------- */

  /* Asked about only where it takes something with it. A variable on no
     layer goes at once. */
  function remove(names) {
    if (marksOn(names)) {
      state.deleting = names;
      App.repaint();
    } else {
      doDelete(names);
    }
  }

  function marksOn(names) {
    return state.list.filter((v) => names.includes(v.name)).reduce((n, v) => n + v.marks, 0);
  }

  function deleteRow(v) {
    return el("div", { class: "r pick asking" }, [
      el("span", { class: "label" }, [
        el("b", { text: `Delete ${v.name}? ` }),
        `${v.marks} layer${v.marks === 1 ? "" : "s"} will be disconnected.`
      ]),
      el("span", { class: "row-tools" }, [
        button("Keep", { small: true, onclick: () => { state.deleting = null; App.repaint(); } }),
        button("Delete", { small: true, kind: "dg", onclick: () => doDelete([v.name]) })
      ])
    ]);
  }

  async function doDelete(names) {
    state.deleting = null;
    await write("deleteVariable", { names });
  }

  /* One change to the list: ask, note what it answered, read again. */
  async function write(what, args, then) {
    const answer = await Bridge.call(what, args);
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    if (then) then(answer.data);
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
    if (type === "Footage") return "A picture, a video or a logo, one per market. Fit and position are set in Connect.";
    return "A whole pre-comp, swapped for another one per market. Fit is set in Connect.";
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
    if (!state.list) return { status: null, actions: [] };

    /* Several chosen: what can be done to a set takes the footer, which
       is always on screen and moves nothing in the list. */
    if (state.deleting && state.deleting.length > 1) {
      const n = state.deleting.length;
      const marks = marksOn(state.deleting);
      return {
        status: { state: "warn", text: `${marks} layer${marks === 1 ? "" : "s"} will be disconnected` },
        actions: [
          button("Keep", { onclick: () => { state.deleting = null; App.repaint(); } }),
          button(`Delete ${n}`, { kind: "dg", onclick: () => doDelete(state.deleting) })
        ]
      };
    }
    if (state.picked.size > 1) {
      const names = chosenWith([...state.picked][0]);
      return {
        status: { state: "ink", text: `${names.length} chosen` },
        actions: [
          tool("copy", `Duplicate ${names.length} variables`, () => duplicate(names)),
          tool("bin", `Delete ${names.length} variables`, () => remove(names), { danger: true }),
          button("Clear", { onclick: () => { state.picked.clear(); App.repaint(); } }),
          button("Group…", { kind: "pri", onclick: (e) => openGroupPicker(names, e.currentTarget) })
        ]
      };
    }

    const n = state.list.length;
    return {
      status: { state: n ? "ok" : "todo", text: n ? `${n} variable${n === 1 ? "" : "s"}` : "No variables yet" },
      actions: [button("Next: Connect", { kind: "pri", arrow: true, disabled: n === 0, onclick: () => App.goToStep("connect") })]
    };
  }

  return { load, render, footer, onEnter, title: "Variables" };
})();
