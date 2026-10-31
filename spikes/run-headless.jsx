/*
    run-headless.jsx  -  run the spikes with no dialog.

    run-spikes.jsx asks which phase to run. This one reads the answer from
    spikes/out/control.json instead, so the suite can be driven from
    outside After Effects:

        {"phase": "run", "allowAME": false}

    phase is "run", "write" or "verify". If the file is missing, it runs
    the "run" phase with Media Encoder left alone.

    Results go to spikes/out/ exactly as the dialog version writes them,
    plus a one-line summary in spikes/out/last-run.txt so a caller outside
    After Effects can tell at a glance what happened.
*/

#target aftereffects

#include "../host/json2.jsx"
#include "lib/harness.jsx"
#include "../host/fit.jsx"

#include "s0-storage.jsx"
#include "s1-localise.jsx"
#include "s2-ame.jsx"
#include "s3-undo.jsx"
#include "s4-text-fit.jsx"
#include "s5-footage-fit.jsx"
#include "s6-video-length.jsx"
#include "s7-preview.jsx"
#include "s8-fonts.jsx"
#include "s9-marks.jsx"

(function () {

    var root = new File($.fileName).parent;
    PG.setRoot(root);

    var control = readControl(root);
    var summaryFile = new File(PG.outFolder().fsName + "/last-run.txt");

    if (!app.project) {
        PG.write(summaryFile, "ERROR no project open\n");
        return;
    }

    /* Refuse to touch anything that is not the test project. The spikes
       modify the open project, so this guard is the whole point. */
    var path = app.project.file ? app.project.file.fsName : "";
    if (control.requireTestProject !== false && path.indexOf("polyglot-test.aep") === -1) {
        PG.write(summaryFile,
            "REFUSED the open project is not the test project\n" +
            "open: " + (path || "(unsaved)") + "\n" +
            "The spikes modify the open project. Open spikes/test-project/polyglot-test.aep first.\n");
        return;
    }

    var out;
    try {
        PG.run(null, control.phase, { allowAME: control.allowAME === true });
        out = PG.report();
    } catch (e) {
        PG.write(summaryFile, "ERROR " + String(e.message || e) + "\n");
        return;
    }

    var results = PG.results();
    var lines = [];
    var i, r;
    lines.push("phase " + control.phase +
        "  pass " + out.tally.PASS +
        "  fail " + out.tally.FAIL +
        "  skip " + out.tally.SKIP +
        "  ae " + app.version);
    for (i = 0; i < results.length; i++) {
        r = results[i];
        lines.push(r.n + " " + r.verdict + " " + (r.verdict === "SKIP" ? r.reason : r.learned));
    }
    lines.push("report " + (out.md || "(not written)"));
    PG.write(summaryFile, lines.join("\n") + "\n");


    function readControl(root) {
        var def = { phase: "run", allowAME: false };
        var f = new File(root.fsName + "/out/control.json");
        if (!f.exists) {
            return def;
        }
        f.encoding = "UTF-8";
        if (!f.open("r")) {
            return def;
        }
        var text = f.read();
        f.close();
        try {
            var o = JSON.parse(text);
            return {
                phase: o.phase || "run",
                allowAME: o.allowAME === true,
                requireTestProject: o.requireTestProject
            };
        } catch (e) {
            return def;
        }
    }
}());
