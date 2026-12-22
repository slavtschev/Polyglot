/*
    app.js  -  the panel shell.

    Four tabs, five steps in the Setup rail. Content, Check and Export
    unlock after Localise (BUILD-BRIEF.md), so until then they are off and
    say why rather than failing when pressed.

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

  let state = {
    tab: "setup",
    step: "organise",
    project: null,
    projectError: null,
    localised: false,          /* until Localise has run, three tabs stay off */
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

    dom.refresh.addEventListener("click", refresh);
    Bridge.onProjectChange(refresh);

    await refresh();
  }

  async function refresh() {
    state.loading = true;
    paint();

    const [info, localised] = await Promise.all([
      Bridge.call("projectInfo"),
      Bridge.call("localisedState")
    ]);
    state.project = info.ok ? info.data : null;
    state.projectError = info.ok ? null : info.error;
    /* Content, Check and Export unlock once there are comps to work on. */
    state.localised = localised.ok && localised.data.markets.length > 0;

    const view = currentStep().view;
    if (view) {
      await view.load();
    }
    state.loading = false;
    paint();
  }

  function currentStep() {
    return STEPS.find((s) => s.id === state.step) || STEPS[0];
  }

  function paint() {
    paintHeader();
    paintTabs();
    paintSteps();
    paintBody();
    paintFooter();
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
    clear(dom.tabs);
    for (const tab of TABS) {
      const locked = tab.id !== "setup" && !state.localised;
      dom.tabs.appendChild(el("button", {
        class: `p-tab${state.tab === tab.id ? " on" : ""}${locked ? " off" : ""}`,
        type: "button",
        title: locked ? "Unlocks once the comps are localised" : null,
        onclick: () => {
          if (locked) return;
          goToTab(tab.id);
        }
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
    return n ? el("span", { class: "fl", text: String(n) }) : null;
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
      const done = i < atIndex;
      const node = el("button", {
        class: `stp${done ? " done" : ""}${i === atIndex ? " on" : ""}`,
        type: "button",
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
    drawBody();
    restoreFocus(keep);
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
    const node = dom.body.querySelector(`[data-keep-focus="${keep.key}"]`);
    if (!node) return;
    node.focus();
    if (keep.at !== null && typeof node.setSelectionRange === "function") {
      const at = Math.min(keep.at, node.value.length);
      node.setSelectionRange(at, at);
    }
  }

  function drawBody() {
    if (state.tab !== "setup") {
      const tab = TABS.find((t) => t.id === state.tab);
      if (tab.view) { tab.view.render(dom.body); return; }
      clear(dom.body).appendChild(notBuiltYet(tab.label));
      return;
    }
    const step = currentStep();
    if (!step.view) {
      clear(dom.body).appendChild(notBuiltYet(step.label));
      return;
    }
    step.view.render(dom.body);
  }

  function paintFooter() {
    clear(dom.foot);
    const owner = (state.tab === "setup") ? currentStep() : TABS.find((t) => t.id === state.tab);
    const f = (owner && owner.view) ? owner.view.footer() : { status: null, actions: [] };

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
  async function refreshLocked() {
    const answer = await Bridge.call("localisedState");
    state.localised = answer.ok && answer.data.markets.length > 0;
    paintTabs();
  }

  async function goToTab(id) {
    const tab = TABS.find((t) => t.id === id);
    if (!tab) return;
    if (tab.id !== "setup" && !state.localised) return;
    state.tab = id;
    if (tab.view && tab.view.onEnter) tab.view.onEnter();
    paint();
    if (tab.view && tab.view.load) {
      await tab.view.load();
      paint();
    }
  }

  async function goToStep(id) {
    const step = STEPS.find((s) => s.id === id);
    if (!step) return;
    state.step = id;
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
  }

  /* Which step is showing, so a step can tell whether an event is for it.
     Named for the id it returns: currentStep() already returns the step
     itself, and two functions of one name silently replace each other. */
  function currentStepId() {
    return state.tab === "setup" ? state.step : null;
  }

  function repaint() {
    /* The tabs carry counts that come from the views, so they are part of
       a repaint: accepting an item in Check has to change the number on
       the Check tab. */
    paintTabs();
    paintBody();
    paintFooter();
  }

  return { start, refresh, goToStep, goToTab, repaint, refreshLocked, currentStepId };
})();

document.addEventListener("DOMContentLoaded", () => {
  App.start();
  if (!Bridge.inHost) {
    document.body.insertAdjacentHTML("afterbegin",
      '<div style="padding:7px 20px;background:var(--coral-a);border-bottom:1px solid var(--coral-b);' +
      'font:500 11px/1 var(--font-mono);letter-spacing:.1em;text-transform:uppercase;color:var(--coral)">' +
      'Sample data · not connected to After Effects</div>');
  }
});
