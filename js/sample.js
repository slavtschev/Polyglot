/*
    sample.js  -  what the panel shows when there is no After Effects.

    Only for looking at the design in a browser. The numbers are the ones on
    the design board, so a screenshot from here matches the board.
*/

const Sample = (() => {
  const answers = {
    projectInfo: {
      aeVersion: "26.0 (sample)",
      file: "BlackFriday.aep",
      saved: true,
      items: 27,
      comps: 12,
      folders: 4,
      footage: 11
    },
    organiseChecks: {
      inFolders: { passed: false, loose: 3, items: ["background.png", "scene.mp4", "grain"] },
      clearNames: { passed: false, count: 2, items: ["Comp 1", "Comp 2"] }
    },
    installedFonts: {
      available: true,
      why: "",
      families: [
        "Neue Haas Grotesk Display", "Noto Sans", "Noto Sans JP", "Noto Serif",
        "PT Sans", "Roboto", "Arial", "Helvetica Neue", "Source Serif 4"
      ].map((family) => ({ family, postScriptName: family.replace(/\s/g, ""), style: "Regular" }))
    },
    fontSettings: {
      defaultFont: "Neue Haas Grotesk Display",
      marketFonts: { BG: "Noto Sans", JP: "Noto Sans JP" }
    },
    fontInstalled: { known: true, installed: true, why: "" }
  };

  function answer(name, args) {
    if (name === "setDefaultFont") {
      answers.fontSettings.defaultFont = args.family;
      return { ok: true, data: { defaultFont: args.family } };
    }
    if (name === "setMarketFont") {
      if (args.family) {
        answers.fontSettings.marketFonts[args.market] = args.family;
      } else {
        delete answers.fontSettings.marketFonts[args.market];
      }
      return { ok: true, data: { marketFonts: answers.fontSettings.marketFonts } };
    }
    if (!(name in answers)) {
      return { ok: false, error: `No sample for "${name}".` };
    }
    return { ok: true, data: answers[name] };
  }

  return { answer };
})();
