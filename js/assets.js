/*
    assets.js  -  what the chosen comps use, inside Content.

    Swapping files and pre-comps needs no variable and no market, so
    this is all Content shows while there are none, and one of its three
    views after that. It goes in the order the work does:

      the comps    which ones are being worked on. They start as Setup's
                   outputs, and choosing others here changes nothing there.
      what they use, as pictures, each saying in how many of them.
      a swap       chosen from Content's own library, for all of those
                   comps or some. It waits, shown as old and new.
      Apply        every waiting swap at once, as one undo step.

    A swap changes layers. What was there stays in the project, and a
    swapped layer knows what it had: Restore puts it back in one click,
    straight away, from the picture or from the swap screen.
*/

const Assets = (() => {

  const { el, note, gap, button, heading } = UI;

  const fresh = () => ({
    project: undefined,  /* whose comps these are: ids mean nothing elsewhere */
    comps: null,         /* chosen comp ids, or null before the first read */
    found: [],           /* the same, as {id, name} */
    localised: [],
    assets: null,
    error: null,
    kind: "all",         /* all | files | comps */
    find: "",
    waiting: [],         /* {id, to, comps, markets}: an asset can wait more
                            than once, for different comps */
    picking: null,       /* the comp tree, while choosing */
    busy: false,
    lit: null
  });
  let state = fresh();

  async function load() {
    let answer = await read();
    if (answer.ok && state.project !== undefined && answer.data.project !== state.project) {
      /* another project was opened */
      state = fresh();
      answer = await read();
    }
    state.error = answer.ok ? null : answer.error;
    if (!answer.ok) return;
    const d = answer.data;
    state.project = d.project;
    state.found = d.comps;
    state.comps = d.comps.map((c) => c.id);
    state.localised = d.localised;
    state.assets = d.assets.map((a) => (a.whole ? { ...a, path: `comp:${a.id}` } : a));
    /* a swap waiting for something no longer there is no swap */
    for (const w of state.waiting) {
      const a = assetOf(w.id);
      w.comps = a ? w.comps.filter((c) => a.comps.includes(c)) : [];
    }
    state.waiting = state.waiting.filter((w) => w.comps.length);
    if (!state.comps.length && !state.picking) await choose();
  }

  async function read() {
    if (!state.comps) {
      const outputs = await Bridge.call("getOutputs");
      state.comps = outputs.ok ? outputs.data.outputs.map((o) => o.id) : [];
    }
    return Bridge.call("assetsIn", { comps: state.comps });
  }

  function assetOf(id) {
    return (state.assets || []).find((a) => a.id === id);
  }

  function compName(id) {
    const c = state.found.find((x) => x.id === id);
    return c ? c.name : "";
  }

  /* ---------- which comps ---------- */

  async function choose() {
    const answer = await Bridge.call("projectTree");
    if (!answer.ok) { state.error = answer.error; return; }
    /* a market's comps are filled in the grid, where what they are
       given is remembered */
    const tree = answer.data.tree.filter((n) => !(n.kind === "folder" && n.name === "Localised"));
    const chosen = new Set(state.comps);
    if (!chosen.size) {
      const look = (nodes) => nodes.forEach((n) => (n.kind === "comp" ? n.selectedInProject && chosen.add(n.id) : look(n.children)));
      look(tree);
    }
    state.picking = { tree, chosen, open: new Set() };
    state.picking.open = new Set(CompTree.foldersWorthOpening(state.picking));
  }

  async function chosen() {
    state.comps = [...state.picking.chosen];
    state.picking = null;
    state.assets = null;
    App.repaint();
    await load();
    App.repaint();
  }

  function pickView() {
    const p = state.picking;
    return el("div", {}, [
      heading("Choose the comps to work on", "You’ll see what they use and can swap it there. Other comps stay as they are."),
      gap(2),
      p.tree.length ? el("div", {}, CompTree.rows(p))
        : note("There are no comps in this project yet."),
      state.comps.length || !p.tree.length ? null : el("div", {}, [gap(2), note("Comps selected in the Project panel are ticked already.")])
    ]);
  }

  /* ---------- what they use ---------- */

  function view(open, takesFiles, say) {
    if (state.error) return UI.problem(state.error);
    if (state.picking) return pickView();
    if (!state.assets) return note("Reading the comps…");

    const files = state.assets.filter((a) => !a.whole).length;
    const both = files && files < state.assets.length;
    const q = state.find.trim().toLowerCase();
    const shown = state.assets.filter((a) => (!both || state.kind === "all" || (state.kind === "comps") === a.whole)
      && (!q || `${a.name} ${a.folder} ${a.was.join(" ")}`.toLowerCase().includes(q)));
    shown.sort((a, b) => (a.whole - b.whole) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    const n = state.found.length;

    return el("div", {}, [
      el("div", { class: "working" }, [
        el("div", {}, [
          el("b", { text: `Working on ${n} comp${n === 1 ? "" : "s"}` }),
          el("span", { title: state.found.map((c) => c.name).join("\n"), text: state.found.map((c) => c.name).join(", ") })
        ]),
        button("Change", { small: true, title: "Choose other comps", onclick: () => choose().then(App.repaint) })
      ]),
      !state.assets.length ? note("These comps use no files or pre-comps yet.") : el("div", {}, [
        el("div", { class: "bar" }, [
          both ? el("div", { class: "sg" }, [["all", "All"], ["files", `Files ${files}`], ["comps", `Pre-comps ${state.assets.length - files}`]].map(([id, text]) =>
            el("button", { class: state.kind === id ? "on" : "", type: "button", text, "aria-pressed": state.kind === id ? "true" : "false",
              onclick: () => { state.kind = id; App.repaint(); } }))) : null,
          el("input", {
            class: "in v", type: "search", placeholder: "Find a file or pre-comp", value: state.find,
            "aria-label": "Find a file or pre-comp", "data-keep-focus": "assets:find",
            oninput: (e) => { state.find = e.target.value; App.repaint(); }
          })
        ]),
        shown.length ? null : note(`Nothing matches “${state.find.trim()}”.`),
        el("div", { class: "tiles" }, shown.map((a) => tile(a, open, takesFiles, say)))
      ]),
      gap()
    ]);
  }

  function tile(a, open, takesFiles, say) {
    const ws = waitingFor(a.id);
    const w = ws[ws.length - 1];
    const all = state.found.length;
    const act = w ? "Edit" : (a.missing ? "Find" : "Swap");
    const node = el("div", {
      class: `tile${a.missing ? " no" : ""}${w ? " waits" : ""}${state.lit && state.lit.has(a.id) ? " fresh" : ""}`, role: "button", tabindex: "0",
      "data-keep-focus": `asset:${a.id}`,
      "aria-label": w ? `Edit the swap of ${a.name}` : `${act} ${a.name}`,
      title: `${a.whole ? a.name : a.path}\nIn ${a.comps.map(compName).join(", ")}`,
      onclick: () => open(a),
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(a); } }
    }, [
      el("div", { class: `frame${w ? " pair" : ""}` }, [
        Pics.of(a.path, `asset/${a.id}`, a.missing ? "ghost" : ""),
        w ? Pics.of(w.to.path, `next/${a.id}`) : null,
        el("span", { class: "act", text: act }),
        a.swapped.length && !w ? UI.tool("back", `Restore ${list(a.was)}`, () => restore(a, a.swapped, say), { cls: "corner restore", disabled: state.busy }) : null
      ]),
      el("div", { class: "cap" }, [
        el("b", { text: a.name }),
        a.missing ? el("em", { text: "missing" }) : el("span", { text: `${a.comps.length} of ${all}` })
      ]),
      el("div", { class: `in-folder${w ? " next" : ""}`, text:
        w ? `→ ${w.to.name}${ws.length > 1 ? ` +${ws.length - 1}` : ""}`
          : (a.was.length ? `was ${a.was.join(", ")}` : (a.folder ? `${a.folder} /` : "Not in a folder")) })
    ]);
    if (a.whole) return node;
    return takesFiles(node, (paths) => open(a, paths[0]));
  }

  /* ---------- swaps waiting ---------- */

  function waitingFor(id) { return state.waiting.filter((w) => w.id === id); }

  /* The last word on a comp counts, so the others let go of it. */
  function wait(swap) {
    for (const w of waitingFor(swap.id)) w.comps = w.comps.filter((c) => !swap.comps.includes(c));
    state.waiting = state.waiting.filter((w) => w.comps.length).concat(swap);
  }

  /* Comps ticked for a swap that were not being worked on are from now,
     or the swap would not be seen to wait. */
  async function include(ids) {
    const more = ids.filter((id) => !state.comps.includes(id));
    if (!more.length) return;
    state.comps = state.comps.concat(more);
    await load();
    App.repaint();
  }

  function forget(swap) { state.waiting = state.waiting.filter((w) => w !== swap); }

  /* `say` is Content's: the message sits above whatever is showing. */
  async function apply(say) {
    const swaps = state.waiting.map((w) => ({ id: w.id, comps: w.comps, markets: w.markets,
      ...(w.to.id ? { to: w.to.id } : { path: w.to.path }) }));
    await send(swaps, say, () => { state.waiting = []; });
  }

  /* Back to the original, now. Other swaps go on waiting; what waits
     for this one goes, because it is no longer there to swap. */
  async function restore(a, comps, say) {
    if (!state.busy) await send([{ id: a.id, comps, back: true }], say);
  }

  async function send(swaps, say, done) {
    state.busy = true;
    App.repaint();
    const answer = await Bridge.call("swapAssets", { swaps });
    state.busy = false;
    if (!answer.ok) { say(answer.error); App.repaint(); return; }
    if (done) done();
    Pics.forgetComps();
    const s = says(answer.data);
    say(s.text, s.good);
    await load();
    state.lit = new Set(answer.data.done.filter((d) => d.to).map((d) => d.to.id));
    App.repaint();
    state.lit = null;
  }

  function list(names) {
    return names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`
      : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  }

  /* What came of it. Only what a person should look at makes it coral. */
  function says({ done, copies }) {
    const out = [];
    const look = [];
    for (const d of done) {
      if (!d.layers) { look.push(`Nothing in those comps shows ${d.name} any more.`); continue; }
      const split = done.filter((x) => x.id === d.id).length > 1;
      out.push(`${d.name} is ${d.back ? `back to ${list(d.originals)}` : `now ${d.to.name}`}${split || (d.back && d.comps.length < state.found.length) ? ` in ${list(d.comps)}` : ""}${d.back && d.markets.length ? `, and in ${list(d.markets)}` : ""}.`);
      if (d.shortBy) look.push(`${d.to.name} ends ${d.shortBy}s before its layer should.`);
      if (d.enlarged.length) {
        const worst = d.enlarged.reduce((a, b) => (b.percent > a.percent ? b : a));
        look.push(`${d.to.name} is enlarged past its own size, most in ${worst.comp} at ${worst.percent}%.`);
      }
      if (d.animated.length && d.resized) {
        look.push(`${list([...new Set(d.animated.map((a) => a.layer))])} has keyframes on its size or position, so those were left alone.`);
      }
      if (d.lost.length) look.push(`Nothing in ${d.to.name} is connected to ${d.lost.join(" or ")}. Connect ${d.lost.length === 1 ? "it" : "them"} in Setup.`);
    }
    const head = done.length > 3 ? [`${done.length} swaps applied.`] : out;
    if (done.some((d) => d.layers && !d.back)) head.push("The originals are still in the project.");
    if (copies.length) head.push(`${list([...new Set(copies.map((c) => c.name))])} ${copies.length === 1 ? "is" : "are"} used elsewhere, so a copy was changed.`);
    return { text: [...head, ...look].join(" "), good: !look.length };
  }

  /* After a missing file was found, which is not a swap. */
  function foundSays(d) {
    const small = d.before.width && d.after.width && (d.before.width !== d.after.width || d.before.height !== d.after.height);
    return { good: !small, text: `${d.was} is found, everywhere it is used.` + (small
      ? ` It is ${d.after.width}×${d.after.height} and was ${d.before.width}×${d.before.height}, so check how it sits.` : "") };
  }

  function footer(say, alone) {
    const p = state.picking;
    if (p) {
      const n = p.chosen.size;
      return {
        status: { state: n ? "ink" : "todo", text: n ? `${n} comp${n === 1 ? "" : "s"} chosen` : "No comps chosen yet" },
        actions: [
          state.comps.length ? button("Cancel", { onclick: () => { state.picking = null; App.repaint(); } }) : null,
          button("See what they use", { kind: "pri", disabled: !n, onclick: chosen })
        ].filter(Boolean)
      };
    }
    const n = state.waiting.length;
    if (n) {
      return {
        status: { state: "warn", text: `${n} swap${n === 1 ? "" : "s"} waiting` },
        actions: [
          button("Discard", { disabled: state.busy, onclick: () => { state.waiting = []; App.repaint(); } }),
          button(state.busy ? "Applying…" : `Apply ${n}`, { kind: "pri", disabled: state.busy, onclick: () => apply(say) })
        ]
      };
    }
    return { status: null, actions: alone ? [] : [button("Next: Check", { kind: "pri", arrow: true, onclick: () => App.goToTab("check") })] };
  }

  return { load, view, footer, restore, include, wait, waitingFor, forget, compName, list, foundSays,
    works: (id) => state.comps.includes(id), localised: () => state.localised, picking: () => !!state.picking };
})();
