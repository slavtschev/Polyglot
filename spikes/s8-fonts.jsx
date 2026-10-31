/*
    Spike 8  -  Fonts: which are installed, and can a text layer use a
                given one?

    Pass if: the list matches the system, the font is applied, and a
    missing font is detected.

    Organise offers "one default font, plus a font per market that needs
    one (installed fonts only)". That whole screen depends on being able
    to enumerate installed fonts from script, which older versions of
    After Effects cannot do - so this is the spike most likely to fail at
    the 2023 floor.
*/

PG.add(8, "Fonts: enumerate installed fonts and apply one", function (ctx) {

    var checks = [];
    var listed = [];
    var api = null;

    /* --- 1. can we list them at all? --- */
    if (app.fonts && app.fonts.allFonts) {
        api = "app.fonts.allFonts";
        try {
            var all = app.fonts.allFonts;
            var i, f;
            for (i = 0; i < all.length; i++) {
                f = all[i];
                listed.push({
                    postScriptName: String(f.postScriptName),
                    family: String(f.familyName),
                    style: String(f.styleName)
                });
            }
        } catch (e) {
            checks.push({ name: "enumerate fonts", ok: false, detail: String(e.message || e) });
        }
    }

    if (listed.length === 0) {
        checks.push({
            name: "enumerate installed fonts",
            ok: false,
            detail: "no scriptable font list in After Effects " + app.version +
                (app.fonts ? " (app.fonts exists but allFonts is empty or unreadable)" : " (app.fonts does not exist)")
        });
        ctx.log("No font list from script in After Effects " + app.version + ".");
        ctx.log("app.fonts arrived in After Effects 24.0. At a 2023 floor, Organise cannot offer a list of installed fonts.");
        ctx.log("Options: raise the minimum to 24.0 for the font picker, let the user type a PostScript name and verify it by applying it, or drop per-market fonts.");
        return {
            pass: false,
            learned: "No scriptable list of installed fonts in After Effects " + app.version +
                ". app.fonts arrived in 24.0, so at a 2023 floor Organise's font picker cannot be built as designed. " +
                "The fallback that does work at 2023 is to apply a typed PostScript name and read it back to see whether it took.",
            detail: { aeVersion: app.version, api: api, listed: 0, checks: checks }
        };
    }

    checks.push({ name: "enumerate installed fonts", ok: true, detail: listed.length + " fonts via " + api });
    ctx.log("listed " + listed.length + " installed fonts via " + api + ".");

    /* --- 2. does the list match the system? --- */
    var system = systemFontCount(ctx);
    if (system.counted !== null) {
        /* Not an exact match: After Effects lists one entry per style and
           the system folders hold files, some with several styles each.
           A gross mismatch is what matters. */
        var ratio = listed.length / Math.max(1, system.counted);
        checks.push({
            name: "list is the same order of magnitude as the system's",
            ok: ratio > 0.2 && ratio < 20,
            detail: listed.length + " from After Effects, " + system.counted + " font files on disk"
        });
        ctx.log("the system has " + system.counted + " font files in " + system.folders + " folder(s); After Effects lists " + listed.length + " styles.");
    } else {
        ctx.log("could not count system fonts to compare against: " + system.why);
    }

    /* --- 3. can a text layer actually use one? --- */
    var target = pickInteresting(listed);
    PG.undo("Polyglot spike 8: apply a font", function () {
        var comp = app.project.items.addComp("SpikeEight_font", 1280, 720, 1, 2, 25);
        var layer = comp.layers.addText("Аа Aa");
        var prop = layer.property("Source Text");
        var doc = prop.value;

        doc.font = target.postScriptName;
        prop.setValue(doc);

        var readBack = String(prop.value.font);
        checks.push({
            name: "apply an installed font and read it back",
            ok: readBack === target.postScriptName,
            detail: "set '" + target.postScriptName + "', read '" + readBack + "'"
        });
        ctx.log("applied '" + target.postScriptName + "' (" + target.family + "): read back '" + readBack + "'.");

        /* --- 4. is a missing font detected? --- */
        var missingName = "PolyglotNoSuchFont-Regular";
        var detected = false;
        var how = "";
        var docBefore = String(prop.value.font);
        try {
            var d2 = prop.value;
            d2.font = missingName;
            prop.setValue(d2);
            var after = String(prop.value.font);
            if (after !== missingName) {
                detected = true;
                how = "After Effects refused it and kept '" + after + "'";
            } else {
                /* It took the name. Is it reported as missing? */
                if (comp.layer(1).property("Source Text").value.fontLocation === undefined) {
                    detected = false;
                    how = "the name was accepted and there is no way to tell it is missing";
                } else {
                    var loc = String(prop.value.fontLocation);
                    detected = (loc === "" || loc === "undefined" || loc === "null");
                    how = "fontLocation is '" + loc + "'";
                }
            }
        } catch (e2) {
            detected = true;
            how = "setting it threw: " + String(e2.message || e2);
        }

        checks.push({
            name: "a missing font is detected",
            ok: detected,
            detail: how
        });
        ctx.log("missing font '" + missingName + "': " + (detected ? "detected - " : "NOT detected - ") + how);
        ctx.log("(the font before the missing-font attempt was '" + docBefore + "')");
    });

    undoOnce();

    var failed = [];
    var k;
    for (k = 0; k < checks.length; k++) {
        if (!checks[k].ok) {
            failed.push(checks[k].name + " (" + checks[k].detail + ")");
        }
    }

    return {
        pass: failed.length === 0,
        learned: failed.length === 0
            ? listed.length + " installed fonts can be listed via " + api +
              ", a font can be applied and read back, and a missing font is detected. Organise's font picker can be built as designed."
            : "Failed: " + failed.join("; ") + ".",
        detail: {
            aeVersion: app.version,
            api: api,
            listedCount: listed.length,
            sampleOfList: listed.slice(0, 25),
            checks: checks
        }
    };


    function pickInteresting(list) {
        /* Prefer something with wide coverage, so the Cyrillic in the test
           string actually renders; otherwise take anything. */
        var wanted = ["NotoSans", "Noto Sans", "Arial", "Helvetica", "Verdana"];
        var i, j;
        for (i = 0; i < wanted.length; i++) {
            for (j = 0; j < list.length; j++) {
                if (list[j].family.indexOf(wanted[i]) === 0 || list[j].postScriptName.indexOf(wanted[i]) === 0) {
                    return list[j];
                }
            }
        }
        return list[0];
    }

    function systemFontCount(ctx) {
        var folders = ["/System/Library/Fonts", "/Library/Fonts", "~/Library/Fonts"];
        var total = 0;
        var used = 0;
        var i, f, files;
        for (i = 0; i < folders.length; i++) {
            f = new Folder(folders[i]);
            if (!f.exists) {
                continue;
            }
            try {
                files = f.getFiles(fontFile);
                total += files.length;
                used++;
            } catch (e) {
                /* unreadable folder; skip it */
            }
        }
        if (used === 0) {
            return { counted: null, why: "no readable font folders", folders: 0 };
        }
        return { counted: total, folders: used, why: "" };
    }

    function fontFile(f) {
        if (f instanceof Folder) {
            return false;
        }
        var n = String(f.name).toLowerCase();
        return n.length > 4 &&
            (endsWith(n, ".otf") || endsWith(n, ".ttf") || endsWith(n, ".ttc") || endsWith(n, ".dfont"));
    }

    function endsWith(s, suffix) {
        return s.lastIndexOf(suffix) === s.length - suffix.length;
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
