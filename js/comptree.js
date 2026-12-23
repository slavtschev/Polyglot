/*
    comptree.js  -  the project's comps in their folders, to tick.

    Setup's Outputs and Content's Assets both ask which comps, so both
    show the same tree. The caller owns what is chosen:

      pick = { tree, chosen: Set of comp ids, open: Set of folder ids }

    Ticking a folder ticks everything in it; a folder whose comps are
    only partly ticked shows the part mark.
*/

const CompTree = (() => {

  const { el, svg } = UI;

  /* Open the folders on the way to something already chosen, so the user
     sees their selection rather than having to hunt for it. A folder with
     nothing chosen inside stays shut, however near the top it sits. With
     nothing chosen at all, open the top level so the panel is not a wall
     of closed folders. */
  function foldersWorthOpening(pick, nodes = pick.tree, depth = 0, out = []) {
    const anyChosen = pick.chosen.size > 0;
    for (const n of nodes) {
      if (n.kind !== "folder") continue;
      if (anyChosen ? hasChosen(pick, n) : depth === 0) out.push(n.id);
      foldersWorthOpening(pick, n.children, depth + 1, out);
    }
    return out;
  }

  function hasChosen(pick, node) {
    return comps(node).some((c) => pick.chosen.has(c.id));
  }

  /* Every comp at or below a node. */
  function comps(node, out = []) {
    for (const n of (node.children || [])) {
      if (n.kind === "comp") out.push(n);
      else comps(n, out);
    }
    return out;
  }

  /* One row per folder or comp, indented by depth with a hairline guide
     for each level above it. */
  function rows(pick, nodes = pick.tree, depth = 0, out = []) {
    for (const node of nodes) {
      out.push(rowFor(pick, node, depth));
      if (node.kind === "folder" && pick.open.has(node.id)) {
        rows(pick, node.children, depth + 1, out);
      }
    }
    return out;
  }

  function rowFor(pick, node, depth) {
    const isFolder = node.kind === "folder";
    const inside = isFolder ? comps(node) : [];
    const picked = isFolder ? inside.filter((c) => pick.chosen.has(c.id)).length : 0;
    const mark = isFolder
      ? (picked === 0 ? "" : (picked === inside.length ? "on" : "part"))
      : (pick.chosen.has(node.id) ? "on" : "");

    const guides = [];
    for (let i = 0; i < depth; i++) {
      guides.push(el("span", { class: "g", style: `left:${6 + i * 22}px` }));
    }

    const caret = isFolder
      ? el("button", {
          class: "cv",
          type: "button",
          "aria-label": pick.open.has(node.id) ? "Collapse" : "Expand",
          onclick: (e) => { e.stopPropagation(); toggleOpen(pick, node.id); }
        }, [pick.open.has(node.id) ? caretDown() : caretRight()])
      : el("span", { class: "cv" });

    /* The whole line works, not only the box on it: a comp is ticked,
       a folder opens, and the box ticks what a folder holds. */
    return el("div", { class: "tr go", style: `padding-left:${depth * 22}px`,
      onclick: (e) => { if (isFolder) toggleOpen(pick, node.id); else toggle(pick, node, e); } }, [
      ...guides,
      caret,
      el("button", {
        class: `ck ${mark}`.trim(),
        type: "button",
        role: "checkbox",
        "aria-checked": mark === "on" ? "true" : (mark === "part" ? "mixed" : "false"),
        "aria-label": node.name,
        onclick: (e) => { e.stopPropagation(); toggle(pick, node, e); }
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

  function toggleOpen(pick, id) {
    if (pick.open.has(id)) pick.open.delete(id);
    else pick.open.add(id);
    App.repaint();
  }

  function compsOnScreen(pick, nodes) {
    return nodes.reduce((all, n) => all.concat(
      n.kind === "comp" ? [n.id] : (pick.open.has(n.id) ? compsOnScreen(pick, n.children) : [])), []);
  }

  /* Ticking a folder ticks everything in it; untick clears the lot. */
  function toggle(pick, node, e) {
    if (e && e.shiftKey && pick.anchor !== undefined && node.kind === "comp") {
      /* everything between, as in any list */
      for (const id of UI.between(compsOnScreen(pick, pick.tree), pick.anchor, node.id)) pick.chosen.add(id);
    } else if (node.kind === "comp") {
      if (pick.chosen.has(node.id)) pick.chosen.delete(node.id);
      else pick.chosen.add(node.id);
    } else {
      const inside = comps(node);
      const allOn = inside.every((c) => pick.chosen.has(c.id));
      for (const c of inside) {
        if (allOn) pick.chosen.delete(c.id);
        else pick.chosen.add(c.id);
      }
    }
    if (node.kind === "comp") pick.anchor = node.id;
    App.repaint();
  }

  return { rows, comps, foldersWorthOpening };
})();
