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

  return { call, inHost, onProjectChange };
})();
