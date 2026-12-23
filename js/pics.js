/*
    pics.js  -  pictures of the files a market uses.

    Finding a file by its picture is quicker than by its name, so
    wherever Polyglot names a file it shows it. A still is drawn by the
    panel itself and a video shows its first frame, where the panel can
    play it; what it cannot open - a PSD, an AI, a ProRes .mov - shows
    its extension instead, which is still more than an empty box.

    A comp is written "comp:12", by its id, and is drawn by After
    Effects itself.

    A picture is only read once it is on screen, and then kept: the
    panel redraws itself on every action, and reading fifty files from
    disk each time would make every one of them slow.
*/

const Pics = (() => {

  const { el } = UI;

  const kept = new Map();

  const watcher = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((seen) => {
        for (const s of seen) {
          if (!s.isIntersecting) continue;
          watcher.unobserve(s.target);
          show(s.target);
        }
      }, { rootMargin: "200px" })
    : null;

  /* comp -> a promise of its frame, shared by every place it is shown */
  const frames = new Map();

  function compOf(path) {
    const m = /^comp:(\d+)$/.exec(path);
    return m ? Number(m[1]) : null;
  }

  function show(node) {
    const id = compOf(node.dataset.src);
    if (id === null) { node.src = node.dataset.src; return; }
    if (!frames.has(id)) frames.set(id, Bridge.compPicture(id));
    frames.get(id).then((src) => { if (src) node.src = src; });
  }

  function nameOf(path) {
    return String(path).replace(/\\/g, "/").split("/").pop();
  }

  function kindOf(path) {
    if (compOf(path) !== null) return "COMP";
    const dot = nameOf(path).lastIndexOf(".");
    return dot > 0 ? nameOf(path).slice(dot + 1).toUpperCase() : "FILE";
  }

  /* slot says where it is shown. The same file in two markets is two
     pictures, because an element can only be in one place. */
  function of(path, slot, cls = "") {
    if (!path) return el("span", { class: `pic none ${cls}`, "aria-hidden": "true" }, [el("i", { text: "+" })]);
    return el("span", { class: `pic ${cls}`, "aria-hidden": "true" }, [
      el("i", { text: kindOf(path) }),
      media(path, slot)
    ]);
  }

  function media(path, slot) {
    const key = `${slot}|${path}`;
    if (kept.has(key)) return kept.get(key);

    const from = compOf(path) !== null ? { kind: "img", src: path } : Bridge.picture(path);
    if (!from) return null;
    const node = el(from.kind === "video" ? "video" : "img",
      from.kind === "video" ? { preload: "metadata", muted: true } : { alt: "", draggable: "false" });
    node.dataset.src = from.src;
    /* not something the panel can draw: the extension is underneath */
    node.addEventListener("error", () => { kept.set(key, null); node.remove(); });
    if (watcher) watcher.observe(node); else show(node);
    kept.set(key, node);
    return node;
  }

  /* Leaving the tab lets them go: a file changed on disk should not
     show its old self for the rest of the day. */
  function forget() {
    kept.clear();
    frames.clear();
    Bridge.askAgain();
  }

  /* The comps' alone, once something in them has changed. */
  function forgetComps() {
    frames.clear();
    for (const key of [...kept.keys()]) if (compOf(key.slice(key.indexOf("|") + 1)) !== null) kept.delete(key);
  }

  return { of, nameOf, kindOf, forget, forgetComps };
})();
