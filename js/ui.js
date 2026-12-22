/*
    ui.js  -  the small pieces every step is built from.

    Nothing here knows about After Effects. Each function returns an element,
    so a step reads as the thing it builds.
*/

const UI = (() => {

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "html") node.innerHTML = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const child of [].concat(children)) {
      if (child === null || child === undefined) continue;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    }
    return node;
  }

  /* The one square, four states. */
  function sq(state) {
    return el("span", { class: `sq ${state}`, "aria-hidden": "true" });
  }

  function label(text) {
    return el("div", { class: "l", text });
  }

  /* A row: a square, what it is, and the measurement on the right.
     meta is mono because it is data. */
  function row(opts) {
    const { state, text, meta, metaTone, metaChevron, last, as = "div", onclick } = opts;
    const node = el(as, {
      class: `r${last ? " last" : ""}${onclick ? " pick" : ""}`,
      onclick,
      type: as === "button" ? "button" : null
    }, [
      state ? sq(state) : null,
      el("span", { class: "label", text }),
      meta
        ? el("span", { class: `m${metaTone ? " " + metaTone : ""}` },
             [meta, metaChevron ? chevron() : null])
        : null
    ]);
    return node;
  }

  function button(text, opts = {}) {
    const { kind = "", small = false, onclick, disabled = false, arrow = false } = opts;
    return el("button", {
      class: `b${kind ? " " + kind : ""}${small ? " sm" : ""}`,
      type: "button",
      onclick,
      disabled
    }, [text, arrow ? el("span", { class: "ar", text: "→" }) : null]);
  }

  /* A value that opens a chooser. Reads as a field, behaves as a button. */
  function select(value, opts = {}) {
    const { onclick, placeholder = "Choose" } = opts;
    return el("button", { class: `in${value ? " v" : ""}`, type: "button", onclick }, [
      el("span", { class: "val", text: value || placeholder }),
      chevron()
    ]);
  }

  /* A field you type a search into, which has to survive the repaint it
     causes. Typing changes the view's state, the view paints itself
     again, and that replaces this very input: the browser is then left
     with nothing focused, so the second character goes nowhere and the
     field reads as broken. Two things fix it - the value is written back
     onto the new input, and app.js puts the cursor back after each paint,
     which is what the marker is for. */
  function search(placeholder, oninput, value = "") {
    return el("input", {
      class: "in v",
      type: "text",
      placeholder,
      value,
      "data-keep-focus": "search",
      oninput
    });
  }

  function chevron() {
    return svg(10, 10, '<path d="M2 3.5l3 3 3-3"/>', { stroke: true });
  }

  function tick() {
    return svg(9, 9, '<path d="M1.2 4.8l2.2 2.2 4.4-4.8"/>', { stroke: true, colour: "var(--lime)", cls: "tick" });
  }

  function svg(w, h, inner, { stroke = false, colour = "currentColor", cls = "" } = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    node.setAttribute("width", w);
    node.setAttribute("height", h);
    node.setAttribute("viewBox", `0 0 ${w} ${h}`);
    node.setAttribute("fill", "none");
    node.setAttribute("aria-hidden", "true");
    if (cls) node.setAttribute("class", cls);
    if (stroke) {
      node.setAttribute("stroke", colour);
      node.setAttribute("stroke-width", "1.4");
      node.setAttribute("stroke-linecap", "round");
    }
    node.innerHTML = inner;
    return node;
  }

  function note(text) {
    return el("p", { class: "nt", text });
  }

  function heading(title, sub) {
    return el("div", {}, [
      el("h2", { class: "t", text: title }),
      sub ? el("p", { class: "s", text: sub }) : null
    ]);
  }

  function hr() {
    return el("hr", { class: "hr" });
  }

  function gap(size = 1) {
    return el("div", { class: size === 1 ? "gap" : `gap-${size}` });
  }

  /* An error from the host is content, not a crash.

     The host already answers with a plain sentence, so this shows that
     sentence and nothing else. It used to prepend "Polyglot could not
     read the project", which turned every refusal into a lie: a blank
     preset name read as "Polyglot could not read the project. A preset
     needs a name." Pass a lead-in only where one is true. */
  function problem(sentence, lead) {
    return el("div", { class: "msg bad" }, [
      lead ? el("b", { text: lead + " " }) : null,
      sentence
    ]);
  }

  /* The selection frame: After Effects' own, lime with four handles. */
  function selected(inner) {
    return el("div", { class: "sel" }, [
      inner,
      el("i"), el("i"), el("i"), el("i")
    ]);
  }

  /* Element.append() renders null as the text "null". Everything here
     builds children conditionally, so they get filtered first. */
  function append(parent, ...children) {
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      parent.append(child);
    }
    return parent;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  return { el, sq, label, row, button, select, search, chevron, tick, svg, note, heading, hr, gap, problem, selected, clear, append };
})();
