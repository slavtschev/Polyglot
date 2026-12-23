/*
    app.js  -  the panel shell.

    Four tabs, five steps in the Setup rail. The rail and the Next
    buttons are the guided way through, and no tab waits for it: Content,
    Check and Export were locked until something was localised, which
    kept a person who only wanted to render two comps, or swap a file,
    outside the door. Each works with what the project has.

    Each step owns its body and its footer, so the shell does not need to
    know what any step contains.
*/

const App = (() => {

  const { el, button, clear } = UI;

  const TABS = [
    { id: "setup",   n: "01", label: "Setup",   view: null },
    { id: "content", n: "02", label: "Content", view: Content },
    { id: "check",   n: "03", label: "Check",   view: Check },
    { id: "export",  n: "04", label: "Export",  view: Export }
  ];

  const STEPS = [
    { id: "organise",  label: "Organise",  view: Organise },
    { id: "outputs",   label: "Outputs",   view: Outputs },
    { id: "variables", label: "Variables", view: Variables },
    { id: "connect",   label: "Connect",   view: Connect },
    { id: "localise",  label: "Localise",  view: Localise }
  ];

  /* What Polyglot keeps in the project. Opened from the header and not a
     tab, because nothing in the work leads there. */
  const SETTINGS = { id: "settings", label: "Settings", view: Stored };

  function tabOf(id) {
    return id === SETTINGS.id ? SETTINGS : TABS.find((t) => t.id === id);
  }

  let state = {
    tab: "setup",
    cameFrom: "setup",         /* the tab Settings goes back to */
    complete: {},              /* step -> whether it is done, not passed */
    step: "organise",
    project: null,
    projectError: null,
    census: null,              /* the last answer from localisedState */
    loading: true
  };

  const dom = {};

  async function start() {
    dom.file = document.getElementById("file");
    dom.refresh = document.getElementById("refresh");
    dom.tabs = document.getElementById("tabs");
    dom.steps = document.getElementById("steps");
    dom.body = document.getElementById("body");
    dom.foot = document.getElementById("foot");
    dom.said = document.getElementById("said");
    dom.foreign = document.getElementById("foreign");

    dom.refresh.addEventListener("click", () => refresh(true));
    document.getElementById("settings").addEventListener("click", () =>
      (state.tab === SETTINGS.id ? leaveSettings() : goToTab(SETTINGS.id)));
    watchPresses();
    /* A file let go anywhere but on a field that takes one would open
       in place of the panel. */
    for (const type of ["dragover", "drop"]) {
      window.addEventListener(type, (e) => {
        if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) e.preventDefault();
      });
    }
    Bridge.onProjectChange(() => refresh());

    /* The market list, config file and the project's own, before the
       first paint: every tab names a market somewhere. */
    await Markets.ready();
    await refresh();
  }

  /* Pressing Refresh asks After Effects what is there now. It used to
     answer silently, which is indistinguishable from doing nothing -
     and when a market's comps had been deleted by hand it really did
     nothing, because the panel believed the store. So: read the project,
     then say what changed. */
  async function refresh(said) {
    state.loading = true;
    paint();

    const before = census();

    const [info, localised, stored, flagged] = await Promise.all([
      Bridge.call("projectInfo"),
      Bridge.call("localisedState"),
      Bridge.call("storedData"),
      Bridge.call("flagged")
    ]);
    if (flagged.ok) Check.counted(flagged.data.flagged);
    /* Data read out of this project that names comps the project does
       not have. It is held back rather than used, and the person
       decides - see host/store.jsx. */
    state.foreign = (stored.ok && stored.data.foreign) ? stored.data.foreign : null;
    state.project = info.ok ? info.data : null;
    state.projectError = info.ok ? null : info.error;
    state.census = localised.ok ? localised.data : null;

    /* The view on screen, which on Content, Check and Export is the
       tab's and not the Setup step behind it. */
    const view = shownView();
    if (view && view.load) {
      await view.load();
    }
    await readSteps();
    state.loading = false;
    if (said) report(before, census());
    paint();
  }

  /* A short description of what the project holds, so two of them can be
     compared. Counting comps is the point: the markets alone would not
     notice ten of a market's twelve comps going. */
  function census() {
    const c = state.census;
    if (!c) return null;
    return {
      markets: c.markets.slice().sort().join(","),
      comps: (c.rows || []).reduce((n, r) => n + r.present, 0),
      gone: (c.gone || []).slice().sort().join(",")
    };
  }

  function report(before, after) {
    if (!after) { say("Polyglot could not read the project.", true); return; }
    if (!before) { say(`${after.comps} localised comp${after.comps === 1 ? "" : "s"} in the project.`); return; }

    const changes = [];
    if (after.comps !== before.comps) {
      const d = after.comps - before.comps;
      changes.push(`${Math.abs(d)} comp${Math.abs(d) === 1 ? "" : "s"} ${d > 0 ? "added" : "gone"}`);
    }
    const went = after.gone.split(",").filter((m) => m && !before.gone.includes(m));
    if (went.length) changes.push(`${went.join(", ")} ${went.length === 1 ? "has" : "have"} no comps left`);
    const came = before.gone.split(",").filter((m) => m && !after.gone.includes(m));
    if (came.length) changes.push(`${came.join(", ")} is back`);

    say(changes.length ? changes.join(", ") + "." : "Checked the project — nothing changed.", changes.length);
  }

  function say(text, changed) {
    clear(dom.said);
    dom.said.hidden = false;
    dom.said.className = `p-said${changed ? " changed" : ""}`;
    dom.said.append(el("b", { text: "Refresh" }), el("span", { text }));
  }

  function currentStep() {
    return STEPS.find((s) => s.id === state.step) || STEPS[0];
  }

  function shownView() {
    if (state.tab === "setup") return currentStep().view;
    const tab = tabOf(state.tab);
    return tab ? tab.view : null;
  }

  /* ---------- which steps are done ----------

     A step is ticked when what it asks for is there, and not because a
     person has walked past it: opening Localise used to tick the four
     before it, in a project with nothing in it. Read from the project,
     so it also holds for one that is opened half way. */
  async function readSteps() {
    if (state.tab !== "setup") return;
    const [checks, connect] = await Promise.all([Bridge.call("organiseChecks"), Bridge.call("connectState")]);
    const c = state.census;
    const vars = connect.ok ? connect.data.variables : [];
    state.complete = {
      organise: checks.ok && checks.data.inFolders.passed && checks.data.clearNames.passed,
      outputs: !!(c && c.outputs.length) || (connect.ok && connect.data.outputs > 0),
      variables: vars.length > 0,
      /* in at least one output each: a variable that is left out of one
         format is a choice, and Connect shows which */
      connect: vars.length > 0 && vars.every((v) => v.connected > 0),
      localise: !!(c && c.rows.length && c.complete)
    };
  }

  /* A step changed what the rail says about it. */
  async function recountSteps() {
    await readSteps();
    paintSteps();
  }

  /* ---------- never repaint under a finger ----------

     A paint replaces every button on screen. A click is a press and a
     release on the same button, so a paint that lands between the two
     leaves the release on a button that was never pressed, and nothing
     happens. Coming back from After Effects guarantees it: the press
     that lands on the panel is also what gives it focus, focus is what
     makes the panel read the project again, and the answer arrives
     while the button is still down. That is why Connect selected layer
     took two clicks - and it could happen to any button on any tab.

     So while something is pressed a paint is owed rather than done, and
     is paid as soon as the click has been through. */
  let pressed = false;
  let owed = null;

  function watchPresses() {
    const release = () => {
      if (!pressed) return;
      /* after the click, which follows the release in the same turn */
      setTimeout(() => {
        pressed = false;
        const draw = owed;
        owed = null;
        if (draw) draw();
      }, 0);
    };
    window.addEventListener("pointerdown", () => { pressed = true; }, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    /* released outside the panel, where no pointerup reaches it */
    window.addEventListener("pointermove", (e) => { if (!e.buttons) release(); }, true);
    window.addEventListener("blur", release);
  }

  function paint() {
    if (pressed) { owed = paint; return; }
    paintHeader();
    paintForeign();
    paintTabs();
    paintSteps();
    paintBody();
    paintFooter();
  }

  /* A strip above everything, because the panel below it is showing a
     project Polyglot believes is empty while the project file says
     otherwise. It is the one thing worth interrupting for. */
  function paintForeign() {
    const slot = dom.foreign;
    clear(slot);
    const f = state.foreign;
    slot.hidden = !f;
    if (!f) return;

    const comps = f.comps.length ? f.comps.join(", ") : "comps";
    slot.append(el("div", { class: "p-foreign" }, [
      el("b", { text: "Data from another project. " }),
      el("span", { text: `This project file carries ${f.variables} variable${f.variables === 1 ? "" : "s"} and ${f.outputs} output comp${f.outputs === 1 ? "" : "s"} (${comps}), none of which are here. It is being ignored, and kept until you choose.` }),
      el("div", { class: "chips", style: "margin-top:10px" }, [
        UI.button("Forget it", { small: true, onclick: () => forgetForeign() }),
        UI.button("It is this project's", { small: true, onclick: () => claimForeign() })
      ])
    ]));
  }

  async function forgetForeign() {
    await Bridge.call("forgetForeign");
    await refresh();
  }

  async function claimForeign() {
    const answer = await Bridge.call("claimStoredData");
    await refresh();
    if (!answer.ok) say(answer.error, true);
  }

  function paintHeader() {
    clear(dom.file);
    if (state.projectError) {
      dom.file.append(UI.sq("warn"), el("span", { class: "name", text: "no project" }));
      return;
    }
    const p = state.project;
    if (!p) {
      dom.file.append(UI.sq("todo"), el("span", { class: "name", text: "…" }));
      return;
    }
    dom.file.append(
      UI.sq(p.saved ? "ok" : "todo"),
      el("span", { class: "name", text: p.file || "unsaved" })
    );
    dom.refresh.disabled = state.loading;
  }

  function paintTabs() {
    document.getElementById("settings").classList.toggle("on", state.tab === SETTINGS.id);
    clear(dom.tabs);
    for (const tab of TABS) {
      dom.tabs.appendChild(el("button", {
        class: `p-tab${state.tab === tab.id ? " on" : ""}`,
        type: "button",
        onclick: () => goToTab(tab.id)
      }, [
        el("span", { class: "n", text: tab.n }),
        el("span", { class: "label", text: tab.label }),
        /* a tab says how many things there need a person */
        flagFor(tab)
      ]));
    }
  }

  /* The count a tab carries, when its view keeps one. */
  function flagFor(tab) {
    if (!tab.view || !tab.view.flagCount) return null;
    const n = tab.view.flagCount();
    return n ? el("span", { class: "fl", text: String(n), title: `${n} flagged` }) : null;
  }

  function paintSteps() {
    clear(dom.steps);
    if (state.tab !== "setup") {
      dom.steps.style.display = "none";
      return;
    }
    dom.steps.style.display = "";

    const atIndex = STEPS.findIndex((s) => s.id === state.step);
    STEPS.forEach((step, i) => {
      const done = !!state.complete[step.id];
      const node = el("button", {
        class: `stp${done ? " done" : ""}${i === atIndex ? " on" : ""}`,
        type: "button",
        "aria-current": i === atIndex ? "step" : null,
        title: done ? `${step.label}, done` : step.label,
        onclick: () => goToStep(step.id)
      }, [el("i")]);

      const text = el("span", {});
      if (done) text.appendChild(UI.tick());
      text.appendChild(document.createTextNode(step.label));
      node.appendChild(text);
      dom.steps.appendChild(node);
    });
  }

  /* A paint replaces the body, so anything the user was typing into
     loses focus and the next keystroke is dropped. A field that asks to
     keep it says so, and gets the cursor back where it was. */
  function paintBody() {
    const keep = focusedField();
    if (scrolled.key) scrolled.at[scrolled.key] = dom.body.scrollTop;
    drawBody();
    restoreFocus(keep);
    restoreScroll();
  }

  /* Where each screen was scrolled to. Repainting a screen leaves it
     where it was; opening one inside it starts at the top; and coming
     back out returns to the row that was left. A view with screens of
     its own names the one showing. */
  const scrolled = { key: null, at: {} };

  function restoreScroll() {
    const view = shownView();
    scrolled.key = [state.tab, state.tab === "setup" ? state.step : "",
                    view && view.screen ? view.screen() : ""].join("|");
    const to = scrolled.at[scrolled.key] || 0;
    dom.body.scrollTop = to;
    /* text fields size themselves just after the paint */
    queueMicrotask(() => { dom.body.scrollTop = to; });
  }

  function forgetScroll() {
    scrolled.key = null;
    scrolled.at = {};
  }

  function focusedField() {
    const node = document.activeElement;
    if (!node || !node.dataset || !node.dataset.keepFocus) return null;
    return {
      key: node.dataset.keepFocus,
      at: typeof node.selectionStart === "number" ? node.selectionStart : null
    };
  }

  function restoreFocus(keep) {
    if (!keep) return;
    /* compared rather than put in a selector: a variable's name is part
       of the key, and a person may have put a quote in it */
    const node = [...dom.body.querySelectorAll("[data-keep-focus]")]
      .find((n) => n.dataset.keepFocus === keep.key);
    if (!node) return;
    node.focus({ preventScroll: true });
    if (keep.at !== null && typeof node.setSelectionRange === "function") {
      const at = Math.min(keep.at, node.value.length);
      node.setSelectionRange(at, at);
    }
  }

  function drawBody() {
    if (state.tab !== "setup") {
      const tab = tabOf(state.tab);
      if (tab.view) { safely(tab.label, () => tab.view.render(dom.body)); return; }
      clear(dom.body).appendChild(notBuiltYet(tab.label));
      return;
    }
    const step = currentStep();
    if (!step.view) {
      clear(dom.body).appendChild(notBuiltYet(step.label));
      return;
    }
    safely(step.label, () => step.view.render(dom.body));
  }

  /* A view clears the body before it paints, so anything it throws
     halfway through leaves an empty tab and no word of why - which is
     how a missing function went unnoticed for three rounds. The error
     is shown instead, with the panel still working around it. */
  function safely(label, draw) {
    try {
      draw();
    } catch (e) {
      clear(dom.body);
      dom.body.appendChild(el("div", {}, [
        UI.heading(label, "This screen could not be drawn."),
        UI.gap(2),
        UI.problem(`${e && e.message ? e.message : String(e)}`),
        UI.gap(2),
        UI.note("Everything else in the panel still works. Refresh, or move to another tab and back; if it keeps happening, this line is what to report."),
        UI.gap(2),
        el("pre", { class: "trace", text: String((e && e.stack) || "").split("\n").slice(0, 6).join("\n") })
      ]));
    }
  }

  function paintFooter() {
    clear(dom.foot);
    const owner = (state.tab === "setup") ? currentStep() : tabOf(state.tab);
    let f = { status: null, actions: [] };
    try {
      if (owner && owner.view) f = owner.view.footer();
    } catch (e) {
      f = { status: { state: "warn", text: "This screen could not be drawn" }, actions: [] };
    }

    const left = el("span", { class: "st" });
    if (f.status) {
      left.append(UI.sq(f.status.state), el("span", { text: f.status.text }));
    }
    dom.foot.append(left, el("span", { class: "row-end", style: "margin-top:0" }, f.actions || []));
  }

  function notBuiltYet(label) {
    return el("div", {}, [
      UI.heading(label, "Not built yet."),
      UI.gap(2),
      UI.note("The spikes are reported in SPIKES.md. This step comes next.")
    ]);
  }

  /* Recheck whether there is anything to work on yet, without reloading
     the whole step. Localise calls this when it finishes or is undone. */
  async function recount() {
    const [answer, flagged] = await Promise.all([Bridge.call("localisedState"), Bridge.call("flagged")]);
    if (flagged.ok) Check.counted(flagged.data.flagged);
    /* Kept in step, or the next Refresh reports comps appearing that the
       panel itself had just made. */
    state.census = answer.ok ? answer.data : null;
    paintTabs();
    await recountSteps();
  }

  async function goToTab(id) {
    const tab = tabOf(id);
    if (!tab) return;
    if (id === SETTINGS.id && state.tab !== id) state.cameFrom = state.tab;
    state.tab = id;
    forgetScroll();
    if (tab.view && tab.view.onEnter) tab.view.onEnter();
    paint();
    if (tab.view && tab.view.load) {
      await tab.view.load();
      paint();
    }
  }

  function leaveSettings() {
    if (state.cameFrom === "setup") goToStep(state.step); else goToTab(state.cameFrom);
  }

  async function goToStep(id) {
    const step = STEPS.find((s) => s.id === id);
    if (!step) return;
    /* A step only exists inside Setup, so going to one goes there.
       Without this a button on another tab set the step behind it and
       nothing on screen moved - which is what Content's "+ Market"
       did. */
    state.tab = "setup";
    state.step = id;
    forgetScroll();
    /* Entering a step closes anything it had drilled into, so the rail
       always takes you to the step itself. */
    if (step.view && step.view.onEnter) step.view.onEnter();
    if (step.view && step.view.load) {
      state.loading = true;
      paint();
      await step.view.load();
      state.loading = false;
    }
    paint();
    /* after the step is on screen: the ticks may follow, the step not */
    recountSteps();
  }

  /* Which step is showing, so a step can tell whether an event is for it.
     Named for the id it returns: currentStep() already returns the step
     itself, and two functions of one name silently replace each other. */
  function currentStepId() {
    return state.tab === "setup" ? state.step : null;
  }

  function repaint() {
    /* a whole paint already owed covers this one */
    if (pressed) { owed = owed || repaint; return; }
    /* The tabs carry counts that come from the views, so they are part of
       a repaint: accepting an item in Check has to change the number on
       the Check tab. */
    paintTabs();
    paintBody();
    paintFooter();
  }

  /* Typing changes what the footer offers and nothing else, so a field
     can ask for that alone and be left standing. */
  function repaintFooter() {
    paintFooter();
  }

  return { start, refresh, goToStep, goToTab, repaint, repaintFooter, recount, recountSteps, leaveSettings, currentStepId };
})();

document.addEventListener("DOMContentLoaded", () => {
  App.start();
  if (!Bridge.inHost) {
    document.body.insertAdjacentHTML("afterbegin",
      '<div style="padding:7px 20px;background:var(--coral-a);border-bottom:1px solid var(--coral-b);' +
      'font:500 12px/1.2 var(--font-sans);color:var(--coral)">' +
      'Sample data · not connected to After Effects</div>');
  }
});
