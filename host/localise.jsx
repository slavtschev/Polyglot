/*
    localise.jsx  -  Setup step 5.

    BUILD-BRIEF.md: "Choose markets. Show 'Will create N comps' before
    anything is made. Create the comps; precomps holding a connected layer
    are copied per market."

    That last clause is the whole technique, and Spike 1 proved it: copy
    the output comp, then copy each precomp whose tree holds a connected
    layer and point the copy at the copy, depth first. A precomp with
    nothing connected inside it is left shared - copying it would double
    the project for no reason.

    Naming, from the brief: <comp>_<MARKET>, under
    Localised/<MARKET>/Output/<the same path the output had>. The precomp
    copies go to Localised/<MARKET>/Precomps, so a market folder is read
    the same way as the project itself: what you deliver, and what feeds
    it, are not in one heap.

    One market per call. Spike 3a: an undo group cannot span calls, so
    this cannot be both live and one-undo. It is live, and reverting is
    removeLocalised, which is one undo group of its own.

    ES3 only.
*/

/* What exists, asked of the project rather than of the store. Content,
   Check and Export all used to walk the stored market list, which says
   what was asked for, not what is there: a market whose comps had been
   deleted by hand still had rows to fill in and comps to render. */
var PGLocalised = {};

(function () {

    var ROOT = "Localised";
    var OUTPUT = "Output";
    var PRECOMPS = "Precomps";
    var MAX_DEPTH = 12;

    function withPath(path) {
        return path ? "/" + path : "";
    }

    /* ---------- what is connected, and where ---------- */

    function connectedNames() {
        var data = PGStore.read();
        var names = {};
        var i;
        for (i = 0; i < data.variables.length; i++) {
            names[data.variables[i].name] = true;
        }
        return names;
    }

    function holdsConnectedLayer(comp, names, depth, seen) {
        if (depth > MAX_DEPTH) {
            return false;
        }
        var i, layer, mark;
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            mark = PGMarks.parse(layer.comment);
            if (mark && names[mark]) {
                return true;
            }
            if (layer.source && layer.source instanceof CompItem && !seen[layer.source.id]) {
                seen[layer.source.id] = true;
                if (holdsConnectedLayer(layer.source, names, depth + 1, seen)) {
                    return true;
                }
            }
        }
        return false;
    }

    function outputComps() {
        var data = PGStore.read();
        var out = [];
        var i, item;
        for (i = 0; i < data.outputs.length; i++) {
            item = itemById(data.outputs[i].id);
            if (item && item instanceof CompItem) {
                out.push(item);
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

    /* ---------- the plan, shown before anything is made ---------- */

    PGHost.register("localisePlan", function (args) {
        var markets = (args && args.markets) ? args.markets : [];
        var outputs = outputComps();

        if (outputs.length === 0) {
            return PGHost.fail("No output comps have been chosen yet. Go back to Outputs and pick them.");
        }

        var names = connectedNames();
        var precomps = 0;
        var i, j, counted, index, already, toMake, fresh;

        counted = {};
        for (i = 0; i < outputs.length; i++) {
            precomps += countCopiedPrecomps(outputs[i], names, 0, {}, counted);
        }

        /* Localising a market again makes only the comps it is missing,
           so the plan counts what is missing. It used to count markets x
           outputs, which promised 25 comps where it would make 7. */
        index = compIndex();
        already = 0;
        toMake = 0;
        fresh = 0;
        for (i = 0; i < markets.length; i++) {
            for (j = 0; j < outputs.length; j++) {
                if (PGHas(index, outputs[j].name + "_" + markets[i])) {
                    already++;
                } else {
                    toMake++;
                }
            }
            /* a market with none of its comps needs its precomps too */
            if (!marketHasAny(index, outputs, markets[i])) {
                fresh++;
            }
        }

        return PGHost.ok({
            markets: markets.length,
            outputs: outputs.length,
            comps: toMake,
            already: already,
            precompsPerMarket: precomps,
            /* only markets with nothing yet need their precomps copied */
            precomps: fresh * precomps,
            totalItems: toMake + (fresh * precomps),
            outputNames: nameList(outputs)
        });
    });

    /* Precomps that will be copied: the ones holding a connected layer.
       Counted once per market even when two outputs share them, because
       the copy is shared within a market too. */
    function countCopiedPrecomps(comp, names, depth, seen, counted) {
        if (depth > MAX_DEPTH) {
            return 0;
        }
        var n = 0;
        var i, layer;
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (!layer.source || !(layer.source instanceof CompItem)) {
                continue;
            }
            if (seen[layer.source.id]) {
                continue;
            }
            seen[layer.source.id] = true;

            if (holdsConnectedLayer(layer.source, names, 0, {})) {
                if (!counted[layer.source.id]) {
                    counted[layer.source.id] = true;
                    n++;
                }
                n += countCopiedPrecomps(layer.source, names, depth + 1, seen, counted);
            }
        }
        return n;
    }

    function marketHasAny(index, outputs, market) {
        var i;
        for (i = 0; i < outputs.length; i++) {
            if (PGHas(index, outputs[i].name + "_" + market)) {
                return true;
            }
        }
        return false;
    }

    function nameList(items) {
        var out = [];
        var i;
        for (i = 0; i < items.length; i++) {
            out.push(items[i].name);
        }
        return out;
    }

    /* ---------- one market ---------- */

    PGHost.register("localiseMarket", function (args) {
        var market = args ? String(args.market) : "";
        if (!/^[A-Za-z0-9_-]{1,12}$/.test(market)) {
            return PGHost.fail("'" + market + "' is not a market code Polyglot can use in a comp name.");
        }

        var outputs = outputComps();
        if (outputs.length === 0) {
            return PGHost.fail("No output comps have been chosen yet.");
        }

        var names = connectedNames();

        return PGHost.undoGroup("Polyglot: localise " + market, function () {
            var made = { comps: [], precomps: [] };
            var copiesOfPrecomp = {};          /* one copy per precomp, per market */
            var i, output, copy, folder;

            var marketFolder = ensureFolder(ROOT + "/" + market);

            /* The comps you deliver and the comps that feed them are two
               different things, and a market folder holding both mixed
               together is a folder nobody can read. So each market gets
               the same shape the project itself is asked for in Organise:
               Output for the deliverables, in whatever sub-folders they
               had, and Precomps for the copies made to feed them. */
            var folders = {
                market: market,
                precompsAt: ROOT + "/" + market + "/" + PRECOMPS,
                precomps: null                  /* made on first copy only */
            };

            for (i = 0; i < outputs.length; i++) {
                output = outputs[i];

                if (findComp(output.name + "_" + market)) {
                    continue;                   /* already localised */
                }

                copy = output.duplicate();
                copy.name = output.name + "_" + market;
                folder = ensureFolder(ROOT + "/" + market + "/" + OUTPUT + withPath(pathOf(output)));
                copy.parentFolder = folder;
                made.comps.push(copy.name);

                relink(copy, market, names, copiesOfPrecomp, made, folders, 0);
            }

            PGStore.update(function (d) {
                if (!contains(d.markets, market)) {
                    d.markets.push(market);
                }
            });

            return PGHost.ok({
                market: market,
                comps: made.comps,
                precomps: made.precomps,
                created: made.comps.length + made.precomps.length
            });
        });
    });

    /* Depth first: a precomp holding a connected layer is copied and the
       copy is pointed at, so no two markets share one. A precomp with
       nothing connected inside is left alone and stays shared. */
    function relink(comp, market, names, copies, made, folders, depth) {
        if (depth > MAX_DEPTH) {
            throw new Error("Precomps are nested more than " + MAX_DEPTH + " deep.");
        }
        var i, layer, source, copy;

        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (!layer.source || !(layer.source instanceof CompItem)) {
                continue;
            }
            source = layer.source;

            if (!holdsConnectedLayer(source, names, 0, {})) {
                continue;                       /* nothing of ours inside */
            }

            if (copies[source.id]) {
                layer.replaceSource(copies[source.id], false);
                continue;
            }

            copy = source.duplicate();
            copy.name = source.name + "_" + market;
            copy.parentFolder = precompsFolder(folders);
            copies[source.id] = copy;
            made.precomps.push(copy.name);

            layer.replaceSource(copy, false);
            relink(copy, market, names, copies, made, folders, depth + 1);
        }
    }

    /* Made the first time a precomp is actually copied, so a market
       whose outputs have no precomps of ours is not given an empty
       folder to wonder about. */
    function precompsFolder(folders) {
        if (!folders.precomps) {
            folders.precomps = ensureFolder(folders.precompsAt);
        }
        return folders.precomps;
    }

    /* ---------- folders ---------- */

    /* "Localised/SE/Digital" - made if it is not there, found if it is. */
    function ensureFolder(path) {
        var parts = String(path).split("/");
        var parent = app.project.rootFolder;
        var i, name, found;

        for (i = 0; i < parts.length; i++) {
            name = parts[i];
            if (!name.length) {
                continue;
            }
            found = childFolder(parent, name);
            if (!found) {
                found = app.project.items.addFolder(name);
                found.parentFolder = parent;
            }
            parent = found;
        }
        return parent;
    }

    function childFolder(parent, name) {
        var i, item;
        for (i = 1; i <= parent.numItems; i++) {
            item = parent.item(i);
            if (item instanceof FolderItem && item.name === name) {
                return item;
            }
        }
        return null;
    }

    /* Where an output sits, so the market copy can sit in the same shape.
       The project root and the Output folder itself are not repeated. */
    function pathOf(item) {
        var parts = [];
        var folder = item.parentFolder;
        while (folder && folder !== app.project.rootFolder) {
            parts.unshift(folder.name);
            folder = folder.parentFolder;
        }
        if (parts.length && parts[0] === "Output") {
            parts.shift();
        }
        return parts.join("/");
    }

    function findComp(name) {
        var proj = app.project;
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i) instanceof CompItem && proj.item(i).name === name) {
                return proj.item(i);
            }
        }
        return null;
    }

    /* Every comp by name, in one walk. Asking findComp for each market x
       output is that walk per question, and app.project.item(i) crosses
       into After Effects every time: 20 markets x 10 outputs on a large
       project is 200 walks on every Refresh. */
    function compIndex() {
        var proj = app.project;
        var index = {};
        var i, item;
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (item instanceof CompItem) {
                index[item.name] = item;
            }
        }
        return index;
    }

    function contains(list, v) {
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i] === v) {
                return true;
            }
        }
        return false;
    }

    /* ---------- what exists now ---------- */

    /* A market's comps, counted. The store says which markets were asked
       for; only the project says which of them are still there. */
    function census(data, outputs, index) {
        var rows = [];
        var i, j, present, cells, name;

        for (i = 0; i < data.markets.length; i++) {
            cells = [];
            present = 0;
            for (j = 0; j < outputs.length; j++) {
                name = outputs[j].name + "_" + data.markets[i];
                if (PGHas(index, name)) {
                    cells.push(true);
                    present++;
                } else {
                    cells.push(false);
                }
            }
            rows.push({
                market: data.markets[i],
                cells: cells,
                present: present,
                of: outputs.length,
                /* "gone" is not the same as "never made": the market is
                   still in the store, so its text is still here. */
                state: present === 0 ? "gone" : (present === outputs.length ? "ok" : "partial")
            });
        }
        return rows;
    }

    /* The codes that have at least one comp. This is what Content, Check
       and Export are allowed to work on. */
    PGLocalised.markets = function () {
        var data = PGStore.read();
        var rows = census(data, outputComps(), compIndex());
        var live = [];
        var i;
        for (i = 0; i < rows.length; i++) {
            if (rows[i].present > 0) {
                live.push(rows[i].market);
            }
        }
        return live;
    };

    PGHost.register("localisedState", function () {
        var data = PGStore.read();
        var outputs = outputComps();
        var rows = census(data, outputs, compIndex());
        var live = [];
        var gone = [];
        var i;

        for (i = 0; i < rows.length; i++) {
            if (rows[i].present > 0) {
                live.push(rows[i].market);
            } else {
                gone.push(rows[i].market);
            }
        }

        return PGHost.ok({
            /* what the project has, which is what the rest of the panel
               may act on */
            markets: live,
            /* what was asked for, which is what Localise should still
               show ticked so it can be made again */
            chosen: data.markets,
            gone: gone,
            outputs: nameList(outputs),
            rows: rows,
            complete: rows.length > 0 && allComplete(rows)
        });

        function allComplete(list) {
            var k;
            for (k = 0; k < list.length; k++) {
                if (list[k].present !== list[k].of) {
                    return false;
                }
            }
            return true;
        }
    });

    /* Dropping a market Polyglot no longer has comps for. The comps are
       already gone - this only stops the panel claiming otherwise. The
       text is deliberately kept: someone was paid to write it, and the
       market can be localised again. */
    PGHost.register("forgetMarkets", function (args) {
        var wanted = (args && args.markets) ? args.markets : [];
        var index = compIndex();
        var outputs = outputComps();
        var refused = [];
        var forgot = [];
        var i, j, name, found;

        for (i = 0; i < wanted.length; i++) {
            found = false;
            for (j = 0; j < outputs.length; j++) {
                name = outputs[j].name + "_" + wanted[i];
                if (PGHas(index, name)) {
                    found = true;
                }
            }
            if (found) {
                refused.push(wanted[i]);
            } else {
                forgot.push(wanted[i]);
            }
        }

        if (refused.length) {
            return PGHost.fail(refused.join(", ") + " still " +
                (refused.length === 1 ? "has comps" : "have comps") +
                " in the project. Use Remove to delete them.");
        }

        return PGHost.undoGroup("Polyglot: forget a market", function () {
            PGStore.update(function (d) {
                var kept = [];
                var k;
                for (k = 0; k < d.markets.length; k++) {
                    if (!contains(forgot, d.markets[k])) {
                        kept.push(d.markets[k]);
                    }
                }
                d.markets = kept;
            });
            return PGHost.ok({ markets: forgot });
        });
    });

    /* ---------- markets a project adds for itself ---------- */

    PGHost.register("getCustomMarkets", function () {
        var data = PGStore.read();
        return PGHost.ok({ markets: data.customMarkets || [] });
    });

    PGHost.register("addCustomMarket", function (args) {
        var code = args ? String(args.code) : "";
        var name = args ? String(args.name) : "";

        /* The same rule localiseMarket enforces, because this code is
           going into a comp name. */
        if (!/^[A-Za-z0-9_-]{1,12}$/.test(code)) {
            return PGHost.fail("'" + code + "' is not a market code Polyglot can use in a comp name.");
        }
        if (!name.length) {
            return PGHost.fail("A market needs a name as well as a code.");
        }

        var data = PGStore.read();
        var existing = data.customMarkets || [];
        var i;
        for (i = 0; i < existing.length; i++) {
            if (String(existing[i].code).toLowerCase() === code.toLowerCase()) {
                return PGHost.fail(existing[i].code + " is already a market in this project.");
            }
        }

        return PGHost.undoGroup("Polyglot: add the market " + code, function () {
            var after = PGStore.update(function (d) {
                if (!d.customMarkets) {
                    d.customMarkets = [];
                }
                d.customMarkets.push({ code: code, name: name });
            });
            return PGHost.ok({ markets: after.customMarkets });
        });
    });

    PGHost.register("forgetCustomMarket", function (args) {
        var code = args ? String(args.code) : "";
        var data = PGStore.read();

        if (contains(data.markets, code)) {
            return PGHost.fail(code + " has been localised. Remove its comps first.");
        }

        return PGHost.undoGroup("Polyglot: forget the market " + code, function () {
            var after = PGStore.update(function (d) {
                var kept = [];
                var i;
                var list = d.customMarkets || [];
                for (i = 0; i < list.length; i++) {
                    if (list[i].code !== code) {
                        kept.push(list[i]);
                    }
                }
                d.customMarkets = kept;
            });
            return PGHost.ok({ markets: after.customMarkets });
        });
    });

    /* ---------- undoing it, which is a Polyglot action ---------- */

    PGHost.register("removeLocalised", function (args) {
        var only = (args && args.markets) ? args.markets : null;
        var data = PGStore.read();
        var markets = only || data.markets;

        return PGHost.undoGroup("Polyglot: remove the localised comps", function () {
            var removed = 0;
            var i, folder;

            for (i = 0; i < markets.length; i++) {
                folder = folderAt(ROOT + "/" + markets[i]);
                if (folder) {
                    removed += countInside(folder);
                    folder.remove();
                }
            }

            /* an empty Localised folder is not worth keeping */
            var root = folderAt(ROOT);
            if (root && root.numItems === 0) {
                root.remove();
            }

            PGStore.update(function (d) {
                var kept = [];
                var k;
                for (k = 0; k < d.markets.length; k++) {
                    if (!contains(markets, d.markets[k])) {
                        kept.push(d.markets[k]);
                    }
                }
                d.markets = kept;

                /* The designed sizes belonged to comps that no longer
                   exist. Leaving them would hand a stale size to the next
                   localise, which rebuilds those comps from the source. */
                var key, comp;
                if (!d.designed) {
                    d.designed = {};
                }
                for (key in d.designed) {
                    if (!d.designed.hasOwnProperty(key)) {
                        continue;
                    }
                    comp = key.split("\u0000")[0];
                    for (k = 0; k < markets.length; k++) {
                        if (endsWith(comp, "_" + markets[k])) {
                            delete d.designed[key];
                            break;
                        }
                    }
                }
            });

            return PGHost.ok({ removed: removed, markets: markets });
        });
    });

    function endsWith(text, tail) {
        return String(text).length >= String(tail).length &&
            String(text).substring(String(text).length - String(tail).length) === String(tail);
    }

    function folderAt(path) {
        var parts = String(path).split("/");
        var parent = app.project.rootFolder;
        var i, found;
        for (i = 0; i < parts.length; i++) {
            found = childFolder(parent, parts[i]);
            if (!found) {
                return null;
            }
            parent = found;
        }
        return parent;
    }

    function countInside(folder) {
        var n = 0;
        var i, item;
        for (i = 1; i <= folder.numItems; i++) {
            item = folder.item(i);
            n++;
            if (item instanceof FolderItem) {
                n += countInside(item);
            }
        }
        return n;
    }
}());
