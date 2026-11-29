/*
    bridge.js  -  talking to After Effects.

    Every host function answers with {ok: true, data} or {ok: false, error},
    and never throws across the bridge (CLAUDE.md). So call() always settles
    with one of those two shapes, and the caller handles error as content,
    not as an exception.

    Outside After Effects - opened in a browser to look at the design -
    there is no CSInterface. Rather than show nothing, the bridge serves the
    sample from js/sample.js and says so, so the panel can be reviewed
    without the host.
*/

const Bridge = (() => {
  /* CSInterface being defined proves nothing: host-detect.js stubs enough
     for it to load in a browser. PG_IN_HOST is the real answer. */
  const inHost = window.PG_IN_HOST === true;
  const cs = inHost ? new CSInterface() : null;

  function call(name, args = {}) {
    if (!inHost) {
      return Promise.resolve(Sample.answer(name, args));
    }
    return new Promise((resolve) => {
      const payload = JSON.stringify(args).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      cs.evalScript(`pgCall("${name}", "${payload}")`, (reply) => {
        if (reply === "EvalScript error.") {
          resolve({ ok: false, error: "After Effects could not run that. Try again in a moment." });
          return;
        }
        try {
          resolve(JSON.parse(reply));
        } catch (e) {
          resolve({ ok: false, error: "Polyglot could not read what After Effects sent back." });
        }
      });
    });
  }

  /* After Effects tells the panel when the project changes, so the header
     and the checks can keep up without the user pressing Refresh. */
  function onProjectChange(fn) {
    if (!inHost) {
      return;
    }
    ["com.adobe.csxs.events.ae.projectChanged",
     "com.adobe.csxs.events.ApplicationActivate"].forEach((type) => {
      cs.addEventListener(type, fn);
    });
  }

  /* Choosing a file.

     CEP's own dialog, not ExtendScript's File.openDialog: the latter is
     modal to After Effects and would block the host while it is open,
     which is the same wedge that makes a stray dialog stop scripting
     dead. window.cep.fs is part of the CEP runtime and answers
     {err, data: [paths]}.

     Outside the host there is no dialog, so the sample is asked for a
     path instead - the panel can still be walked through. */
  async function chooseFile({ title = "Choose a file", types = [], hint = null } = {}) {
    if (!inHost) {
      /* the hint is only ever for the sample, so it can invent a
         plausible filename; the host picks a real one */
      return Sample.chooseFile({ title, types, hint });
    }
    if (!window.cep || !window.cep.fs || typeof window.cep.fs.showOpenDialog !== "function") {
      return { ok: false, error: "This version of After Effects cannot open a file dialog from the panel." };
    }
    const answer = window.cep.fs.showOpenDialog(false, false, title, "", types);
    /* err 0 is success; a cancelled dialog comes back with no paths */
    if (answer.err !== 0) {
      return { ok: false, error: "The file dialog could not be opened." };
    }
    const path = (answer.data && answer.data[0]) || null;
    return path ? { ok: true, path } : { ok: false, cancelled: true };
  }

  return { call, inHost, onProjectChange, chooseFile };
})();
