/*
    Spike 7  -  Preview stills.

    Pass if: a PNG appears within about a second for a normal comp.

    Content shows "a preview of the selected market in each format with a
    time control", so this needs to be quick enough to feel live. The
    spike times the real thing on real comps in the open project, and
    falls back to the render queue if saveFrameToPng is missing, because
    that changes how the preview has to be built.
*/

PG.add(7, "Preview stills: save a frame to PNG and read it back", function (ctx) {

    var BUDGET_MS = 1000;
    var GRACE_MS = 4000;        /* how much longer than the budget we will wait before calling it a failure */
    var POLL_MS = 50;
    var comps = PG.allOfKind(CompItem);
    if (comps.length === 0) {
        return { skip: "No comps in this project to preview." };
    }

    var folder = new Folder(PG.outFolder().fsName + "/preview");
    if (!folder.exists) {
        folder.create();
    }

    var hasSaveFrame = typeof comps[0].saveFrameToPng === "function";
    ctx.log("saveFrameToPng is " + (hasSaveFrame ? "available" : "NOT available") +
        " in After Effects " + app.version + ".");

    if (!hasSaveFrame) {
        return {
            pass: false,
            learned: "CompItem.saveFrameToPng does not exist in After Effects " + app.version +
                ". Previews would have to go through the render queue, which is far slower than a second, " +
                "so either the minimum version rises or the Content preview is redesigned.",
            detail: { aeVersion: app.version, saveFrameToPng: false }
        };
    }

    var runs = [];
    var howMany = Math.min(5, comps.length);
    var i, comp, t, file, started, ms, ok;

    for (i = 0; i < howMany; i++) {
        comp = comps[i];
        t = comp.duration > 0 ? comp.duration / 2 : 0;
        file = new File(folder.fsName + "/preview-" + i + ".png");
        if (file.exists) {
            file.remove();
        }

        started = new Date().getTime();
        ok = true;
        var err = "";
        try {
            /* saveFrameToPng does not block. It returns a deferred object
               and the PNG appears on disk some time later - measured at
               under 1.5s for a simple comp, and nothing at all if you look
               straight away. So wait for the file rather than trusting the
               call to have finished. */
            comp.saveFrameToPng(t, file);
        } catch (e) {
            ok = false;
            err = String(e.message || e);
        }
        if (ok) {
            if (!waitForFile(file, BUDGET_MS + GRACE_MS)) {
                err = "no PNG after " + (BUDGET_MS + GRACE_MS) + "ms";
            }
        }
        ms = new Date().getTime() - started;

        /* A File object does not refresh on its own. */
        file = new File(file.fsName);

        runs.push({
            comp: comp.name,
            size: comp.width + "x" + comp.height,
            layers: comp.numLayers,
            atSeconds: PG.round(t, 2),
            ms: ms,
            wrote: ok && file.exists,
            bytes: file.exists ? file.length : 0,
            error: err
        });

        ctx.log(comp.name + " (" + comp.width + "x" + comp.height + ", " + comp.numLayers +
            " layers): " + ms + "ms, " + (file.exists ? file.length + " bytes" : "no file") +
            (err ? " - " + err : ""));
    }

    var wrote = 0;
    var slowest = 0;
    var total = 0;
    for (i = 0; i < runs.length; i++) {
        if (runs[i].wrote && runs[i].bytes > 0) {
            wrote++;
        }
        if (runs[i].ms > slowest) {
            slowest = runs[i].ms;
        }
        total += runs[i].ms;
    }
    var average = runs.length ? Math.round(total / runs.length) : 0;

    var allWrote = wrote === runs.length;
    var quickEnough = slowest <= BUDGET_MS;

    ctx.log("wrote " + wrote + " of " + runs.length + " PNGs; average " + average +
        "ms, slowest " + slowest + "ms against a " + BUDGET_MS + "ms budget.");
    ctx.log("PNGs are in " + folder.fsName + " - open one to check it looks right.");

    if (allWrote && !quickEnough) {
        ctx.log("Stills work but are slower than a second, so the time control in Content needs to debounce rather than preview every frame.");
    }

    return {
        pass: allWrote && quickEnough,
        learned: allWrote
            ? (quickEnough
                ? wrote + " PNGs written, slowest " + slowest + "ms including the wait. saveFrameToPng is asynchronous - " +
                  "it returns at once and the file lands later - so the preview must poll for the file, but a live time control is realistic."
                : wrote + " PNGs written but the slowest took " + slowest + "ms, over the one-second budget. " +
                  "saveFrameToPng is asynchronous, so the preview must wait for the file, debounce the time control, and show a wait on heavy comps.")
            : "Only " + wrote + " of " + runs.length + " frames appeared within " +
              (BUDGET_MS + GRACE_MS) + "ms. If none appeared at all, check 'Allow Scripts to Write Files " +
              "and Access Network' in Preferences > Scripting & Expressions.",
        detail: {
            budgetMs: BUDGET_MS,
            asynchronous: true,
            averageMs: average,
            slowestMs: slowest,
            folder: folder.fsName,
            runs: runs
        }
    };

    /* Poll for the file and for its size to settle, so a half-written PNG
       is not mistaken for a finished one. */
    function waitForFile(file, timeoutMs) {
        var waited = 0;
        var lastSize = -1;
        var stableFor = 0;
        var f;
        while (waited < timeoutMs) {
            f = new File(file.fsName);
            if (f.exists && f.length > 0) {
                if (f.length === lastSize) {
                    stableFor += POLL_MS;
                    if (stableFor >= 100) {
                        return true;
                    }
                } else {
                    stableFor = 0;
                    lastSize = f.length;
                }
            }
            $.sleep(POLL_MS);
            waited += POLL_MS;
        }
        f = new File(file.fsName);
        return f.exists && f.length > 0;
    }
});
