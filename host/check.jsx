/*
    check.jsx  -  the Check tab.

    Only exceptions: missing content, text scaled below 70%, footage
    enlarged above 120%. Group by issue or by market. Passed checks
    (fonts, files, comp names) listed below, shown above if there is a
    problem. BUILD-BRIEF.md also asks for text outside the frame. That is
    not checked yet, so nothing in the panel says it is.

    Content, Export and the number on the Check tab count the same
    items, from here (PGCheck), so no two places disagree.

    Only exceptions is the rule, and it decides the whole shape: this
    returns what needs a person, in the order the board lists it -
    missing content first, then text that does not fit, then footage
    enlarged too far - and separately the handful of things that passed,
    which sit quietly underneath unless one of them has failed.

    Nothing is measured here. The scale a text write came out at was
    recorded when it was written, because recomputing it would mean
    measuring the project again for a number already known.

    Accepting an item hides it until the content changes, so what is
    accepted is stored against the text it was accepted for.

    ES3 only.
*/

var PGCheck = {};

(function () {

    var TEXT_FLOOR = 70;        /* below this, a person should look */
    var FOOTAGE_CEILING = 120;  /* above this, enlargement shows */

    /* Everything that needs a person, in these markets. With `full` each
       item also gets the comps it is in, which means looking through
       every layer and is only worth it where they are shown. */
    PGCheck.items = function (data, live, full) {
        var content = data.content || {};
        var accepted = data.accepted || {};

        var missing = [];
        var scaled = [];
        var enlarged = [];

        var i, j, market, v, cell, resolved, key, marketComps;

        for (i = 0; i < live.length; i++) {
            market = live[i];
            /* Every item gets the comps it is about, so Open comp has
               something to open: only the scaled ones knew a comp
               before, and on the rest the button did nothing. Not the
               market's comps, though - the ones this variable is
               actually in, or the button opens a comp the person was
               not asking about. */
            marketComps = full ? compsByVariable(PGLocalised.compsOf(market)) : {};

            for (j = 0; j < data.variables.length; j++) {
                v = data.variables[j];
                cell = (content[market] && content[market][v.name]) ? content[market][v.name] : null;
                key = market + "/" + v.name;

                if (v.type === "Text") {
                    resolved = resolveText(content, market, v.name, 0);

                    if (!resolved.text) {
                        push(missing, {
                            market: market, variable: v.name, type: v.type,
                            issue: "missing",
                            says: "Text is missing. The master's is used.",
                            comps: PGGet(marketComps, v.name) || [],
                            against: ""
                        }, accepted, key, "");
                        continue;
                    }

                    /* the lowest scale across this market's comps */
                    var worst = lowestFit(cell);
                    if (worst && worst.percent < TEXT_FLOOR) {
                        push(scaled, {
                            market: market, variable: v.name, type: v.type,
                            issue: "scaled",
                            says: "Scaled to " + Math.round(worst.percent) + "%.",
                            percent: worst.percent,
                            worstComp: worst.comp,
                            comps: PGGet(marketComps, v.name) || [],
                            fit: cell.fit || {},
                            text: resolved.text,
                            from: resolved.from,
                            against: resolved.text
                        }, accepted, key, resolved.text);
                    }
                } else {
                    /* no pre-comp chosen is the master's, on purpose */
                    if (v.type === "Pre-comp" && !cell) {
                        continue;
                    }
                    if (v.type === "Pre-comp" && PGPrecomps.cell(content, market, v.name).gone) {
                        push(missing, {
                            market: market, variable: v.name, type: v.type,
                            issue: "missing-comp",
                            says: "Pre-comp is missing. " + cell.name + " was deleted.",
                            file: cell.name,
                            comps: full ? PGLocalised.compsOf(market) : [],
                            against: cell.name
                        }, accepted, key, cell.name);
                        continue;
                    }
                    if (v.type === "Footage" && (!cell || !cell.file)) {
                        push(missing, {
                            market: market, variable: v.name, type: v.type,
                            issue: "missing-file",
                            says: "File is missing. The master's is used.",
                            comps: PGGet(marketComps, v.name) || [],
                            against: ""
                        }, accepted, key, "");
                        continue;
                    }

                    /* the other way from text: the figure that needs a
                       person is the largest, recorded when the file
                       was placed */
                    var most = highestScale(cell);
                    if (most && most.percent > FOOTAGE_CEILING) {
                        push(enlarged, {
                            market: market, variable: v.name, type: v.type,
                            issue: "enlarged",
                            says: "Enlarged to " + Math.round(most.percent) + "%.",
                            percent: most.percent,
                            worstComp: most.comp,
                            comps: PGGet(marketComps, v.name) || [],
                            fit: cell.scale || {},
                            file: String(cell.file || cell.name),
                            against: String(cell.file || cell.name)
                        }, accepted, key, String(cell.file || cell.name));
                    }
                }
            }
        }

        return missing.concat(scaled).concat(enlarged);

        function push(list, item, accepted, key, against) {
            /* An item accepted against this exact content stays accepted;
               change the text and it comes back. */
            item.accepted = accepted[key] !== undefined && accepted[key] === against;
            item.key = key;
            list.push(item);
        }
    };

    /* How many of them nobody has accepted: the number on the tab. */
    PGCheck.open = function (items) {
        var n = 0, k;
        for (k = 0; k < items.length; k++) {
            if (!items[k].accepted) {
                n++;
            }
        }
        return n;
    };

    PGHost.register("checkItems", function () {
        var data = PGStore.read();
        /* The markets with comps, not the markets asked for: there is
           nothing to check in a market whose comps are gone. */
        var live = PGLocalised.markets();
        var items = PGCheck.items(data, live, true);
        var frames = {};
        var i;
        for (i = 0; i < live.length; i++) {
            frames[live[i]] = PGLocalised.framesOf(live[i], data);
        }

        return PGHost.ok({
            items: items,
            markets: live.length,
            masterText: masterTexts(data),
            /* the comps themselves, each beside its master, for the
               panel to ask pictures of */
            frames: frames,
            passed: passedChecks(data),
            thresholds: { text: TEXT_FLOOR, footage: FOOTAGE_CEILING }
        });
    });

    PGHost.register("flagged", function () {
        return PGHost.ok({ flagged: PGCheck.open(PGCheck.items(PGStore.read(), PGLocalised.markets(), false)) });
    });

    function highestScale(cell) {
        var scales = (cell && cell.scale) ? cell.scale : {};
        var most = null;
        var comp;
        for (comp in scales) {
            if (PGHas(scales, comp) && (most === null || scales[comp] > most.percent)) {
                most = { percent: scales[comp], comp: comp };
            }
        }
        return most;
    }

    /* What each text variable says in the master, read off the comps:
       the master is the customer's own work, never stored. */
    function masterTexts(data) {
        var out = {};
        var i, j, comp, layers;
        for (i = 0; i < data.variables.length; i++) {
            if (data.variables[i].type !== "Text") {
                continue;
            }
            out[data.variables[i].name] = "";
            for (j = 0; j < data.outputs.length; j++) {
                comp = itemById(data.outputs[j].id);
                if (!comp || !(comp instanceof CompItem)) {
                    continue;
                }
                layers = marked(comp, data.variables[i].name);
                if (layers.length && layers[0] instanceof TextLayer) {
                    try {
                        out[data.variables[i].name] = String(layers[0].property("Source Text").value.text);
                    } catch (e) {
                        out[data.variables[i].name] = "";
                    }
                    break;
                }
            }
        }
        return out;
    }

    function itemById(id) {
        var proj = app.project;
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i).id === id) {
                return proj.item(i);
            }
        }
        return null;
    }

    /* For one market's comps: which of them each variable is in, by
       the mark on a layer, counting layers inside precomps as being in
       the comp that uses them - that is the comp a person wants to
       look at, not the precomp three levels down. */
    function compsByVariable(names) {
        var out = {};
        var i, comp;
        for (i = 0; i < names.length; i++) {
            comp = compNamed(names[i]);
            if (comp) {
                collect(comp, comp.name, 0, {}, out);
            }
        }
        return out;

        function collect(c, rootName, depth, seen, into) {
            if (depth > 12) {
                return;
            }
            var j, layer, mark;
            for (j = 1; j <= c.numLayers; j++) {
                layer = c.layer(j);
                mark = PGMarks.parse(layer.comment);
                if (mark) {
                    if (!PGHas(into, mark)) {
                        into[mark] = [];
                    }
                    if (!has(into[mark], rootName)) {
                        into[mark].push(rootName);
                    }
                }
                if (layer.source && layer.source instanceof CompItem && !seen[layer.source.id]) {
                    seen[layer.source.id] = true;
                    collect(layer.source, rootName, depth + 1, seen, into);
                }
            }
        }

        function has(list, value) {
            var k;
            for (k = 0; k < list.length; k++) {
                if (list[k] === value) {
                    return true;
                }
            }
            return false;
        }
    }

    /* The comp that holds the marked layer itself, which may be a
       precomp some way down. The shallowest one wins, so a layer used
       at the top level is not chased into a precomp that also has
       one. */
    function compWithLayer(comp, name) {
        var queue = [comp];
        var seen = {};
        var at = 0;
        var c, i, layer;

        while (at < queue.length) {
            c = queue[at];
            at++;
            for (i = 1; i <= c.numLayers; i++) {
                layer = c.layer(i);
                if (PGMarks.parse(layer.comment) === name) {
                    return { comp: c, layer: layer };
                }
            }
            for (i = 1; i <= c.numLayers; i++) {
                layer = c.layer(i);
                if (layer.source && layer.source instanceof CompItem && !seen[layer.source.id]) {
                    seen[layer.source.id] = true;
                    queue.push(layer.source);
                }
            }
        }
        return null;
    }

    function compNamed(name) {
        var proj = app.project;
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i) instanceof CompItem && proj.item(i).name === name) {
                return proj.item(i);
            }
        }
        return null;
    }

    function marked(comp, name) {
        var found = [];
        var seen = {};
        (function walk(c, depth) {
            if (depth > 12) {
                return;
            }
            var i, layer;
            for (i = 1; i <= c.numLayers; i++) {
                layer = c.layer(i);
                if (PGMarks.parse(layer.comment) === name) {
                    found.push(layer);
                }
                if (layer.source && layer.source instanceof CompItem && !seen[layer.source.id]) {
                    seen[layer.source.id] = true;
                    walk(layer.source, depth + 1);
                }
            }
        }(comp, 0));
        return found;
    }

    function lowestFit(cell) {
        if (!cell || !cell.fit) {
            return null;
        }
        var worst = null;
        var comp;
        for (comp in cell.fit) {
            if (!cell.fit.hasOwnProperty(comp)) {
                continue;
            }
            if (!worst || cell.fit[comp] < worst.percent) {
                worst = { comp: comp, percent: cell.fit[comp] };
            }
        }
        return worst;
    }

    function resolveText(content, market, name, depth) {
        if (depth > 8) {
            return { text: "", from: null };
        }
        var cell = (content[market] && content[market][name]) ? content[market][name] : null;
        if (!cell) {
            return { text: "", from: null };
        }
        if (cell.from) {
            var next = resolveText(content, cell.from, name, depth + 1);
            return { text: next.text, from: cell.from };
        }
        return { text: cell.text || "", from: null };
    }

    /* The quiet ones. Fonts, files and comp names: shown underneath
       unless one has failed, in which case the panel lifts it. */
    function passedChecks(data) {
        var out = [];

        /* fonts */
        var families = [];
        var m;
        if (data.defaultFont) {
            families.push(data.defaultFont);
        }
        for (m in data.marketFonts) {
            if (data.marketFonts.hasOwnProperty(m)) {
                families.push(data.marketFonts[m]);
            }
        }
        var missingFonts = [];
        var i;
        for (i = 0; i < families.length; i++) {
            if (!installed(families[i])) {
                missingFonts.push(families[i]);
            }
        }
        out.push({
            name: "Fonts",
            passed: missingFonts.length === 0,
            says: missingFonts.length === 0
                ? (families.length ? "All installed" : "None chosen")
                : missingFonts.join(", ") + " missing"
        });

        /* comp names */
        var seen = {};
        var duplicates = [];
        var proj = app.project;
        var item;
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (!(item instanceof CompItem)) {
                continue;
            }
            if (PGHas(seen, item.name)) {
                duplicates.push(item.name);
            }
            seen[item.name] = true;
        }
        out.push({
            name: "Comp names",
            passed: duplicates.length === 0,
            says: duplicates.length === 0 ? "No duplicates" : duplicates.length + " duplicated"
        });

        /* footage files still on disk */
        var missingFiles = [];
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            /* footageMissing is the one After Effects sets itself when a
               file it imported is no longer where it was. */
            if (item instanceof FootageItem && item.footageMissing) {
                missingFiles.push(item.name);
            }
        }
        out.push({
            name: "Files",
            passed: missingFiles.length === 0,
            says: missingFiles.length === 0 ? "All found" : missingFiles.length + " missing"
        });

        return out;
    }

    function installed(family) {
        if (!family) {
            return true;
        }
        if (!app.fonts || typeof app.fonts.getFontsByFamilyNameAndStyleName !== "function") {
            return true;        /* cannot tell on this version; do not cry wolf */
        }
        var found = app.fonts.getFontsByFamilyNameAndStyleName(String(family), "Regular");
        return !!(found && found.length && found[0].isSubstitute !== true);
    }

    /* Accept hides an item until the content it was accepted against
       changes. So the content is what is stored, not a flag. */
    PGHost.register("acceptCheckItem", function (args) {
        var key = args ? String(args.key) : "";
        var against = (args && typeof args.against === "string") ? args.against : "";
        var undo = args && args.undo === true;

        if (!key) {
            return PGHost.fail("Polyglot was not told which item to accept.");
        }

        return PGHost.undoGroup(undo ? "Polyglot: unaccept an item" : "Polyglot: accept an item", function () {
            var after = PGStore.update(function (d) {
                if (!d.accepted) {
                    d.accepted = {};
                }
                if (undo) {
                    delete d.accepted[key];
                } else {
                    d.accepted[key] = against;
                }
            });
            return PGHost.ok({ accepted: after.accepted });
        });
    });

    /* Open the comp a problem is in, so the person can look at it. */
    PGHost.register("openComp", function (args) {
        var name = args ? String(args.comp) : "";
        var variable = (args && args.variable) ? String(args.variable) : null;
        var comp = compNamed(name);
        var picked = 0;
        var inside = null;
        var holder, layers, i;

        if (!comp) {
            return PGHost.fail("Polyglot could not find the comp '" + name + "'.");
        }

        comp.openInViewer();

        /* The comp a person means is the one the layer is actually in.
           When the marked layer sits inside a precomp, the output comp
           opens first - for context, behind - and the precomp opens in
           front of it, where the layer can be selected. Opening the
           output comp alone left them looking for a layer that is not
           in it. */
        if (variable) {
            holder = compWithLayer(comp, variable);
            if (holder && holder.comp !== comp) {
                inside = comp.name;
                comp = holder.comp;
                comp.openInViewer();
            }
            for (i = 1; i <= comp.numLayers; i++) {
                comp.layer(i).selected = false;
            }
            layers = marked(comp, variable);
            for (i = 0; i < layers.length; i++) {
                if (layers[i].containingComp === comp) {
                    layers[i].selected = true;
                    picked++;
                }
            }
        }

        return PGHost.ok({ comp: comp.name, inside: inside, selected: picked });
    });
}());
