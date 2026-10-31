/*
    harness.jsx  -  the spike runner's bookkeeping.

    Each spike registers itself, then runs inside a try/catch so one
    failure never stops the suite. Results go to spikes/out/ as both
    JSON (for the panel to read later) and Markdown (to paste into
    SPIKES.md).

    ES3 only. No let/const, no arrow functions, no trailing commas.
*/

var PG = (function () {

    var spikes = [];
    var results = [];
    var phase = "run";

    function hostInfo() {
        var proj = app.project;
        return {
            aeVersion: app.version,
            aeBuild: app.buildName,
            os: $.os,
            scriptLanguage: $.locale,
            project: (proj && proj.file) ? proj.file.fsName : "(unsaved)",
            numItems: proj ? proj.numItems : 0,
            at: nowStamp()
        };
    }

    function nowStamp() {
        var d = new Date();
        function p(n) {
            return (n < 10 ? "0" : "") + n;
        }
        return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
            " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    }

    /* A spike is {n, question, phases, fn}.
       fn(ctx) returns {pass: true|false, learned: "...", detail: {...}}
       or throws, or returns {skip: "why"}. */
    function add(n, question, fn, phases) {
        spikes.push({
            n: n,
            question: question,
            phases: phases || ["run"],
            fn: fn
        });
    }

    function log(ctx, msg) {
        ctx.notes.push(msg);
    }

    function runOne(spike, ctxBase) {
        var ctx = {
            notes: [],
            phase: ctxBase.phase,
            scratch: ctxBase.scratch,
            log: null
        };
        ctx.log = function (m) {
            log(ctx, m);
        };

        var started = new Date().getTime();
        var out, verdict;

        try {
            out = spike.fn(ctx) || {};
            if (out.skip) {
                verdict = "SKIP";
            } else {
                verdict = out.pass ? "PASS" : "FAIL";
            }
        } catch (e) {
            out = {
                learned: "Threw: " + (e && e.message ? e.message : String(e)),
                detail: { line: (e && e.line) ? e.line : null, fileName: (e && e.fileName) ? String(e.fileName) : null }
            };
            verdict = "FAIL";
        }

        return {
            n: spike.n,
            question: spike.question,
            verdict: verdict,
            reason: out.skip || "",
            learned: out.learned || "",
            detail: out.detail || {},
            notes: ctx.notes,
            ms: new Date().getTime() - started
        };
    }

    /* scratch carries the runner's answers - "may open Media Encoder", say -
       through to every spike as ctx.scratch. */
    function run(selected, thePhase, scratch) {
        var i, s;
        phase = thePhase || "run";
        results = [];

        var ctxBase = { phase: phase, scratch: scratch || {} };

        for (i = 0; i < spikes.length; i++) {
            s = spikes[i];
            if (selected && !contains(selected, s.n)) {
                continue;
            }
            if (!contains(s.phases, phase)) {
                results.push({
                    n: s.n,
                    question: s.question,
                    verdict: "SKIP",
                    reason: "not part of the " + phase + " phase",
                    learned: "",
                    detail: {},
                    notes: [],
                    ms: 0
                });
                continue;
            }
            results.push(runOne(s, ctxBase));
        }
        return results;
    }

    function contains(arr, v) {
        var i;
        for (i = 0; i < arr.length; i++) {
            if (arr[i] === v) {
                return true;
            }
        }
        return false;
    }

    /* ---------- output ---------- */

    /* #include is textual, so $.fileName inside this file is the runner's
       path, not this one's. The runner sets the root explicitly. */
    var rootFolder = null;

    function setRoot(folder) {
        rootFolder = folder;
    }

    function outFolder() {
        var base = rootFolder || new File($.fileName).parent;
        var f = new Folder(base.fsName + "/out");
        if (!f.exists) {
            f.create();
        }
        return f;
    }

    function write(file, text) {
        file.encoding = "UTF-8";
        file.lineFeed = "Unix";
        if (!file.open("w")) {
            return false;
        }
        file.write(text);
        file.close();
        return true;
    }

    function tally() {
        var t = { PASS: 0, FAIL: 0, SKIP: 0 };
        var i;
        for (i = 0; i < results.length; i++) {
            t[results[i].verdict]++;
        }
        return t;
    }

    function markdown(info) {
        var t = tally();
        var lines = [];
        var i, r, j;

        lines.push("# Spike results");
        lines.push("");
        lines.push("Run " + info.at + " · phase `" + phase + "`");
        lines.push("");
        lines.push("- After Effects: " + info.aeVersion + " (" + info.aeBuild + ")");
        lines.push("- Machine: " + info.os);
        lines.push("- Project: " + info.project);
        lines.push("");
        lines.push("**" + t.PASS + " pass, " + t.FAIL + " fail, " + t.SKIP + " skipped.**");
        lines.push("");
        lines.push("| # | Question | Result | What we learned |");
        lines.push("|---|---|---|---|");
        for (i = 0; i < results.length; i++) {
            r = results[i];
            lines.push("| " + r.n + " | " + cell(r.question) + " | **" + r.verdict + "** | " +
                cell(r.verdict === "SKIP" ? r.reason : r.learned) + " |");
        }
        lines.push("");

        for (i = 0; i < results.length; i++) {
            r = results[i];
            if (r.notes.length === 0) {
                continue;
            }
            lines.push("## Spike " + r.n + " · " + r.verdict);
            lines.push("");
            for (j = 0; j < r.notes.length; j++) {
                lines.push("- " + r.notes[j]);
            }
            lines.push("");
        }
        return lines.join("\n");
    }

    function cell(s) {
        return String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
    }

    function report() {
        var info = hostInfo();
        var folder = outFolder();
        var payload = {
            host: info,
            phase: phase,
            tally: tally(),
            results: results
        };
        var jsonFile = new File(folder.fsName + "/spike-results-" + phase + ".json");
        var mdFile = new File(folder.fsName + "/spike-results-" + phase + ".md");
        var okJson = write(jsonFile, JSON.stringify(payload, null, 2));
        var okMd = write(mdFile, markdown(info));
        return {
            json: okJson ? jsonFile.fsName : null,
            md: okMd ? mdFile.fsName : null,
            tally: tally()
        };
    }

    /* ---------- small helpers the spikes share ---------- */

    function byName(name, kind) {
        var proj = app.project;
        var i, it;
        for (i = 1; i <= proj.numItems; i++) {
            it = proj.item(i);
            if (it.name === name && (!kind || it instanceof kind)) {
                return it;
            }
        }
        return null;
    }

    function allOfKind(kind) {
        var proj = app.project;
        var out = [];
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i) instanceof kind) {
                out.push(proj.item(i));
            }
        }
        return out;
    }

    function firstCompWithNestedComp() {
        var comps = allOfKind(CompItem);
        var i, j, c, ly;
        for (i = 0; i < comps.length; i++) {
            c = comps[i];
            for (j = 1; j <= c.numLayers; j++) {
                ly = c.layer(j);
                if (ly.source && ly.source instanceof CompItem) {
                    return c;
                }
            }
        }
        return null;
    }

    function firstTextLayer(paragraphOnly) {
        var comps = allOfKind(CompItem);
        var i, j, ly, td;
        for (i = 0; i < comps.length; i++) {
            for (j = 1; j <= comps[i].numLayers; j++) {
                ly = comps[i].layer(j);
                if (!(ly instanceof TextLayer)) {
                    continue;
                }
                td = ly.property("Source Text").value;
                if (!paragraphOnly || (td.boxText === true)) {
                    return { layer: ly, comp: comps[i] };
                }
            }
        }
        return null;
    }

    function undo(name, fn) {
        app.beginUndoGroup(name);
        try {
            return fn();
        } finally {
            app.endUndoGroup();
        }
    }

    /* Edit > Undo, once.

       app.findMenuCommandId("Undo") returns an id that does NOT undo
       (2371 on After Effects 2026), and because that id is truthy a
       "use it if we got one" fallback always picks the wrong command.
       The Undo command id is 16, so it is used directly, and the caller
       is told what the item count did so a silent no-op cannot pass for
       a successful undo. */
    function undoOnce() {
        var before = app.project.numItems;
        try {
            app.executeCommand(16);
        } catch (e) {
            return { ok: false, error: String(e.message || e), itemsBefore: before, itemsAfter: before };
        }
        return { ok: true, error: "", itemsBefore: before, itemsAfter: app.project.numItems };
    }

    function round(n, places) {
        var f = Math.pow(10, places || 0);
        return Math.round(n * f) / f;
    }

    return {
        add: add,
        run: run,
        report: report,
        setRoot: setRoot,
        results: function () { return results; },
        hostInfo: hostInfo,
        outFolder: outFolder,
        write: write,
        /* helpers */
        byName: byName,
        allOfKind: allOfKind,
        firstCompWithNestedComp: firstCompWithNestedComp,
        firstTextLayer: firstTextLayer,
        undo: undo,
        undoOnce: undoOnce,
        round: round
    };
}());
