/*
    pics.js  -  pictures of the files a market uses.

    Finding a file by its picture is quicker than by its name, so
    wherever Polyglot names a file it shows it. A still is drawn by the
    panel itself and a video shows its first frame, where the panel can
    play it; what it cannot open - a PSD, an AI, a ProRes .mov - shows
    its extension instead, which is still more than an empty box.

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
          s.target.src = s.target.dataset.src;
        }
      }, { rootMargin: "200px" })
    : null;

  function nameOf(path) {
    return String(path).replace(/\\/g, "/").split("/").pop();
  }

  function kindOf(path) {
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

    const from = Bridge.picture(path);
    if (!from) return null;
    const node = el(from.kind === "video" ? "video" : "img",
      from.kind === "video" ? { preload: "metadata", muted: true } : { alt: "", draggable: "false" });
    node.dataset.src = from.src;
    /* not something the panel can draw: the extension is underneath */
    node.addEventListener("error", () => { kept.set(key, null); node.remove(); });
    if (watcher) watcher.observe(node); else node.src = from.src;
    kept.set(key, node);
    return node;
  }

  /* Leaving the tab lets them go: a file changed on disk should not
     show its old self for the rest of the day. */
  function forget() {
    kept.clear();
  }

  return { of, nameOf, kindOf, forget };
})();
