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
      /* Copied, because the host's answer arrives as JSON over the
         bridge and shares nothing with what the host holds. Handing the
         panel the sample's own objects let it compare a thing with
         itself: Refresh saw no change because both sides of the
         comparison were the same object. */
      return Promise.resolve(Sample.answer(name, args)).then(copy);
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

  /* Resolved first: some sample answers are promises, so copying the
     value as it came back would serialise the promise itself. */
  function copy(answer) {
    try {
      return JSON.parse(JSON.stringify(answer));
    } catch (e) {
      return answer;
    }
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

  /* Several at once, for building a variable's list of options: ten
     backgrounds are chosen in one dialog rather than ten. */
  async function chooseFiles({ title = "Choose files", types = [], hint = null, one = false } = {}) {
    if (!inHost) {
      return Sample.chooseFiles({ title, types, hint, one });
    }
    if (!window.cep || !window.cep.fs || typeof window.cep.fs.showOpenDialog !== "function") {
      return { ok: false, error: "This version of After Effects cannot open a file dialog from the panel." };
    }
    const answer = window.cep.fs.showOpenDialog(!one, false, title, "", types);
    if (answer.err !== 0) {
      return { ok: false, error: "The file dialog could not be opened." };
    }
    const paths = (answer.data || []).filter(Boolean);
    return paths.length ? { ok: true, paths } : { ok: false, cancelled: true };
  }

  /* A file of text, whole, as its bytes: what alphabet it is in is for
     whoever asked to work out. */
  function readBytes(path) {
    if (!inHost) return { ok: true, bytes: Sample.fileBytes(path) };
    const cep = window.cep;
    if (!cep || !cep.fs || typeof cep.fs.readFile !== "function") {
      return { ok: false, error: "This version of After Effects cannot read files from the panel." };
    }
    const answer = cep.fs.readFile(path, cep.encoding.Base64);
    if (answer.err !== 0) return { ok: false, error: `${path} could not be read.` };
    return { ok: true, bytes: Uint8Array.from(window.atob(answer.data), (c) => c.charCodeAt(0)) };
  }

  /* Asks where, then writes. */
  function saveText({ title, name, type, text }) {
    if (!inHost) return Sample.saveText({ name, text });
    const cep = window.cep;
    if (!cep || !cep.fs || typeof cep.fs.showSaveDialogEx !== "function") {
      return { ok: false, error: "This version of After Effects cannot open a save dialog from the panel." };
    }
    const asked = cep.fs.showSaveDialogEx(title, "", [type], name);
    if (asked.err !== 0) return { ok: false, error: "The save dialog could not be opened." };
    if (!asked.data) return { ok: false, cancelled: true };
    const path = new RegExp(`\\.${type}$`, "i").test(asked.data) ? asked.data : `${asked.data}.${type}`;
    const wrote = cep.fs.writeFile(path, text, cep.encoding.UTF8);
    return wrote.err === 0 ? { ok: true, path } : { ok: false, error: `${path} could not be written. Choose a folder you can save in.` };
  }

  /* What the panel can draw of a file, or null when it cannot. The
     manifest allows the panel to read files, which is what lets an
     image on disk be shown as one. */
  function picture(path) {
    const kind = /\.(jpe?g|png|gif|webp|bmp|svg)$/i.test(path) ? "img"
      : (/\.(mp4|m4v|mov|webm)$/i.test(path) ? "video" : null);
    if (!kind) return null;
    if (!inHost) return { kind: "img", src: Sample.picture(path) };
    const parts = String(path).replace(/\\/g, "/").split("/").map(encodeURIComponent);
    /* C: is a drive, not something to escape */
    const href = parts.join("/").replace(/^([A-Za-z])%3A/, "/$1:");
    /* a moment in, because so much footage opens on black */
    return { kind, src: `file://${href}${kind === "video" ? "#t=0.5" : ""}` };
  }

  /* A frame of a comp, as something to draw, or null. After Effects
     writes it in its own time, so the panel asks until the file has
     stopped growing; and one at a time, so that a screen of comps does
     not ask it for thirty frames at once. */
  let last = Promise.resolve();
  let refused = 0;

  function compPicture(id) {
    if (!inHost) return Promise.resolve(Sample.picture(`comp ${id}`));
    const mine = last.then(() => drawn(id)).catch(() => null);
    last = mine;
    return mine;
  }

  async function drawn(id) {
    /* it cannot write files, most likely: names will have to do */
    if (refused >= 3) return null;
    const answer = await call("compPicture", { id });
    if (!answer.ok) { refused += 1; return null; }
    let before = 0;
    for (let tries = 0; tries < 30; tries++) {
      await new Promise((r) => setTimeout(r, 150));
      const size = await call("pictureSize", { path: answer.data.path });
      const bytes = size.ok ? size.data.bytes : 0;
      if (bytes && bytes === before) { refused = 0; return picture(answer.data.path).src; }
      before = bytes;
    }
    refused += 1;
    return null;
  }

  function askAgain() { refused = 0; }

  /* The files let go over a field. Their paths are there because the
     manifest turns Node on; without one there is nothing to import. */
  function droppedPaths(e) {
    const files = [...((e.dataTransfer && e.dataTransfer.files) || [])];
    if (!files.length) return { ok: false, error: "Only files from the Finder or Explorer can be dropped here. For something already in the project, click and pick it from the list." };
    const paths = inHost ? files.map((f) => f.path).filter(Boolean)
                         : files.map((f) => `/Users/you/Desktop/${f.name}`);
    return paths.length ? { ok: true, paths }
      : { ok: false, error: "This version of After Effects does not tell the panel where a dropped file is. Use Upload instead." };
  }

  /* Fetching a file from a link.

     Two ways, because neither is available everywhere. Node is the
     reliable one: the manifest asks for it, and it is not subject to
     the browser's cross-origin rules, which a panel served from file://
     fails for most of the web. Where it is missing the panel's own
     fetch is tried, which works when the server allows it and is
     honest about failing when it does not.

     The bytes land beside the project, never in a temporary folder:
     After Effects stores a path, not a copy. */
  function nodeModule(name) {
    try {
      if (window.cep_node && typeof window.cep_node.require === "function") {
        return window.cep_node.require(name);
      }
      /* eslint-disable-next-line no-undef */
      if (typeof require === "function") return require(name);
    } catch (e) {
      return null;
    }
    return null;
  }

  function canFetchLinks() {
    return !inHost || !!nodeModule("https") || typeof window.fetch === "function";
  }

  /* image/jpeg says .jpg where a link does not. After Effects decides
     what a file is by its extension, so a name without one imports as
     nothing at all. */
  const TYPES = {
    "image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif",
    "image/tiff": ".tif", "image/svg+xml": ".svg", "image/webp": ".webp",
    "video/mp4": ".mp4", "video/quicktime": ".mov", "video/webm": ".webm",
    "application/postscript": ".ai", "application/pdf": ".pdf"
  };

  function nameFromUrl(url, contentType) {
    let base = "download";
    try {
      const path = new URL(url).pathname;
      const last = decodeURIComponent(path.split("/").filter(Boolean).pop() || "");
      if (last) base = last.replace(/[^A-Za-z0-9._-]+/g, "_");
    } catch (e) {
      /* the name is a convenience; the bytes are the point */
    }
    if (/\.[A-Za-z0-9]{2,5}$/.test(base)) return base;
    const type = String(contentType || "").split(";")[0].trim().toLowerCase();
    return base + (TYPES[type] || "");
  }

  async function fetchLink(url, intoFolder) {
    let address;
    try {
      address = new URL(url);
    } catch (e) {
      return { ok: false, error: "That is not a web address." };
    }
    if (address.protocol !== "https:" && address.protocol !== "http:") {
      return { ok: false, error: "Polyglot can fetch http and https links only." };
    }
    if (!inHost) {
      return Sample.fetchLink(address.toString(), intoFolder);
    }
    return nodeModule("https")
      ? downloadWithNode(address, intoFolder)
      : downloadWithFetch(address, intoFolder);
  }

  function downloadWithNode(address, intoFolder) {
    const fs = nodeModule("fs");
    const path = nodeModule("path");

    return new Promise((resolve) => {
      let left = 5;
      const get = (href) => {
        const url = new URL(href);
        const client = nodeModule(url.protocol === "http:" ? "http" : "https");
        client.get(href, (response) => {
          const code = response.statusCode;
          if (code >= 300 && code < 400 && response.headers.location && left--) {
            response.resume();
            get(new URL(response.headers.location, href).toString());
            return;
          }
          if (code !== 200) {
            response.resume();
            resolve({ ok: false, error: `The server answered ${code} for that link.` });
            return;
          }
          const file = path.join(intoFolder,
            nameFromUrl(href, response.headers["content-type"]));
          const out = fs.createWriteStream(file);
          response.pipe(out);
          out.on("finish", () => out.close(() => resolve({ ok: true, path: file })));
          out.on("error", (e) => resolve({ ok: false, error: `Polyglot could not write the file: ${e.message}` }));
        }).on("error", (e) => resolve({ ok: false, error: `Polyglot could not reach that link: ${e.message}` }));
      };
      get(address.toString());
    });
  }

  async function downloadWithFetch(address, intoFolder) {
    if (!window.cep || !window.cep.fs) {
      return { ok: false, error: "This version of After Effects cannot save a downloaded file." };
    }
    let response;
    try {
      response = await fetch(address.toString());
    } catch (e) {
      /* a panel served from file:// is cross-origin to everything */
      return { ok: false, error: "That link could not be fetched from the panel. Download it in a browser and add it as a file." };
    }
    if (!response.ok) {
      return { ok: false, error: `The server answered ${response.status} for that link.` };
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    const file = `${intoFolder}/${nameFromUrl(address.toString(), response.headers.get("content-type"))}`;
    const wrote = window.cep.fs.writeFile(file, window.btoa(binary), window.cep.encoding.Base64);
    if (wrote.err !== 0) {
      return { ok: false, error: "Polyglot could not write the downloaded file beside the project." };
    }
    return { ok: true, path: file };
  }

  return { call, inHost, onProjectChange, chooseFile, chooseFiles, readBytes, saveText, fetchLink, canFetchLinks, picture, compPicture, askAgain, droppedPaths };
})();
