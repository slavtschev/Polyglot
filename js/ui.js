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
    const { kind = "", small = false, onclick, disabled = false, arrow = false, title } = opts;
    return el("button", {
      class: `b${kind ? " " + kind : ""}${small ? " sm" : ""}`,
      type: "button",
      title,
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

  /* Small actions that sit in a row, drawn rather than spelled out so
     that several fit beside a name. Each still says what it is, to a
     screen reader and on hover. */
  const ICONS = {
    pencil: '<path d="M2.5 11.5l.6-2.6 6.3-6.3 2 2-6.3 6.3zM8.3 3.7l2 2"/>',
    copy: '<rect x="4.7" y="4.7" width="6.8" height="6.8" rx="1.2"/><path d="M9.3 4.7V3.6c0-.7-.5-1.1-1.1-1.1H3.6c-.7 0-1.1.5-1.1 1.1v4.6c0 .6.4 1.1 1.1 1.1h1.1"/>',
    bin: '<path d="M2.5 4h9M5.4 4V2.7h3.2V4M3.7 4l.5 7.5h5.6l.5-7.5M6 6.3v3M8 6.3v3"/>',
    upload: '<path d="M7 9.2V2.5M4.4 5L7 2.4 9.6 5M2.5 9v2.5h9V9"/>',
    back: '<path d="M4.6 2.8L2.4 5l2.2 2.2M2.6 5h5.6a3.2 3.2 0 0 1 0 6.4H5"/>',
    close: '<path d="M3.2 3.2l7.6 7.6M10.8 3.2l-7.6 7.6"/>',
    dots: '<circle cx="2.8" cy="7" r=".7"/><circle cx="7" cy="7" r=".7"/><circle cx="11.2" cy="7" r=".7"/>'
  };

  function icon(name) {
    return svg(14, 14, ICONS[name], { stroke: true, cls: "ico" });
  }

  function tool(name, says, onclick, opts = {}) {
    return el("button", {
      class: `tool${opts.danger ? " danger" : ""}${opts.cls ? ` ${opts.cls}` : ""}`,
      type: "button", title: says, "aria-label": says, disabled: opts.disabled,
      onclick: (e) => { e.stopPropagation(); onclick(e); }
    }, [icon(name)]);
  }

  /* Everything between two things in a list, both included: what
     Shift and a click means everywhere else. */
  function between(order, from, to) {
    const a = order.indexOf(from);
    const b = order.indexOf(to);
    if (b === -1) return [];
    if (a === -1) return [to];
    return order.slice(Math.min(a, b), Math.max(a, b) + 1);
  }

  /* One menu at a time, under the thing that opened it or at the
     pointer, and always inside the panel. */
  let open = null;

  function menu(at, children) {
    closeMenu();
    const box = at.getBoundingClientRect ? at.getBoundingClientRect() : null;
    const node = el("div", { class: "mnu", role: "menu" }, children);
    const scrim = el("button", { class: "mnu-scrim", type: "button", "aria-label": "Close menu",
      onclick: closeMenu, oncontextmenu: (e) => { e.preventDefault(); closeMenu(); } });
    const keys = (e) => { if (e.key === "Escape") closeMenu(); };
    document.body.append(scrim, node);
    window.addEventListener("keydown", keys);
    open = { node, scrim, keys };

    const w = node.offsetWidth;
    const h = node.offsetHeight;
    const left = box ? box.right - w : at.x;
    let top = box ? box.bottom + 6 : at.y;
    if (top + h > window.innerHeight - 8) top = (box ? box.top - 6 : at.y) - h;
    node.style.left = `${Math.max(8, Math.min(left, window.innerWidth - w - 8))}px`;
    node.style.top = `${Math.max(8, top)}px`;
    return node;
  }

  function menuItem(text, onclick, opts = {}) {
    return el("button", { class: `it${opts.danger ? " danger" : ""}`, type: "button", role: "menuitem",
      onclick: () => { closeMenu(); onclick(); } }, [text]);
  }

  function closeMenu() {
    if (!open) return;
    open.node.remove();
    open.scrim.remove();
    window.removeEventListener("keydown", open.keys);
    open = null;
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

  /* The selection frame: After Effects' own, with four handles.
     White, because chosen is not the same as done. */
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

  return { el, sq, label, row, button, select, search, chevron, tick, svg, icon, tool, between, menu, menuItem, closeMenu, note, heading, hr, gap, problem, selected, clear, append };
})();
