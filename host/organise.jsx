/*
    organise.jsx  -  Setup step 1.

    Two checks and the fonts, as BUILD-BRIEF.md describes them:
      "Two checks (items inside folders, clear comp names). A suggested
       folder structure, shown only as a suggestion. Fonts: one default
       font, plus a font per market that needs one (installed fonts only).
       Fonts are not a variable."

    The checks only report. Nothing here changes the project except setting
    a font, and that goes in an undo group.

    ES3 only.
*/

(function () {

    /* Names After Effects gives a comp when nobody has named it, plus the
       other ways a comp ends up unnamed in practice. */
    function looksUnnamed(name) {
        var n = String(name);
        if (/^Comp\s*\d*$/i.test(n)) {
            return true;
        }
        if (/^Untitled\s*\d*$/i.test(n)) {
            return true;
        }
        if (/^(comp|composition)$/i.test(n)) {
            return true;
        }
        if (/^\d+$/.test(n)) {
            return true;
        }
        return false;
    }

    PGHost.register("organiseChecks", function () {
        var proj = app.project;
        if (!proj) {
            return PGHost.fail("No project is open in After Effects.");
        }

        var topLevel = [];
        var unnamed = [];
        var i, it;

        for (i = 1; i <= proj.numItems; i++) {
            it = proj.item(i);

            /* parentFolder is the project root for anything not in a folder.
               The root is itself an item, so compare by name. */
            if (it.parentFolder === proj.rootFolder) {
                topLevel.push({ name: it.name, kind: kindOf(it) });
            }
            if (it instanceof CompItem && looksUnnamed(it.name)) {
                unnamed.push(it.name);
            }
        }

        return PGHost.ok({
            inFolders: {
                /* A project whose items all sit in folders passes. Folders
                   at the top level are the structure, not loose items. */
                passed: countLoose(topLevel) === 0,
                loose: countLoose(topLevel),
                items: firstFew(looseNames(topLevel), 6)
            },
            clearNames: {
                passed: unnamed.length === 0,
                count: unnamed.length,
                items: firstFew(unnamed, 6)
            }
        });

        function kindOf(item) {
            if (item instanceof CompItem) {
                return "comp";
            }
            if (item instanceof FolderItem) {
                return "folder";
            }
            return "footage";
        }

        function looseNames(list) {
            var out = [];
            var j;
            for (j = 0; j < list.length; j++) {
                if (list[j].kind !== "folder") {
                    out.push(list[j].name);
                }
            }
            return out;
        }

        function countLoose(list) {
            return looseNames(list).length;
        }

        function firstFew(list, n) {
            var out = [];
            var j;
            for (j = 0; j < list.length && j < n; j++) {
                out.push(list[j]);
            }
            return out;
        }
    });


    /* Installed fonts, as families.

       Spike 8: app.fonts.allFonts is a list of FAMILIES, each holding its
       styles. Reading allFonts[i].postScriptName gives undefined with no
       error, which is why this walks both levels. app.fonts arrived in
       After Effects 24.0; below that there is no list, and the panel has to
       say so rather than show an empty one. */
    PGHost.register("installedFonts", function () {
        if (!app.fonts || !app.fonts.allFonts) {
            return PGHost.ok({
                available: false,
                /* the list is gone, but a name can still be typed and
                   checked - see probePostScript */
                byName: true,
                why: "After Effects " + app.version + " cannot list installed fonts from a script. " +
                    "That arrived in After Effects 24.0.",
                families: []
            });
        }

        var all = app.fonts.allFonts;
        var seen = {};
        var families = [];
        var i, j, family, font, name;

        for (i = 0; i < all.length; i++) {
            family = all[i];
            if (!family) {
                continue;
            }
            if (typeof family.length === "number" && family.length > 0) {
                for (j = 0; j < family.length; j++) {
                    font = family[j];
                    name = font ? String(font.familyName) : "undefined";
                    if (name && name !== "undefined" && !PGHas(seen, name)) {
                        seen[name] = true;
                        families.push({
                            family: name,
                            postScriptName: String(font.postScriptName),
                            style: String(font.styleName)
                        });
                    }
                }
            }
        }

        families.sort(byFamily);
        return PGHost.ok({ available: true, why: "", families: families });

        function byFamily(a, b) {
            if (a.family === b.family) {
                return 0;
            }
            return a.family < b.family ? -1 : 1;
        }
    });


    /* Is a family actually installed?

       Spike 8: a family the project has never referenced comes back as no
       match at all; one it has referenced but which is gone comes back with
       isSubstitute true. Either means it is not there. Applying a missing
       name is otherwise accepted in silence, with a fontLocation pointing
       at a real file, so neither the name nor the location can be trusted. */
    PGHost.register("fontInstalled", function (args) {
        var family = args && args.family ? String(args.family) : "";
        var style = (args && args.style) ? String(args.style) : "Regular";

        if (!family) {
            return PGHost.fail("Polyglot was not told which font to look for.");
        }
        if (!app.fonts || typeof app.fonts.getFontsByFamilyNameAndStyleName !== "function") {
            return PGHost.ok({ known: false, installed: null, why: "This version of After Effects cannot check a font." });
        }

        var found = app.fonts.getFontsByFamilyNameAndStyleName(family, style);
        if (!found || found.length === 0) {
            return PGHost.ok({ known: true, installed: false, why: "Not installed on this computer." });
        }
        if (found[0].isSubstitute === true) {
            return PGHost.ok({ known: true, installed: false, why: "Missing: After Effects is standing in another font." });
        }
        return PGHost.ok({
            known: true,
            installed: true,
            why: "",
            postScriptName: String(found[0].postScriptName),
            location: String(found[0].location)
        });
    });


    /* The fonts Polyglot has been told to use. */
    PGHost.register("fontSettings", function () {
        var data = PGStore.read();
        return PGHost.ok({
            defaultFont: data.defaultFont,
            marketFonts: data.marketFonts,
            /* so the font step can offer this project's own markets and
               not only the ones Polyglot ships names for */
            markets: data.markets || []
        });
    });

    /* A font is stored as its family, which is what a person reads, and
       its PostScript name, which is what After Effects wants:
       TextDocument.font refuses a family name, and anything with a space
       in it fails with "contains invalid character 32". */
    /* Before After Effects 24.0 there is no app.fonts: no list, and no
       way to look a family up. A name can still be offered to After
       Effects to see whether it will take it at all.

       Measured in After Effects 26.0, and the limit matters:

           ArialMT          accepted
           Arial            accepted
           Helvetica Neue   throws, "Contains invalid character 32"
           NoSuchFontXYZ    ACCEPTED, and reads back unchanged

       So this says whether the name is *usable*, never whether the font
       is installed: After Effects stores a name it has never heard of
       without complaint and substitutes a face when it draws. Without
       app.fonts nothing can check installation, and the panel must not
       pretend otherwise.

       The comp and the layer are made and removed inside the caller's
       undo group, so the project is left exactly as it was. */
    function probeUsable(name) {
        var comp = null;
        var wanted = String(name);
        try {
            comp = app.project.items.addComp("Polyglot font probe", 16, 16, 1, 1, 25);
            var probe = comp.layers.addText("A");
            var prop = probe.property("Source Text");
            var doc = prop.value;
            doc.font = wanted;
            prop.setValue(doc);
            var got = String(prop.value.font);
            return {
                tried: true,
                accepted: got === wanted,
                got: got
            };
        } catch (e) {
            /* A name After Effects cannot use throws rather than
               substituting - a family name with a space in it, for one.
               That is an answer, not a failure. */
            return { tried: true, accepted: false, why: String(e.message || e) };
        } finally {
            if (comp) {
                try {
                    comp.remove();
                } catch (e2) {
                    /* nothing more to do */
                }
            }
        }
    }

    function postScriptFor(family) {
        if (!app.fonts || typeof app.fonts.getFontsByFamilyNameAndStyleName !== "function") {
            return null;
        }
        var styles = ["Regular", "Book", "Roman", "Medium"];
        var i, found;
        for (i = 0; i < styles.length; i++) {
            found = app.fonts.getFontsByFamilyNameAndStyleName(family, styles[i]);
            if (found && found.length && found[0].isSubstitute !== true) {
                return String(found[0].postScriptName);
            }
        }
        return null;
    }

    /* Which font to store, from whichever the panel could offer: a
       family picked off the list, or - where there is no list - a
       PostScript name typed by hand and checked by trying it.

       Returns {ps, label} or {error}. */
    function resolveChoice(family, postScriptName) {
        if (hasFontList()) {
            if (!family) {
                return { error: "Polyglot was not told which font to use." };
            }
            var ps = postScriptFor(family);
            if (!ps) {
                return { error: "'" + family + "' is not installed on this computer." };
            }
            return { ps: ps, label: family };
        }

        /* no list: the name is the PostScript name, and the only way to
           check it is to use it */
        if (!postScriptName) {
            return { error: "This version of After Effects cannot list fonts, so Polyglot needs the font's PostScript name." };
        }
        var tried = probeUsable(postScriptName);
        if (!tried.accepted) {
            return {
                error: "After Effects will not take '" + postScriptName + "' as a font name. " +
                    "It wants the PostScript name, which has no spaces in it - Arial's is ArialMT."
            };
        }
        return { ps: String(postScriptName), label: String(postScriptName) };
    }

    function hasFontList() {
        return !!(app.fonts && app.fonts.allFonts);
    }

    /* Sending no font at all clears the setting, here and for a market.
       With no default font Polyglot writes the words and leaves every
       layer in the face the designer gave it, which is a real answer for
       a project whose type is already right. */
    PGHost.register("setDefaultFont", function (args) {
        var family = args && args.family ? String(args.family) : null;
        var typed = (args && args.postScriptName) ? String(args.postScriptName) : null;
        var clearing = !family && !typed;

        return PGHost.undoGroup("Polyglot: set the default font", function () {
            var choice = clearing ? null : resolveChoice(family, typed);
            if (choice && choice.error) {
                return PGHost.fail(choice.error);
            }
            var data = PGStore.update(function (d) {
                if (choice) {
                    d.defaultFont = choice.label;
                    d.defaultFontPS = choice.ps;
                } else {
                    d.defaultFont = null;
                    d.defaultFontPS = null;
                }
            });
            return PGHost.ok({
                defaultFont: data.defaultFont,
                postScriptName: choice ? choice.ps : null
            });
        });
    });

    PGHost.register("setMarketFont", function (args) {
        var market = args && args.market ? String(args.market) : null;
        var family = (args && args.family) ? String(args.family) : null;
        if (!market) {
            return PGHost.fail("Polyglot was not told which market this font is for.");
        }
        var typed = (args && args.postScriptName) ? String(args.postScriptName) : null;
        var clearing = !family && !typed;

        return PGHost.undoGroup("Polyglot: set a market font", function () {
            var choice = clearing ? null : resolveChoice(family, typed);
            if (choice && choice.error) {
                return PGHost.fail(choice.error);
            }
            var data = PGStore.update(function (d) {
                if (!d.marketFontsPS) {
                    d.marketFontsPS = {};
                }
                if (choice) {
                    d.marketFonts[market] = choice.label;
                    d.marketFontsPS[market] = choice.ps;
                } else {
                    delete d.marketFonts[market];
                    delete d.marketFontsPS[market];
                }
            });
            return PGHost.ok({ marketFonts: data.marketFonts });
        });
    });

    /* What Polyglot has written into this project, counted, so a
       person can see whether the panel is reading this project or
       remembering another one. */
    PGHost.register("storedData", function () {
        var data = PGStore.read();
        var held = PGStore.foreign();
        var content = data.content || {};
        var markets = [];
        var entries = 0;
        var files = 0;
        var key, inner, name;

        for (key in content) {
            if (PGHas(content, key)) {
                markets.push(key);
                inner = content[key];
                for (name in inner) {
                    if (PGHas(inner, name)) {
                        entries++;
                        if (inner[name].file) {
                            files++;
                        }
                    }
                }
            }
        }

        return PGHost.ok({
            project: app.project && app.project.file ? app.project.file.name : "an unsaved project",
            /* data that was read out of this project but names comps
               that are not in it */
            foreign: held ? {
                variables: held.variables.length,
                outputs: held.outputs.length,
                comps: namesOf(held.outputs),
                markets: marketsIn(held.content || {})
            } : null,
            variables: data.variables.length,
            outputs: data.outputs.length,
            markets: markets.sort(),
            entries: entries,
            files: files,
            options: countOptions(data.options || {}),
            live: PGLocalised.markets(),
            items: storedItems(data)
        });
    });

    /* The same things one by one, so a person can forget one of them.
       Each is {kind, key, label, detail}; kind and key are what
       forgetStored takes back.

       How comps are named is not here: Polyglot finds a market's comps
       by that name, so forgetting it alone would lose every one of
       them. It goes with "Forget everything". */
    function storedItems(data) {
        var out = [];
        var content = data.content || {};
        var live = PGLocalised.markets();
        var marks = PGMarks.countAll();
        var i, key, inner, name, n, readers;

        function add(kind, key, label, detail) {
            out.push({ kind: kind, key: key, label: label, detail: detail });
        }

        for (i = 0; i < data.variables.length; i++) {
            name = data.variables[i].name;
            n = PGGet(marks, name) || 0;
            add("variable", name, name, data.variables[i].type +
                (n ? ", on " + plural(n, "layer") : ""));
        }
        for (i = 0; i < data.outputs.length; i++) {
            add("output", String(data.outputs[i].name), String(data.outputs[i].name), "");
        }
        for (key in content) {
            if (PGHas(content, key)) {
                n = 0;
                inner = content[key];
                for (name in inner) {
                    if (PGHas(inner, name)) {
                        n++;
                    }
                }
                if (n) {
                    readers = readersOf(content, key);
                    add("content", key, key, plural(n, "field") +
                        (readers.length ? ", read by " + readers.join(", ") : ""));
                }
            }
        }
        if (data.defaultFont) {
            add("font", "", "Default font", String(data.defaultFont));
        }
        for (key in data.marketFonts) {
            if (PGHas(data.marketFonts, key)) {
                add("font", key, key, String(data.marketFonts[key]));
            }
        }
        for (key in data.options) {
            if (PGHas(data.options, key) && data.options[key].length) {
                add("files", key, key, plural(data.options[key].length, "file"));
            }
        }
        for (i = 0; i < data.presets.length; i++) {
            add("preset", String(data.presets[i].name), String(data.presets[i].name), "");
        }
        for (i = 0; i < data.customMarkets.length; i++) {
            if (!holds(live, data.customMarkets[i].code)) {
                add("market", data.customMarkets[i].code, data.customMarkets[i].code,
                    String(data.customMarkets[i].name || ""));
            }
        }
        n = 0;
        for (key in data.accepted) {
            if (PGHas(data.accepted, key)) {
                n++;
            }
        }
        if (n) {
            add("accepted", "", "Items accepted in Check", String(n));
        }
        return out;
    }

    function plural(n, what) {
        return n + " " + what + (n === 1 ? "" : "s");
    }

    function holds(list, v) {
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i] === v) {
                return true;
            }
        }
        return false;
    }

    /* The markets that read this one's words ("= DE"). */
    function readersOf(content, market) {
        var out = [];
        var m, name;
        for (m in content) {
            if (PGHas(content, m) && m !== market) {
                for (name in content[m]) {
                    if (PGHas(content[m], name) && content[m][name].from === market) {
                        out.push(m);
                        break;
                    }
                }
            }
        }
        return out;
    }

    /* Some of it, chosen. One undo step, and as with everything here
       it forgets rather than deletes: comps, layers, their marks and
       files on disk are not touched. */
    PGHost.register("forgetStored", function (args) {
        var items = (args && args.items) ? args.items : [];
        if (!items.length) {
            return PGHost.fail("Nothing is chosen to forget.");
        }
        return PGHost.undoGroup("Polyglot: forget " + plural(items.length, "stored item"), function () {
            var n = 0;
            PGStore.update(function (d) {
                var i;
                for (i = 0; i < items.length; i++) {
                    if (forgetOne(d, String(items[i].kind), String(items[i].key))) {
                        n++;
                    }
                }
            });
            return PGHost.ok({ forgotten: n });
        });
    });

    function forgetOne(d, kind, key) {
        var m, k;
        if (kind === "variable") {
            for (m in d.content) {
                if (PGHas(d.content, m)) {
                    drop(d.content[m], key);
                    drop(d.accepted, m + "/" + key);
                }
            }
            drop(d.settings, key);
            drop(d.options, key);
            return without(d, "variables", "name", key);
        }
        if (kind === "output") {
            drop(d.compPresets, key);
            return without(d, "outputs", "name", key);
        }
        if (kind === "content") {
            for (k in d.accepted) {
                if (PGHas(d.accepted, k) && k.indexOf(key + "/") === 0) {
                    delete d.accepted[k];
                }
            }
            return drop(d.content, key);
        }
        if (kind === "font") {
            if (key === "") {
                d.defaultFont = null;
                d.defaultFontPS = null;
                return true;
            }
            drop(d.marketFontsPS, key);
            return drop(d.marketFonts, key);
        }
        if (kind === "files") {
            return drop(d.options, key);
        }
        if (kind === "preset") {
            dropValue(d.folderPresets, key);
            dropValue(d.compPresets, key);
            return without(d, "presets", "name", key);
        }
        if (kind === "market") {
            return without(d, "customMarkets", "code", key);
        }
        if (kind === "accepted") {
            d.accepted = {};
            return true;
        }
        return false;
    }

    function drop(map, key) {
        if (!map || !PGHas(map, key)) {
            return false;
        }
        delete map[key];
        return true;
    }

    function dropValue(map, value) {
        var k;
        for (k in map) {
            if (PGHas(map, k) && map[k] === value) {
                delete map[k];
            }
        }
    }

    function without(d, list, field, value) {
        var kept = [];
        var i;
        for (i = 0; i < d[list].length; i++) {
            if (String(d[list][i][field]) !== value) {
                kept.push(d[list][i]);
            }
        }
        var gone = kept.length < d[list].length;
        d[list] = kept;
        return gone;
    }

    function namesOf(outputs) {
        var out = [];
        var i;
        for (i = 0; i < outputs.length && i < 4; i++) {
            out.push(outputs[i].name);
        }
        return out;
    }

    function marketsIn(content) {
        var out = [];
        var key;
        for (key in content) {
            if (PGHas(content, key)) {
                out.push(key);
            }
        }
        return out.sort();
    }

    function countOptions(options) {
        var n = 0;
        var key;
        for (key in options) {
            if (PGHas(options, key)) {
                n += options[key].length;
            }
        }
        return n;
    }

    /* Everything Polyglot knows about this project, thrown away. The
       comps and the files are left exactly where they are: this
       forgets, it does not delete. */
    /* The held-back data is this project's after all. */
    PGHost.register("claimStoredData", function () {
        return PGHost.undoGroup("Polyglot: keep the stored data", function () {
            try {
                PGStore.claim();
            } catch (e) {
                return PGHost.fail(e.message);
            }
            return PGHost.ok({ claimed: true });
        });
    });

    /* Only the other project's data: anything set up here stays. */
    PGHost.register("forgetForeign", function () {
        return PGHost.undoGroup("Polyglot: forget another project's data", function () {
            PGStore.dropForeign();
            return PGHost.ok({ forgotten: true });
        });
    });

    PGHost.register("forgetEverything", function () {
        return PGHost.undoGroup("Polyglot: forget everything stored", function () {
            PGStore.write(PGStore.blank());
            return PGHost.ok({ forgotten: true });
        });
    });
}());
