/*
    Spike 4  -  Can we measure and scale text to fit its box?

    Pass if: the percentage we report matches what the user sees, within 1%.

    "What the user sees" is After Effects' own measurement, so the test is:
    after scaling, does sourceRectAtTime really fit boxTextSize, is a nudge
    larger really too big, and does the reported percentage agree with the
    font sizes actually set?

    Also checks the assumption bisection rests on: that if a size fits,
    every smaller size fits too.
*/

PG.add(4, "Measure and scale text to fit its box", function (ctx) {

    var proj = app.project;
    var made = null;
    var result = null;
    var checks = [];

    PG.undo("Polyglot spike 4: measure text", function () {

        var comp = proj.items.addComp("SpikeFour_measure", 1920, 1080, 1, 5, 25);
        made = comp;

        var box = { w: 700, h: 240 };
        var longText = "Up to fifty per cent off everything in store and online, today only";

        var layer;
        if (typeof comp.layers.addBoxText !== "function") {
            checks.push({ name: "addBoxText available", ok: false, detail: "not in After Effects " + app.version });
            return;
        }
        layer = comp.layers.addBoxText([box.w, box.h], longText);
        checks.push({ name: "addBoxText available", ok: true, detail: "" });

        var prop = layer.property("Source Text");
        var td = prop.value;
        var startSize = td.fontSize;

        checks.push({
            name: "layer is paragraph text",
            ok: td.boxText === true,
            detail: "boxText=" + td.boxText
        });

        var reportedBox = td.boxTextSize;
        checks.push({
            name: "boxTextSize readable",
            ok: !!reportedBox && reportedBox.length === 2,
            detail: reportedBox ? reportedBox[0] + " x " + reportedBox[1] : "null"
        });

        ctx.log("box is " + reportedBox[0] + " x " + reportedBox[1] + ", starting font size " + startSize + ".");

        /* measure(size): set it, then ask After Effects how big the text is. */
        var measurements = [];
        function measure(size) {
            var doc = prop.value;
            doc.fontSize = size;
            prop.setValue(doc);
            var rect = layer.sourceRectAtTime(0, false);
            var m = { w: rect.width, h: rect.height };
            measurements.push({ size: PG.round(size, 3), w: PG.round(m.w, 2), h: PG.round(m.h, 2) });
            return m;
        }

        var atStart = measure(startSize);
        ctx.log("at " + startSize + "pt the text measures " + PG.round(atStart.w, 1) + " x " + PG.round(atStart.h, 1) + ".");

        result = PGFit.textToFit(startSize, { w: reportedBox[0], h: reportedBox[1] }, measure, { tolerance: 0.05 });
        ctx.log("scaled to " + PG.round(result.percent, 1) + "% (" + PG.round(result.fontSize, 2) + "pt) in " + result.steps + " measurements.");

        /* 1. Does it actually fit at the size we chose? */
        var fitted = measure(result.fontSize);
        var fits = fitted.w <= reportedBox[0] + 0.5 && fitted.h <= reportedBox[1] + 0.5;
        checks.push({
            name: "fits after scaling",
            ok: fits,
            detail: PG.round(fitted.w, 1) + " x " + PG.round(fitted.h, 1) + " in " + reportedBox[0] + " x " + reportedBox[1]
        });

        /* 2. Is it the largest size that fits? A nudge bigger must not. */
        if (result.scaled && !result.hitFloor) {
            var nudged = measure(result.fontSize + 0.6);
            var tooBig = nudged.w > reportedBox[0] + 0.5 || nudged.h > reportedBox[1] + 0.5;
            checks.push({
                name: "largest size that fits",
                ok: tooBig,
                detail: "at +0.6pt it measures " + PG.round(nudged.w, 1) + " x " + PG.round(nudged.h, 1)
            });
        }

        /* 3. Does the percentage we would show match the font sizes set?
              This is the "within 1%" requirement. */
        var realPercent = (result.fontSize / startSize) * 100;
        checks.push({
            name: "reported percentage within 1% of the real font size ratio",
            ok: Math.abs(result.percent - realPercent) <= 1,
            detail: "reported " + PG.round(result.percent, 2) + "%, real " + PG.round(realPercent, 2) + "%"
        });

        /* 4. The monotonicity bisection assumes. */
        var mono = true;
        var k, sizeDown, mDown;
        for (k = 1; k <= 6; k++) {
            sizeDown = result.fontSize * (1 - k * 0.1);
            if (sizeDown < 1) {
                break;
            }
            mDown = measure(sizeDown);
            if (mDown.w > reportedBox[0] + 0.5 || mDown.h > reportedBox[1] + 0.5) {
                mono = false;
                ctx.log("NOT monotone: " + PG.round(sizeDown, 2) + "pt does not fit although " + PG.round(result.fontSize, 2) + "pt does.");
                break;
            }
        }
        checks.push({
            name: "smaller always fits (bisection is safe)",
            ok: mono,
            detail: mono ? "checked 6 smaller sizes" : "found a smaller size that does not fit"
        });

        /* 5. Text that already fits must be left alone at 100%. */
        var doc2 = prop.value;
        doc2.fontSize = startSize;
        doc2.text = "Sale";
        prop.setValue(doc2);
        var shortResult = PGFit.textToFit(startSize, { w: reportedBox[0], h: reportedBox[1] }, measure, { tolerance: 0.05 });
        checks.push({
            name: "short text left at 100%",
            ok: shortResult.percent === 100 && !shortResult.scaled,
            detail: PG.round(shortResult.percent, 1) + "%"
        });

        ctx.scratch.spike4Measurements = measurements.length;
    });

    /* clean up: the comp was made inside the undo group */
    undoOnce();

    var failed = [];
    var i;
    for (i = 0; i < checks.length; i++) {
        ctx.log((checks[i].ok ? "ok   " : "FAIL ") + checks[i].name + (checks[i].detail ? " - " + checks[i].detail : ""));
        if (!checks[i].ok) {
            failed.push(checks[i].name);
        }
    }

    return {
        pass: failed.length === 0,
        learned: failed.length === 0
            ? "After Effects' own sourceRectAtTime agrees with the fitting maths: the reported percentage is the real font-size ratio, scaling lands on the largest size that fits, and smaller always fits so bisection is safe."
            : "Failed: " + failed.join("; ") + ".",
        detail: { checks: checks, result: result }
    };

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
