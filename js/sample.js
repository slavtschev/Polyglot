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
    fontInstalled: { known: true, installed: true, why: "" },

    /* The tree on the design board: Output holds Digital, TVC and Old
       versions; the five Digital comps are the ones selected in the
       Project panel, which is why the footer reads 5 comps selected. */
    projectTree: {
      comps: 10,
      selectedInProject: 5,
      tree: [
        folder(1, "Output", [
          folder(2, "Digital", [
            comp(10, "BlackFriday_16x9", 1920, 1080, true),
            comp(11, "BlackFriday_9x16", 1080, 1920, true),
            comp(12, "BlackFriday_1x1", 1080, 1080, true),
            comp(13, "BlackFriday_4x5", 1080, 1350, true),
            comp(14, "BlackFriday_1.91x1", 1200, 628, true)
          ]),
          folder(3, "TVC", [
            comp(20, "BlackFriday_TVC_30s", 1920, 1080),
            comp(21, "BlackFriday_TVC_15s", 1920, 1080)
          ]),
          folder(4, "Old versions", [
            comp(30, "BlackFriday_v1", 1920, 1080)
          ])
        ]),
        folder(5, "Precomps", [
          comp(40, "bg_loop", 1600, 1600),
          comp(41, "grain", 1600, 1600)
        ])
      ]
    },
    getOutputs: { outputs: [] }
  };

  function folder(id, name, children) {
    return { id, name, kind: "folder", children };
  }

  function comp(id, name, width, height, selectedInProject = false) {
    return { id, name, kind: "comp", width, height, duration: 5, selectedInProject, children: [] };
  }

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
    if (name === "setOutputs") {
      answers.getOutputs.outputs = args.outputs;
      return { ok: true, data: { outputs: args.outputs, dropped: 0 } };
    }
    if (!(name in answers)) {
      return { ok: false, error: `No sample for "${name}".` };
    }
    return { ok: true, data: answers[name] };
  }

  return { answer };
})();
