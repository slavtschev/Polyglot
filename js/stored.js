/*
    stored.js  -  Settings: what Polyglot keeps in the project.

    Opened from the header. It was the foot of Organise, which is the
    first screen a person sees and the last place they need it: nothing
    here is part of getting started.
*/

const Stored = (() => {

  const { el, button, note, heading, gap, clear, append } = UI;

  let state = {
    stored: null,        /* what Polyglot has written into this project */
    error: null,
    forgetting: null,    /* "all" or "some" while the confirm is showing */
    forgot: null,        /* what was, in words */
    chosen: new Set(),   /* the stored items ticked, by id */
    anchor: null,
    opened: {}           /* the kinds of thing unfolded */
  };

  async function load() {
    const answer = await Bridge.call("storedData");
    state.stored = answer.ok ? answer.data : null;
    if (!answer.ok) state.error = answer.error;
  }

  function onEnter() {
    state.error = null;
    state.forgot = null;
    state.forgetting = null;
    state.chosen.clear();
  }

  function render(body) {
    clear(body);
    append(body, state.stored ? storedSection()
      : el("div", {}, [heading("What Polyglot has stored", ""), gap(2),
          state.error ? UI.problem(state.error) : note("Reading the project…")]));
  }

  function footer() {
    return { status: null, actions: [button("Done", { onclick: () => App.leaveSettings() })] };
  }

  /* ---------- what is stored ---------- */

  /* Polyglot's own data lives in the project file, so a project that
     was saved from another one carries it. Shown rather than hidden,
     item by item, and any of it can be forgotten on its own: one
     market's words, a preset nobody uses, the files a variable
     collected. */
  const KINDS = [
    { kind: "variable", label: "Variables" },
    { kind: "output",   label: "Output comps" },
    { kind: "content",  label: "Content, by market" },
    { kind: "files",    label: "Files collected, by variable" },
    { kind: "font",     label: "Fonts" },
    { kind: "preset",   label: "Export presets" },
    { kind: "market",   label: "Markets you added" },
    { kind: "accepted", label: "Check" }
  ];

  function idOf(item) {
    return `${item.kind}\u0000${item.key}`;
  }

  function storedSection() {
    const d = state.stored;
    const items = d.items || [];
    const chosen = items.filter((i) => state.chosen.has(idOf(i)));

    return el("div", {}, [
      state.error ? UI.problem(state.error) : null,
      state.error ? gap(2) : null,
      heading("What Polyglot has stored", `In ${d.project}, inside the project file itself. Tick anything it should forget.`),
      gap(2),
      state.forgot
        ? el("div", { class: "msg ok" }, [el("b", { text: "Forgotten. " }), state.forgot])
        : null,
      state.forgot ? gap(2) : null,
      items.length
        ? el("div", { class: "bx stored" }, KINDS.map((k) => storedKind(k, items)))
        : note("Nothing yet."),
      gap(2),
      state.forgetting ? forgetConfirm(chosen) : (items.length
        ? el("div", { class: "chips" }, [
            button(chosen.length ? `Forget ${chosen.length} item${chosen.length === 1 ? "" : "s"}…` : "Forget chosen…", {
              small: true, disabled: !chosen.length,
              onclick: () => { state.forgetting = "some"; App.repaint(); showConfirm(); }
            }),
            chosen.length
              ? button("Clear", { small: true, kind: "gh", onclick: () => { state.chosen.clear(); App.repaint(); } })
              : null,
            el("span", { style: "margin-left:auto" }, [
              button("Forget everything…", { small: true, kind: "gh",
                onclick: () => { state.forgetting = "all"; App.repaint(); showConfirm(); } })
            ])
          ])
        : null),
      gap(2),
      note("Save As and Collect Files carry this with the project, which is what keeps a copy working — and what makes a copy start with the original's content.")
    ]);
  }

  /* One kind of thing: the box ticks all of them, the rest of the line
     unfolds it. */
  function storedKind(k, items) {
    const mine = items.filter((i) => i.kind === k.kind);
    if (!mine.length) return null;
    const on = mine.filter((i) => state.chosen.has(idOf(i))).length;
    const open = !!state.opened[k.kind];

    return el("div", {}, [
      el("div", { class: "tr" }, [
        box(on === mine.length ? "on" : (on ? "part" : ""), `All of ${k.label}`, () => {
          for (const i of mine) {
            if (on === mine.length) state.chosen.delete(idOf(i)); else state.chosen.add(idOf(i));
          }
          state.forgetting = null;
          App.repaint();
        }),
        el("button", {
          class: "open", type: "button", "aria-expanded": open ? "true" : "false",
          onclick: () => { state.opened[k.kind] = !open; App.repaint(); }
        }, [
          el("span", { class: "nm folder", text: k.label }),
          el("span", { class: "m", text: on ? `${on} of ${mine.length}` : String(mine.length) }),
          el("span", { class: `turn${open ? " open" : ""}` }, [UI.chevron()])
        ])
      ]),
      open ? el("div", { class: "kids" }, mine.map((i) => storedItem(i, mine))) : null
    ]);
  }

  function storedItem(item, siblings) {
    const id = idOf(item);
    const on = state.chosen.has(id);
    return el("button", {
      class: "tr", type: "button", role: "checkbox", "aria-checked": on ? "true" : "false",
      onclick: (e) => {
        if (e.shiftKey && state.anchor) {
          for (const i of UI.between(siblings.map(idOf), state.anchor, id)) state.chosen.add(i);
        } else if (on) state.chosen.delete(id); else state.chosen.add(id);
        state.anchor = id;
        state.forgetting = null;
        App.repaint();
      }
    }, [
      el("span", { class: `ck${on ? " on" : ""}` }),
      el("span", { class: "nm", text: item.label }),
      el("span", { class: "m", text: item.detail })
    ]);
  }

  function box(mark, says, onclick) {
    return el("button", { class: `ck ${mark}`.trim(), type: "button", role: "checkbox",
      "aria-checked": mark === "on" ? "true" : (mark === "part" ? "mixed" : "false"),
      "aria-label": says, onclick });
  }

  /* The question opens at the foot of a long page: bring all of it up,
     buttons included, rather than leave the answer below the fold. */
  function showConfirm() {
    /* after the paint, which puts the page back where it was */
    setTimeout(() => {
      const box = document.querySelector("#body .forget-ask");
      if (box) box.scrollIntoView({ block: "nearest" });
    }, 0);
  }

  function forgetConfirm(chosen) {
    const all = state.forgetting === "all";
    const marked = chosen.filter((i) => i.kind === "variable").length;
    return el("div", { class: "forget-ask" }, [
      el("div", { class: "msg bad" }, [
        el("b", { text: all ? "Everything stored, all of it. "
          : `${chosen.map((i) => i.label).slice(0, 6).join(", ")}${chosen.length > 6 ? ` and ${chosen.length - 6} more` : ""}. ` }),
        "Comps, folders and files stay exactly where they are — this forgets, it does not delete.",
        all ? " Setup starts from nothing afterwards."
          : (marked ? ` Layers keep the ${marked === 1 ? "variable's mark" : "variables' marks"}, so adding the same name again connects them again.` : "")
      ]),
      gap(2),
      el("div", { class: "chips" }, [
        button(all ? "Forget it all" : `Forget ${chosen.length}`, { kind: "dg", small: true,
          onclick: () => (all ? forgetEverything() : forgetChosen(chosen)) }),
        button("Keep", { small: true, onclick: () => { state.forgetting = null; App.repaint(); } })
      ])
    ]);
  }

  async function forgetChosen(chosen) {
    const answer = await Bridge.call("forgetStored", {
      items: chosen.map((i) => ({ kind: i.kind, key: i.key }))
    });
    await forgotten(answer, chosen.length === 1 ? `${chosen[0].label} is gone.` : `${chosen.length} items are gone.`);
  }

  async function forgetEverything() {
    await forgotten(await Bridge.call("forgetEverything"), "Setup starts from nothing.");
  }

  async function forgotten(answer, said) {
    state.forgetting = null;
    if (!answer.ok) { state.error = answer.error; App.repaint(); return; }
    state.chosen.clear();
    state.anchor = null;
    state.forgot = said;
    /* the tabs and the strip read the store as well */
    await App.refresh();
  }

  return { load, render, footer, onEnter, title: "Settings" };
})();
