/*
    footage.js  -  the project's own files, inside Content.

    Changing a file without localising anything: every file in the
    project as a picture, and swapping one swaps it wherever it is used.
    Whole pre-comps are swapped the same way, on the other side of the
    Files and Pre-comps switch. Nothing here needs a variable or a market, so it is all Content
    shows while there are none, and one of its three views after that.

    The files it could become are Content's own library, given a file to
    change in place of a variable.
*/

const Footage = (() => {

  const { el, note, gap } = UI;

  let state = { files: null, error: null, kind: "files", find: "", unused: false, fresh: null };

  async function load() {
    const comps = state.kind === "comps";
    const answer = await Bridge.call(comps ? "projectPrecomps" : "projectFiles");
    if (comps !== (state.kind === "comps")) return;
    state.error = answer.ok ? null : answer.error;
    state.files = !answer.ok ? []
      : (comps ? answer.data.comps.map((c) => ({ ...c, whole: true, path: `comp:${c.id}` })) : answer.data.files);
  }

  async function turnTo(kind) {
    if (state.kind === kind) return;
    Object.assign(state, { kind, files: null, find: "", unused: false });
    App.repaint();
    await load();
    App.repaint();
  }

  /* "5 comps, DE and AT among them", which is said before a swap. */
  function reach(f) {
    const n = f.comps.length;
    if (!n) return "Not used in any comp.";
    const where = f.markets.length > 5 ? `${f.markets.length} markets`
      : (f.markets.length > 1 ? `${f.markets.slice(0, -1).join(", ")} and ${f.markets[f.markets.length - 1]}` : f.markets[0]);
    return `Used in ${n} comp${n === 1 ? "" : "s"}${where ? `, reaching ${where}` : ""}.`;
  }

  function view(open, takesFiles) {
    if (state.error) return UI.problem(state.error);
    if (!state.files) return note("Reading the project…");
    const comps = state.kind === "comps";
    const kinds = el("div", { class: "sg", style: "margin-bottom:12px" }, [["files", "Files"], ["comps", "Pre-comps"]].map(([id, text]) =>
      el("button", { class: state.kind === id ? "on" : "", type: "button", text,
        "aria-pressed": state.kind === id ? "true" : "false", onclick: () => turnTo(id) })));
    if (!state.files.length) {
      return el("div", {}, [kinds, note(comps ? "No comp is used inside another yet." : "No footage in this project yet.")]);
    }

    const q = state.find.trim().toLowerCase();
    const idle = state.files.filter((f) => !f.comps.length).length;
    const files = state.files.filter((f) => (state.unused || f.comps.length || f.missing)
      && (!q || `${f.name} ${f.folder} ${f.comps.join(" ")} ${f.markets.join(" ")}`.toLowerCase().includes(q)));
    /* by folder, so what is kept together stands together, but in one
       grid: a heading for each would leave most rows one picture wide */
    files.sort((a, b) => a.folder.toLowerCase().localeCompare(b.folder.toLowerCase()) || a.name.localeCompare(b.name));

    return el("div", {}, [
      kinds,
      el("div", { class: "bar" }, [
        el("input", {
          class: "in v", type: "search", placeholder: comps ? "Find a pre-comp or folder" : "Find a file, folder or comp", value: state.find,
          "aria-label": comps ? "Find a pre-comp" : "Find a file", "data-keep-focus": "footage:find",
          oninput: (e) => { state.find = e.target.value; App.repaint(); }
        }),
        idle && idle < state.files.length
          ? el("button", { class: `flt${state.unused ? " on" : ""}`, type: "button", text: `Unused ${idle}`,
              title: "Show the files no comp uses as well", "aria-pressed": state.unused ? "true" : "false",
              onclick: () => { state.unused = !state.unused; App.repaint(); } })
          : null
      ]),
      files.length ? null : note(q ? `Nothing matches “${state.find.trim()}”.` : "No comp uses a file."),
      el("div", { class: "tiles" }, files.map((f) => tile(f, open, takesFiles))),
      gap()
    ]);
  }

  function tile(f, open, takesFiles) {
    const n = f.comps.length;
    const node = el("div", {
      class: `tile${f.missing ? " no" : ""}${state.fresh === f.id ? " fresh" : ""}`, role: "button", tabindex: "0",
      "data-keep-focus": `footage:${f.id}`,
      "aria-label": `Replace ${f.name}`, title: `${f.whole ? f.name : f.path}\n${reach(f)}`,
      onclick: () => open(f),
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(f); } }
    }, [
      el("div", { class: "frame" }, [
        Pics.of(f.path, `project/${f.id}`, f.missing ? "ghost" : ""),
        el("span", { class: "act", text: f.missing ? "Find" : (f.whole ? "Swap" : "Replace") })
      ]),
      el("div", { class: "cap" }, [
        el("b", { text: f.name }),
        f.missing ? el("em", { text: "missing" })
          : el("span", { text: n ? `${n} comp${n === 1 ? "" : "s"}` : "unused" })
      ]),
      el("div", { class: "in-folder", text: f.folder ? `${f.folder} /` : "Not in a folder" })
    ]);
    if (f.whole) return node;
    /* A file let go here is not swapped in at once: what it reaches is
       on the next screen, and that is said first. */
    return takesFiles(node, (paths) => open(f, paths[0]));
  }

  /* What came of a swap. The layers keep their scale, so another size
     or a shorter clip shows, and is for a person to look at. */
  function says(done, f) {
    const { before, after } = done;
    const n = done.comps.length;
    const out = [`${f.name} is now ${done.name || Pics.nameOf(done.path)}${n ? ` in ${n} comp${n === 1 ? "" : "s"}` : ""}.`];
    let look = false;
    if (before.width && after.width && (before.width !== after.width || before.height !== after.height)) {
      out.push(`It is ${after.width}×${after.height} and the old one was ${before.width}×${before.height}. Layers keep their scale, so check how it sits.`);
      look = true;
    }
    if (before.seconds && after.seconds && after.seconds < before.seconds) {
      out.push(`It runs ${after.seconds}s, ${Math.round((before.seconds - after.seconds) * 100) / 100}s shorter than before.`);
      look = true;
    }
    if (done.lost && done.lost.length) {
      out.push(`Nothing in it is connected to ${done.lost.join(" or ")}. Connect ${done.lost.length === 1 ? "it" : "them"} in Setup.`);
      look = true;
    }
    return { text: out.join(" "), good: !look };
  }

  function lit(id) { state.fresh = id; }

  return { load, view, reach, says, lit };
})();
