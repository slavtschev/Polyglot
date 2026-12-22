/*
    groups.js  -  variables, gathered under headings.

    A project with thirty variables is one long list, and the list is
    read three times over: here in Setup, again in Connect, and again in
    Content for every market. So the grouping lives in one place and all
    three screens show the same sections in the same order.

    A group is only a heading. It is not part of the variable's name,
    because the name is what the mark on a layer says: renaming a group
    would otherwise rewrite every mark on every layer in every localised
    comp. See host/variables.jsx.

    Typing "Headline / Awareness" into the name field is how a group is
    usually made - it reads as a path and it saves a second field - but
    what is stored is a group and a name, separately.
*/

const Groups = (() => {

  const SEP = "/";

  /* The variables in display order, gathered under their group. Groups
     keep the order they first appear in, so a person's own order is
     kept; the ungrouped ones come last, under no heading of their own. */
  function sections(list) {
    const out = [];
    const at = {};
    let loose = null;

    for (const v of list || []) {
      const g = v.group || "";
      if (!g) {
        if (!loose) loose = { name: "", items: [] };
        loose.items.push(v);
        continue;
      }
      if (at[g] === undefined) { at[g] = out.length; out.push({ name: g, items: [] }); }
      out[at[g]].items.push(v);
    }
    if (loose) out.push(loose);
    return out;
  }

  /* Every group in use, for offering them rather than asking a person
     to spell one again. */
  function names(list) {
    return sections(list).map((s) => s.name).filter(Boolean);
  }

  function any(list) {
    return names(list).length > 0;
  }

  /* "Headline / Awareness" -> {group: "Headline", name: "Awareness"}.
     Only the first slash counts, so a name may contain one. */
  function split(typed) {
    const text = String(typed || "");
    const cut = text.indexOf(SEP);
    if (cut === -1) return { group: "", name: text.trim() };
    return {
      group: text.slice(0, cut).trim(),
      name: text.slice(cut + 1).trim()
    };
  }

  /* The flat order the host wants: the sections, concatenated. */
  function flat(list) {
    return sections(list).reduce((all, s) => all.concat(s.items), []);
  }

  /* Does this variable answer to what was typed in the search box?
     The group counts too, so searching "legal" finds everything filed
     under Legal even when no name says so. */
  function matches(v, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return true;
    return `${v.name} ${v.group || ""} ${v.type}`.toLowerCase().includes(q);
  }

  /* The heading over a section, drawn the same way on all three
     screens. `fold` is left out where there is nothing to fold - a
     screen that cannot hide its rows should not pretend it can - and
     `menu` only Setup passes, since only there can a group be changed. */
  function head(section, options) {
    const o = options || {};
    const folded = !!o.folded;
    return UI.el("div", { class: "grp-head" }, [
      o.onFold
        ? UI.el("button", {
            class: `fold${folded ? " shut" : ""}`,
            type: "button",
            "aria-expanded": folded ? "false" : "true",
            "aria-label": `${folded ? "Show" : "Hide"} ${section.name}`,
            onclick: o.onFold
          }, [chevron()])
        : null,
      /* the field, while the group is being renamed where it stands */
      o.naming || UI.el("span", { class: "nm", text: section.name }),
      UI.el("span", { class: "ct", text: String(section.items.length) }),
      o.menu || null
    ]);
  }

  /* Only drawn once something else is in a group: until then there is
     nothing for these to be "other" than. */
  function looseHead(section, indent) {
    return UI.el("div", { class: `grp-head loose${indent ? "" : " flush"}` }, [
      UI.el("span", { class: "nm", text: "Not in a group" }),
      UI.el("span", { class: "ct", text: String(section.items.length) })
    ]);
  }

  function chevron() {
    return UI.svg(10, 6, '<path d="M1 1.5 L5 5 L9 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>');
  }

  return { separator: SEP, sections, names, any, split, flat, matches, head, looseHead };
})();
