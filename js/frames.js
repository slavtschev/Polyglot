/*
    frames.js  -  a market's comps beside the master's.

    Check shows an item in them and Content shows what has been written,
    and both are the same frames: the two comps large, and every format
    small underneath to choose between. After Effects draws each one
    (js/pics.js), the comp's middle frame.
*/

const Frames = (() => {

  const { el } = UI;

  /* at is where they are shown, since one picture cannot be in two
     places. mark says what a format came out at, or nothing. */
  function pair({ frames, market, comp, at, mark, onPick }) {
    if (!frames.length) return [];
    const shown = frames.find((f) => f.comp === comp) || frames[0];
    return [
      el("div", { class: "versus" }, [
        side("Master", shown.master, `${at}/master/${shown.master.id}`),
        side(market, shown, `${at}/market/${shown.id}`)
      ]),
      frames.length > 1
        ? el("div", { class: "formats" }, frames.map((f) => format(f, f === shown, at, mark ? mark(f) : null, onPick)))
        : null
    ].filter(Boolean);
  }

  function side(name, f, slot) {
    return el("figure", {}, [
      el("figcaption", { class: "l", text: name }),
      picture(f, slot, "div")
    ]);
  }

  function picture(f, slot, tag) {
    return el(tag, { class: "frame", title: f.comp,
      style: `aspect-ratio:${f.width} / ${f.height};--shape:${f.width / f.height}` }, [Pics.of(`comp:${f.id}`, slot)]);
  }

  /* One format: the comp small, and what this came out at in it. Coral
     where that is over the line. */
  function format(f, on, at, mark, onPick) {
    return el("button", { class: `format${mark && mark.bad ? " bad" : ""}${on ? " on" : ""}`, type: "button", title: f.comp,
      "aria-pressed": on ? "true" : "false", onclick: () => onPick(f.comp) }, [
      picture(f, `${at}/small/${f.id}`, "span"),
      el("b", { text: nameOf(f) }),
      mark ? el("span", { class: "mn", text: mark.text }) : null
    ]);
  }

  /* "9x16" where the name says so, and the size where it does not. */
  function nameOf(f) {
    const m = String(f.master.comp).match(/(?:^|_)([\d.]+x[\d.]+)(?:_|$)/);
    return m ? m[1] : `${f.width}×${f.height}`;
  }

  return { pair };
})();
