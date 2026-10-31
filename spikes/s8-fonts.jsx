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
    var families = 0;
    var api = null;

    /* --- 1. can we list them at all? --- */
    if (app.fonts && app.fonts.allFonts) {
        api = "app.fonts.allFonts";
        try {
            /* allFonts is a list of FAMILIES, and each family is itself a
               list of its styles - allFonts[0][0].postScriptName. Reading
               allFonts[i].postScriptName gives undefined, which is quietly
               useless rather than an error. */
            var all = app.fonts.allFonts;
            var i, j, family, f;
            for (i = 0; i < all.length; i++) {
                family = all[i];
                if (family && typeof family.length === "number" && family.length > 0) {
                    for (j = 0; j < family.length; j++) {
                        f = family[j];
                        listed.push({
                            postScriptName: String(f.postScriptName),
                            family: String(f.familyName),
                            style: String(f.styleName),
                            substitute: f.isSubstitute === true
                        });
                    }
                } else if (family && family.postScriptName) {
                    listed.push({
                        postScriptName: String(family.postScriptName),
                        family: String(family.familyName),
                        style: String(family.styleName),
                        substitute: family.isSubstitute === true
                    });
                }
            }
            families = all.length;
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

    checks.push({ name: "enumerate installed fonts", ok: true, detail: listed.length + " styles in " + families + " families via " + api });
    ctx.log("listed " + listed.length + " font styles across " + families + " families via " + api + ".");

    /* A name that reads "undefined" means the shape of the list changed
       again; that must fail rather than quietly pick a useless font. */
    var named = 0;
    var z;
    for (z = 0; z < listed.length; z++) {
        if (listed[z].postScriptName && listed[z].postScriptName !== "undefined") {
            named++;
        }
    }
    checks.push({
        name: "every listed font has a real PostScript name",
        ok: named === listed.length && named > 0,
        detail: named + " of " + listed.length + " named"
    });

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

        var before = String(doc.font);
        doc.font = target.postScriptName;
        prop.setValue(doc);

        var readBack = String(prop.value.font);
        var took = readBack === target.postScriptName;

        /* A font whose glyphs do not cover the text is refused and the
           layer keeps what it had. Say which happened. */
        checks.push({
            name: "apply an installed font and read it back",
            ok: took,
            detail: took
                ? "set and read back '" + readBack + "'"
                : "set '" + target.postScriptName + "' but the layer kept '" + readBack +
                  "' (was '" + before + "') - After Effects refused it, most likely glyph coverage"
        });
        ctx.log("applied '" + target.postScriptName + "' (" + target.family + "): read back '" + readBack + "'" +
            (took ? "." : " - REFUSED."));

        /* --- 4. is a missing font detected? ---
           Setting a name that does not exist does NOT fail, and the layer
           ends up with a fontLocation pointing at a real file, so neither
           the name nor the location tells you anything.

           The lookup does answer it, in two different ways depending on
           whether the project has ever referenced that family:
             never referenced  -> no match at all (length 0)
             referenced, gone  -> one match with isSubstitute true
           Either means "not installed". Checking only isSubstitute misses
           the first case, which is the common one. */
        var detected = false;
        var how = "";
        var missingFamily = "PolyglotNoSuchFont";

        try {
            var fake = app.fonts.getFontsByFamilyNameAndStyleName(missingFamily, "Regular");
            var real = app.fonts.getFontsByFamilyNameAndStyleName(target.family, target.style);

            var fakeNoMatch = !(fake && fake.length);
            var fakeIsSub = !!(fake && fake.length && fake[0].isSubstitute === true);
            var fakeMissing = fakeNoMatch || fakeIsSub;

            var realFound = !!(real && real.length);
            var realIsSub = !!(real && real.length && real[0].isSubstitute === true);
            var realPresent = realFound && !realIsSub;

            /* It only counts if it tells the two apart. */
            detected = fakeMissing && realPresent;
            how = "a missing family " +
                (fakeNoMatch ? "returns no match" : "returns isSubstitute=" + fakeIsSub) +
                "; an installed one returns " +
                (realFound ? "a match with isSubstitute=" + realIsSub : "no match");

            ctx.log("  raw: missing '" + missingFamily + "' -> " +
                (fake && fake.length
                    ? "len " + fake.length + ", postScriptName '" + String(fake[0].postScriptName) +
                      "', isSubstitute " + String(fake[0].isSubstitute)
                    : "no match"));
            ctx.log("  raw: installed '" + target.family + "' / '" + target.style + "' -> " +
                (real && real.length
                    ? "len " + real.length + ", postScriptName '" + String(real[0].postScriptName) +
                      "', isSubstitute " + String(real[0].isSubstitute)
                    : "NO MATCH - the family/style pair did not resolve, so this proves nothing"));
        } catch (e2) {
            detected = false;
            how = "getFontsByFamilyNameAndStyleName threw: " + String(e2.message || e2);
        }

        checks.push({
            name: "a missing font is detected",
            ok: detected,
            detail: how
        });
        ctx.log("missing font check: " + (detected ? "detected - " : "NOT detected - ") + how);

        /* And what does applying a missing name actually do? Worth recording,
           because it is the behaviour Organise has to protect the user from. */
        try {
            var d2 = prop.value;
            d2.font = missingFamily + "-Regular";
            prop.setValue(d2);
            ctx.log("applying a missing name is accepted silently: font reads '" +
                String(prop.value.font) + "', fontLocation '" + String(prop.value.fontLocation) + "'.");

            /* Now that the project references it, the lookup should switch
               from "no match" to a substitute. Check that second route. */
            var afterUse = app.fonts.getFontsByFamilyNameAndStyleName(missingFamily, "Regular");
            var secondRoute = !!(afterUse && afterUse.length && afterUse[0].isSubstitute === true);
            checks.push({
                name: "a font that went missing after being used is detected",
                ok: secondRoute,
                detail: afterUse && afterUse.length
                    ? "lookup now returns isSubstitute=" + String(afterUse[0].isSubstitute)
                    : "lookup still returns no match"
            });
            ctx.log("once referenced, the same family looks up as " +
                (secondRoute ? "a substitute - detectable." : "still nothing."));
        } catch (e3) {
            ctx.log("applying a missing name threw: " + String(e3.message || e3));
        }
    });

    PG.undoOnce().ok;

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
            ? listed.length + " font styles in " + families + " families can be listed via " + api +
              ", a font can be applied and read back, and a missing font is detected - either as no match at all, " +
              "or, once the project has referenced it, as isSubstitute. Organise's font picker can be built as designed."
            : "Failed: " + failed.join("; ") + ".",
        detail: {
            aeVersion: app.version,
            api: api,
            listedCount: listed.length,
            familyCount: families,
            sampleOfList: listed.slice(0, 25),
            checks: checks
        }
    };


    function pickInteresting(list) {
        /* Wide Latin coverage first. "Noto Sans" as a prefix matches
           Noto Sans Adlam, whose glyphs do not cover ordinary text - After
           Effects then refuses the font and silently reverts to the
           default, which looks exactly like a broken API. */
        var wanted = ["Arial", "Helvetica", "Verdana", "Noto Sans Regular"];
        var i, j;
        for (i = 0; i < wanted.length; i++) {
            for (j = 0; j < list.length; j++) {
                if (list[j].postScriptName === "undefined") {
                    continue;
                }
                if (list[j].family.indexOf(wanted[i]) === 0 || list[j].postScriptName.indexOf(wanted[i]) === 0) {
                    return list[j];
                }
            }
        }
        for (j = 0; j < list.length; j++) {
            if (list[j].postScriptName !== "undefined") {
                return list[j];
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

});
