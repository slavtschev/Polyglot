/*
    Spike 6  -  Video length: Keep, Trim, Loop.

    Pass if: Trim and Loop behave without leaving gaps or errors, with
    footage both shorter and longer than the comp.

    A precomp stands in for a video clip: an AVLayer made from a comp has
    the same in point, out point, stretch and time remap behaviour as one
    made from a movie, so the length logic can be tested without importing
    anything.
*/

PG.add(6, "Video length: Keep, Trim, Loop", function (ctx) {

    var COMP_LENGTH = 5;          /* seconds */
    var SHORT = 2;                /* shorter than the comp */
    var LONG = 8;                 /* longer than the comp */

    var checks = [];
    var notes = [];

    PG.undo("Polyglot spike 6: video length", function () {

        var shortSrc = makeSource("SpikeSix_short", SHORT);
        var longSrc = makeSource("SpikeSix_long", LONG);
        var comp = app.project.items.addComp("SpikeSix_target", 1920, 1080, 1, COMP_LENGTH, 25);

        var cases = [
            { mode: "Keep", src: shortSrc, label: "short in a longer comp" },
            { mode: "Keep", src: longSrc, label: "long in a shorter comp" },
            { mode: "Trim", src: shortSrc, label: "short in a longer comp" },
            { mode: "Trim", src: longSrc, label: "long in a shorter comp" },
            { mode: "Loop", src: shortSrc, label: "short in a longer comp" },
            { mode: "Loop", src: longSrc, label: "long in a shorter comp" }
        ];

        var i, c, layer, outcome;
        for (i = 0; i < cases.length; i++) {
            c = cases[i];
            layer = comp.layers.add(c.src);
            try {
                outcome = applyLength(layer, c.mode, comp);
                judge(checks, c, outcome, comp, notes);
            } catch (e) {
                checks.push({
                    name: c.mode + ", " + c.label,
                    ok: false,
                    detail: "threw: " + String(e.message || e)
                });
            }
            layer.remove();
        }
    });

    undoOnce();

    var failed = [];
    var i;
    for (i = 0; i < checks.length; i++) {
        ctx.log((checks[i].ok ? "ok   " : "FAIL ") + checks[i].name + " - " + checks[i].detail);
        if (!checks[i].ok) {
            failed.push(checks[i].name);
        }
    }
    for (i = 0; i < notes.length; i++) {
        ctx.log(notes[i]);
    }

    return {
        pass: failed.length === 0,
        learned: failed.length === 0
            ? "Keep leaves the clip as it is and reports the gap, Trim ends the layer exactly at the comp's end, and Loop covers the whole comp by time remapping with loopOut(\"cycle\"), for footage both shorter and longer than the comp."
            : "Failed: " + failed.join("; ") + ".",
        detail: { checks: checks, notes: notes }
    };


    /* ---------- the thing being tested ---------- */

    function applyLength(layer, mode, comp) {
        layer.startTime = 0;
        layer.inPoint = 0;

        if (mode === "Keep") {
            /* leave the clip at its own length and say what that leaves */
            return {
                mode: mode,
                inPoint: layer.inPoint,
                outPoint: layer.outPoint,
                gap: Math.max(0, comp.duration - layer.outPoint),
                overrun: Math.max(0, layer.outPoint - comp.duration),
                remapped: false
            };
        }

        if (mode === "Trim") {
            /* never past the end of the comp, and never past the clip */
            layer.outPoint = Math.min(layer.source.duration, comp.duration);
            return {
                mode: mode,
                inPoint: layer.inPoint,
                outPoint: layer.outPoint,
                gap: Math.max(0, comp.duration - layer.outPoint),
                overrun: Math.max(0, layer.outPoint - comp.duration),
                remapped: false
            };
        }

        if (mode === "Loop") {
            var remap = layer.property("Time Remap");
            remap.enabled = true;

            /* Enabling time remap puts a key at each end of the source.
               loopOut("cycle") then repeats it for as long as the layer
               runs, so the layer can be stretched to the comp's end. */
            remap.expression = 'loopOut("cycle")';
            layer.outPoint = comp.duration;

            return {
                mode: mode,
                inPoint: layer.inPoint,
                outPoint: layer.outPoint,
                gap: Math.max(0, comp.duration - layer.outPoint),
                overrun: Math.max(0, layer.outPoint - comp.duration),
                remapped: true,
                expressionError: remap.expressionError || "",
                remapAtEnd: safeValueAt(remap, comp.duration - 0.04),
                remapMidway: safeValueAt(remap, comp.duration / 2),
                sourceDuration: layer.source.duration
            };
        }

        throw new Error("unknown length mode: " + mode);
    }


    /* ---------- judging ---------- */

    function judge(checks, c, o, comp, notes) {
        var label = c.mode + ", " + c.label;
        var t = 0.05;

        if (c.mode === "Keep") {
            /* Keep is allowed to leave a gap; the point is that we can see it,
               so Check can tell the user. */
            checks.push({
                name: label + ": gap is reported, not hidden",
                ok: typeof o.gap === "number" && typeof o.overrun === "number",
                detail: "gap " + PG.round(o.gap, 2) + "s, overrun " + PG.round(o.overrun, 2) + "s"
            });
            if (o.gap > t) {
                notes.push("Keep leaves " + PG.round(o.gap, 2) + "s of empty comp after a " +
                    PG.round(c.src.duration, 2) + "s clip. Check must flag that.");
            }
            return;
        }

        if (c.mode === "Trim") {
            var isShort = c.src.duration < comp.duration;
            checks.push({
                name: label + ": ends where it should",
                ok: isShort
                    ? closeTo(o.outPoint, c.src.duration, t)
                    : closeTo(o.outPoint, comp.duration, t),
                detail: "out point " + PG.round(o.outPoint, 2) + "s, clip " +
                    PG.round(c.src.duration, 2) + "s, comp " + PG.round(comp.duration, 2) + "s"
            });
            checks.push({
                name: label + ": never runs past the comp",
                ok: o.outPoint <= comp.duration + t,
                detail: PG.round(o.outPoint, 2) + "s <= " + PG.round(comp.duration, 2) + "s"
            });
            return;
        }

        /* Loop */
        checks.push({
            name: label + ": no gap left",
            ok: o.gap <= t,
            detail: "gap " + PG.round(o.gap, 3) + "s"
        });
        checks.push({
            name: label + ": fills the comp exactly",
            ok: closeTo(o.outPoint, comp.duration, t),
            detail: "out point " + PG.round(o.outPoint, 2) + "s vs comp " + PG.round(comp.duration, 2) + "s"
        });
        checks.push({
            name: label + ": the loop expression is accepted",
            ok: !o.expressionError,
            detail: o.expressionError ? o.expressionError : "no expression error"
        });
        /* The real test of a cycle: near the comp's end the remap must have
           wrapped back inside the clip, not run off it. */
        checks.push({
            name: label + ": time remap stays inside the clip",
            ok: o.remapAtEnd !== null &&
                o.remapAtEnd >= -t &&
                o.remapAtEnd <= o.sourceDuration + t,
            detail: "remap at the end is " + fmt(o.remapAtEnd) + "s, clip is " +
                PG.round(o.sourceDuration, 2) + "s"
        });
    }

    function fmt(v) {
        return v === null ? "unreadable" : String(PG.round(v, 3));
    }

    function safeValueAt(prop, t) {
        try {
            return prop.valueAtTime(t, false);
        } catch (e) {
            return null;
        }
    }

    function makeSource(name, seconds) {
        var c = app.project.items.addComp(name, 1920, 1080, 1, seconds, 25);
        c.layers.addSolid([0.5, 0.4, 0.3], name + "_fill", 1920, 1080, 1);
        return c;
    }

    function closeTo(a, b, t) {
        return Math.abs(a - b) <= t;
    }

    function undoOnce() {
        var id = 0;
        try {
            id = app.findMenuCommandId("Undo");
        } catch (e) {
            id = 0;
        }
        if (!id) {
            id = 16;
        }
        try {
            app.executeCommand(id);
            return true;
        } catch (e2) {
            return false;
        }
    }
});
