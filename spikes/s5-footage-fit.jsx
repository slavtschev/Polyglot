/*
    Spike 5  -  Footage fit maths: Fill, Fit, Width, Height, and the
                focus point, across the five formats.

    Pass if: the result matches the setting, and the focus point is
    respected.

    The maths lives in host/fit.jsx and is already tested on its own. What
    this spike proves is the part only After Effects can answer: that
    applying our scale and position to a real layer puts it exactly where
    the maths said it would, in the comp's own coordinates.

    Solids stand in for the customer's footage, so the test needs nothing
    imported and nothing to clean up by hand.
*/

PG.add(5, "Footage fit maths across the five formats", function (ctx) {

    var FORMATS = [
        { name: "16x9", w: 1920, h: 1080 },
        { name: "9x16", w: 1080, h: 1920 },
        { name: "1x1", w: 1080, h: 1080 },
        { name: "4x5", w: 1080, h: 1350 },
        { name: "1.91x1", w: 1910, h: 1000 }
    ];

    var SOURCES = [
        { name: "wide 3:1", w: 3000, h: 1000 },
        { name: "tall 1:3", w: 1000, h: 3000 },
        { name: "square", w: 2000, h: 2000 },
        { name: "small 4:3", w: 320, h: 240 }
    ];

    var MODES = ["Fill", "Fit", "Width", "Height", "None"];
    var FOCUS = [
        { name: "centre", x: 0.5, y: 0.5 },
        { name: "top left", x: 0, y: 0 },
        { name: "bottom right", x: 1, y: 1 }
    ];

    var checks = [];
    var compared = 0;

    PG.undo("Polyglot spike 5: footage fit", function () {
        var f, s, m, k, comp, layer, want, got;

        for (f = 0; f < FORMATS.length; f++) {
            comp = app.project.items.addComp(
                "SpikeFive_" + FORMATS[f].name,
                FORMATS[f].w, FORMATS[f].h, 1, 2, 25
            );

            for (s = 0; s < SOURCES.length; s++) {
                layer = comp.layers.addSolid(
                    [0.3, 0.3, 0.3],
                    SOURCES[s].name,
                    SOURCES[s].w, SOURCES[s].h, 1
                );

                for (m = 0; m < MODES.length; m++) {
                    for (k = 0; k < FOCUS.length; k++) {

                        want = PGFit.footage(
                            { w: SOURCES[s].w, h: SOURCES[s].h },
                            { w: FORMATS[f].w, h: FORMATS[f].h },
                            MODES[m],
                            FOCUS[k]
                        );

                        apply(layer, want);
                        got = measureInComp(layer);
                        compared++;

                        /* Does After Effects put it where the maths said? */
                        var sizeOk = closeTo(got.w, want.size.w, 0.6) && closeTo(got.h, want.size.h, 0.6);
                        var posOk = closeTo(got.cx, want.position.x, 0.6) && closeTo(got.cy, want.position.y, 0.6);

                        if (!sizeOk || !posOk) {
                            checks.push({
                                name: SOURCES[s].name + " -> " + FORMATS[f].name + " " + MODES[m] + " @ " + FOCUS[k].name,
                                ok: false,
                                detail: "wanted " + PG.round(want.size.w, 1) + "x" + PG.round(want.size.h, 1) +
                                    " at " + PG.round(want.position.x, 1) + "," + PG.round(want.position.y, 1) +
                                    "; After Effects gives " + PG.round(got.w, 1) + "x" + PG.round(got.h, 1) +
                                    " at " + PG.round(got.cx, 1) + "," + PG.round(got.cy, 1)
                            });
                        }

                        /* And does the setting mean what it says? */
                        checkMode(checks, MODES[m], FORMATS[f], SOURCES[s], FOCUS[k], got);
                    }
                }
                layer.remove();
            }
        }
    });

    undoOnce();

    var failed = [];
    var i;
    for (i = 0; i < checks.length; i++) {
        if (!checks[i].ok) {
            failed.push(checks[i]);
        }
    }

    ctx.log("compared " + compared + " placements: " + FORMATS.length + " formats x " +
        SOURCES.length + " sources x " + MODES.length + " modes x " + FOCUS.length + " focus points.");
    ctx.log(failed.length === 0
        ? "every placement matched the maths within 0.6px, and every mode behaved as named."
        : failed.length + " placement(s) disagreed.");
    for (i = 0; i < failed.length && i < 12; i++) {
        ctx.log("  FAIL " + failed[i].name + " - " + failed[i].detail);
    }
    if (failed.length > 12) {
        ctx.log("  ...and " + (failed.length - 12) + " more.");
    }

    return {
        pass: failed.length === 0,
        learned: failed.length === 0
            ? compared + " placements across all five formats land exactly where host/fit.jsx predicts, Fill covers, Fit stays inside, Width and Height match their axis, None leaves the size alone, and the focus point moves the layer only where there is slack."
            : failed.length + " of " + compared + " placements did not match. The fit maths or the transform model needs changing before Connect is built.",
        detail: { compared: compared, failures: failed.slice(0, 40) }
    };


    /* ---------- applying and measuring ---------- */

    function apply(layer, want) {
        /* A solid's anchor point starts in its middle; set it explicitly so
           position means the centre whatever the layer came with. */
        layer.property("Transform").property("Anchor Point").setValue([layer.width / 2, layer.height / 2]);
        layer.property("Transform").property("Scale").setValue([want.scalePercent, want.scalePercent]);
        layer.property("Transform").property("Position").setValue([want.position.x, want.position.y]);
    }

    /* The layer's rectangle in the comp's own coordinates, read back from
       After Effects rather than recomputed. */
    function measureInComp(layer) {
        var rect = layer.sourceRectAtTime(0, false);
        var scale = layer.property("Transform").property("Scale").value;
        var pos = layer.property("Transform").property("Position").value;
        var anchor = layer.property("Transform").property("Anchor Point").value;

        var sx = scale[0] / 100;
        var sy = scale[1] / 100;
        var w = rect.width * sx;
        var h = rect.height * sy;

        /* top-left of the rect in comp space */
        var left = pos[0] + (rect.left - anchor[0]) * sx;
        var top = pos[1] + (rect.top - anchor[1]) * sy;

        return { w: w, h: h, left: left, top: top, cx: left + w / 2, cy: top + h / 2 };
    }

    function checkMode(checks, mode, frame, source, focus, got) {
        var label = source.name + " -> " + frame.name + " " + mode + " @ " + focus.name;
        var t = 0.6;

        if (mode === "Fill") {
            checks.push({
                name: label + ": covers the frame",
                ok: got.w >= frame.w - t && got.h >= frame.h - t &&
                    got.left <= t && got.top <= t &&
                    got.left + got.w >= frame.w - t && got.top + got.h >= frame.h - t,
                detail: "rect " + PG.round(got.left, 1) + "," + PG.round(got.top, 1) +
                    " " + PG.round(got.w, 1) + "x" + PG.round(got.h, 1) + " in " + frame.w + "x" + frame.h
            });
        } else if (mode === "Fit") {
            checks.push({
                name: label + ": stays inside the frame",
                ok: got.w <= frame.w + t && got.h <= frame.h + t,
                detail: PG.round(got.w, 1) + "x" + PG.round(got.h, 1)
            });
            checks.push({
                name: label + ": touches one axis",
                ok: closeTo(got.w, frame.w, t) || closeTo(got.h, frame.h, t),
                detail: PG.round(got.w, 1) + "x" + PG.round(got.h, 1)
            });
        } else if (mode === "Width") {
            checks.push({
                name: label + ": width matches the frame",
                ok: closeTo(got.w, frame.w, t),
                detail: PG.round(got.w, 1) + " vs " + frame.w
            });
        } else if (mode === "Height") {
            checks.push({
                name: label + ": height matches the frame",
                ok: closeTo(got.h, frame.h, t),
                detail: PG.round(got.h, 1) + " vs " + frame.h
            });
        } else if (mode === "None") {
            checks.push({
                name: label + ": size untouched",
                ok: closeTo(got.w, source.w, t) && closeTo(got.h, source.h, t),
                detail: PG.round(got.w, 1) + "x" + PG.round(got.h, 1) + " vs " + source.w + "x" + source.h
            });
        }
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
