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
    getOutputs: { outputs: [] },

    /* The six on the design board, with the marks Connect would have made. */
    getVariables: {
      types: ["Text", "Footage", "Logo"],
      variables: [
        { name: "title",      type: "Text",    marks: 5 },
        { name: "tagline",    type: "Text",    marks: 5 },
        { name: "cta",        type: "Text",    marks: 4 },
        { name: "background", type: "Footage", marks: 5 },
        { name: "scene",      type: "Footage", marks: 0 },
        { name: "logo",       type: "Logo",    marks: 0 }
      ]
    }
  };

  function folder(id, name, children) {
    return { id, name, kind: "folder", children };
  }

  function comp(id, name, width, height, selectedInProject = false) {
    return { id, name, kind: "comp", width, height, duration: 5, selectedInProject, children: [] };
  }

  /* The Connect board: title/tagline/background in all five, cta in four,
     scene and logo in none. */
  const OUTPUTS = ["BlackFriday_16x9", "BlackFriday_9x16", "BlackFriday_1x1",
                   "BlackFriday_4x5", "BlackFriday_1.91x1"];

  function connectedIn(n, variable) {
    return OUTPUTS.map((comp, i) => ({
      comp,
      id: 10 + i,
      connected: i < n,
      layers: i < n ? [{ layer: variable, index: 1, comp, inPrecomp: false, path: "" }] : []
    }));
  }

  answers.connectState = {
    outputs: OUTPUTS.length,
    get variables() {
      const howMany = { title: 5, tagline: 5, cta: 4, background: 5, scene: 0, logo: 0 };
      return answers.getVariables.variables.map((v) => {
        const n = howMany[v.name] ?? 0;
        return { name: v.name, type: v.type, outputs: connectedIn(n, v.name), connected: n, total: OUTPUTS.length };
      });
    }
  };

  answers.selectedLayer = {
    any: true,
    comp: "BlackFriday_16x9",
    layers: [{ name: "scene.mp4", index: 5, comp: "BlackFriday_16x9", label: 6, isText: false, mark: null }]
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
    const vars = () => answers.getVariables.variables;

    /* The same rules host/variables.jsx applies. A sample that accepts
       what the host refuses is worse than no sample: the panel looks like
       it works, then fails in After Effects. Verified against the host. */
    function checkName(raw, allowSame) {
      const n = String(raw ?? "").trim();
      if (!n.length) return { ok: false, error: "A variable needs a name." };
      if (n.includes("\u25c6")) {
        return { ok: false, error: "A variable name cannot contain \u25c6, because that is how a mark starts." };
      }
      if (n.length > 64) return { ok: false, error: "That name is too long. Keep it under 64 characters." };
      if (vars().some((v) => v.name === n && n !== allowSame)) {
        return { ok: false, error: `There is already a variable called '${n}'.` };
      }
      return { ok: true, name: n };
    }

    if (name === "addVariable") {
      if (!["Text", "Footage", "Logo"].includes(args.type)) {
        return { ok: false, error: `'${args.type}' is not a variable type. Use Text, Footage or Logo.` };
      }
      const checked = checkName(args.name, null);
      if (!checked.ok) return { ok: false, error: checked.error };
      vars().push({ name: checked.name, type: args.type, marks: 0 });
      return { ok: true, data: { variables: vars() } };
    }
    if (name === "renameVariable") {
      const v = vars().find((x) => x.name === args.from);
      if (!v) return { ok: false, error: `There is no variable called '${args.from}'.` };
      const checked = checkName(args.to, args.from);
      if (!checked.ok) return { ok: false, error: checked.error };
      const marksChanged = checked.name === args.from ? 0 : v.marks;
      v.name = checked.name;
      return { ok: true, data: { variables: vars(), marksChanged } };
    }
    if (name === "deleteVariable") {
      const i = vars().findIndex((x) => x.name === args.name);
      if (i === -1) return { ok: false, error: `There is no variable called '${args.name}'.` };
      const cleared = vars()[i].marks;
      vars().splice(i, 1);
      return { ok: true, data: { variables: vars(), marksCleared: cleared } };
    }
    if (name === "reorderVariables") {
      const next = args.order.map((n) => vars().find((v) => v.name === n));
      if (next.some((v) => !v) || next.length !== vars().length) {
        return { ok: false, error: "Polyglot could not reorder the variables: the list it was given does not match the project." };
      }
      answers.getVariables.variables = next;
      return { ok: true, data: { variables: next } };
    }
    if (name === "setOutputs") {
      answers.getOutputs.outputs = args.outputs;
      return { ok: true, data: { outputs: args.outputs, dropped: 0 } };
    }
    if (name === "connectSelected") {
      return { ok: true, data: { connected: [{ layer: "scene.mp4", comp: "BlackFriday_16x9" }], replaced: [] } };
    }
    if (name === "connectByName") {
      const found = args.layerName === "scene.mp4" ? OUTPUTS.length : 0;
      return { ok: true, data: {
        connected: found,
        outputs: OUTPUTS.map((c) => ({ comp: c, found: found ? 1 : 0 })),
        missedIn: found ? [] : OUTPUTS,
        replaced: []
      } };
    }
    if (name === "revealLayer") {
      return { ok: true, data: { comp: args.comp, layer: "sample" } };
    }
    if (name === "disconnect") {
      return { ok: true, data: { cleared: 1 } };
    }
    if (!(name in answers)) {
      return { ok: false, error: `No sample for "${name}".` };
    }
    return { ok: true, data: answers[name] };
  }

  return { answer };
})();
