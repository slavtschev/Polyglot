/*
    run-spikes.jsx  -  run the Polyglot spikes.

    SPIKES.md: run these before any UI, in a real project, and record PASS
    or FAIL with the After Effects version and what was learned.

    How to run it:
      After Effects > File > Scripts > Run Script File...  and pick this file.

    Open a test project first, not a project you care about. Every
    destructive spike works inside one undo group and undoes itself, but
    the suite still changes the open project while it runs, so do not use
    real client work.

    Three phases:
      write    spikes 0 and 9 plant data. Then save, close, reopen.
      verify   spikes 0 and 9 read it back after the reopen.
      run      everything else, in one pass.

    Results land in spikes/out/ as JSON and as Markdown ready for SPIKES.md.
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

    PG.setRoot(new File($.fileName).parent);

    var MIN_AE = 23;        /* After Effects 2023, decided in the handoff */

    if (!app.project) {
        alert("Open a project first.\n\nUse a test project, not real client work.");
        return;
    }

    var major = parseInt(app.version, 10);
    var versionNote = "";
    if (!isNaN(major) && major < MIN_AE) {
        versionNote = "\nThis is After Effects " + app.version +
            ", below the agreed minimum of 2023 (23.0). Results will not tell us about the floor.";
    }

    var choice = ask(versionNote);
    if (!choice) {
        return;
    }

    var started = new Date().getTime();
    PG.run(choice.only, choice.phase, { allowAME: choice.allowAME });
    var out = PG.report();
    var took = Math.round((new Date().getTime() - started) / 100) / 10;

    summarise(out, choice.phase, took);


    /* ---------------- the dialog ---------------- */

    function ask(versionNote) {
        var w = new Window("dialog", "Polyglot spikes");
        w.orientation = "column";
        w.alignChildren = ["fill", "top"];
        w.spacing = 12;
        w.margins = 18;

        var head = w.add("statictext", undefined,
            "Runs the spikes from SPIKES.md against the open project.", { multiline: true });
        head.preferredSize.width = 420;

        var info = w.add("statictext", undefined,
            "After Effects " + app.version + "\n" +
            "Project: " + (app.project.file ? app.project.file.name : "(unsaved)") + "\n" +
            app.project.numItems + " items in the project." + versionNote,
            { multiline: true });
        info.preferredSize.width = 420;
        info.preferredSize.height = versionNote ? 72 : 52;

        var phaseGroup = w.add("panel", undefined, "Phase");
        phaseGroup.orientation = "column";
        phaseGroup.alignChildren = ["left", "top"];
        phaseGroup.margins = 14;
        phaseGroup.spacing = 8;

        var rRun = phaseGroup.add("radiobutton", undefined, "Run - spikes 1 to 8");
        var rWrite = phaseGroup.add("radiobutton", undefined, "Write - spikes 0 and 9 plant data, then save and reopen");
        var rVerify = phaseGroup.add("radiobutton", undefined, "Verify - spikes 0 and 9 read it back after the reopen");
        rRun.value = true;

        var opts = w.add("panel", undefined, "Side effects");
        opts.orientation = "column";
        opts.alignChildren = ["left", "top"];
        opts.margins = 14;
        var ame = opts.add("checkbox", undefined, "Spike 2 may open Adobe Media Encoder");
        ame.value = false;
        var ameNote = opts.add("statictext", undefined,
            "Left off, spike 2 is skipped. It cannot be tested without sending to Media Encoder.",
            { multiline: true });
        ameNote.preferredSize.width = 400;
        ameNote.preferredSize.height = 30;

        var warn = w.add("statictext", undefined,
            "The suite changes the open project while it runs. Each destructive spike undoes itself, " +
            "but use a test project all the same.", { multiline: true });
        warn.preferredSize.width = 420;
        warn.preferredSize.height = 32;

        var buttons = w.add("group");
        buttons.alignment = "right";
        var cancel = buttons.add("button", undefined, "Cancel", { name: "cancel" });
        var go = buttons.add("button", undefined, "Run spikes", { name: "ok" });

        var result = null;
        go.onClick = function () {
            result = {
                phase: rWrite.value ? "write" : (rVerify.value ? "verify" : "run"),
                allowAME: ame.value,
                only: null
            };
            w.close();
        };
        cancel.onClick = function () {
            w.close();
        };

        w.show();
        return result;
    }


    /* ---------------- the summary ---------------- */

    function summarise(out, phase, seconds) {
        var results = PG.results();
        var lines = [];
        var i, r;

        lines.push("Polyglot spikes, phase '" + phase + "', " + seconds + "s");
        lines.push("After Effects " + app.version);
        lines.push("");
        lines.push(out.tally.PASS + " pass   " + out.tally.FAIL + " fail   " + out.tally.SKIP + " skipped");
        lines.push("");

        for (i = 0; i < results.length; i++) {
            r = results[i];
            lines.push(pad(String(r.n), 3) + pad(r.verdict, 7) + shorten(r.question, 46));
            if (r.verdict === "FAIL" && r.learned) {
                lines.push("       " + shorten(r.learned, 64));
            }
            if (r.verdict === "SKIP" && r.reason) {
                lines.push("       " + shorten(r.reason, 64));
            }
        }

        lines.push("");
        if (out.md) {
            lines.push("Written to:");
            lines.push(out.md);
            lines.push(out.json);
        } else {
            lines.push("Could not write the report. Is 'Allow Scripts to Write Files and Access Network' on");
            lines.push("in Preferences > Scripting & Expressions?");
        }

        if (phase === "write") {
            lines.push("");
            lines.push("Next: save the project, close it, reopen it, and run the verify phase.");
        }
        if (out.tally.FAIL > 0) {
            lines.push("");
            lines.push("A spike failed. SPIKES.md says to stop and tell the designer, so the design");
            lines.push("can adapt, rather than working around it in the build.");
        }

        alert(lines.join("\n"));
    }

    function pad(s, n) {
        var out = String(s);
        while (out.length < n) {
            out += " ";
        }
        return out;
    }

    function shorten(s, n) {
        var t = String(s);
        return t.length <= n ? t : t.substring(0, n - 1) + "…";
    }
}());
