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
        var how = PGName.scheme(PGStore.read());
        already = 0;
        toMake = 0;
        fresh = 0;
        for (i = 0; i < markets.length; i++) {
            for (j = 0; j < outputs.length; j++) {
                if (PGHas(index, PGName.nameFor(outputs[j].name, markets[i], how))) {
                    already++;
                } else {
                    toMake++;
                }
            }
            /* a market with none of its comps needs its precomps too */
            if (!marketHasAny(index, outputs, markets[i], how)) {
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

    function marketHasAny(index, outputs, market, how) {
        var i;
        for (i = 0; i < outputs.length; i++) {
            if (PGHas(index, PGName.nameFor(outputs[i].name, market, how))) {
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
        var how = PGName.scheme(PGStore.read());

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
                top: masterTop(outputs),        /* the master's own folder, not repeated */
                made: {}                        /* path -> folder, on first use */
            };

            for (i = 0; i < outputs.length; i++) {
                output = outputs[i];

                if (findComp(PGName.nameFor(output.name, market, how))) {
                    continue;                   /* already localised */
                }

                copy = output.duplicate();
                copy.name = PGName.nameFor(output.name, market, how);
                folder = ensureFolder(ROOT + "/" + market + "/" + OUTPUT +
                    withPath(pathOf(output, market, folders.top)));
                copy.parentFolder = folder;
                made.comps.push(copy.name);

                relink(copy, market, names, copiesOfPrecomp, made, folders, how, 0);
            }

            PGStore.update(function (d) {
                if (!contains(d.markets, market)) {
                    d.markets.push(market);
                }
                noteCopies(d, market, copiesOfPrecomp);
                /* Settle the scheme here, with the first market. Without
                   this, "a project with markets was made by the older
                   build, so its comps are suffixed" - which is what an
                   unset scheme means - would catch this project as soon
                   as it had one market, and name the second one the old
                   way. */
                if (!d.naming) {
                    d.naming = { place: how.place, strip: how.strip };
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

    function noteCopies(d, market, copies) {
        var mine = PGGet(d.copies, market) || {};
        var id;
        for (id in copies) {
            if (PGHas(copies, id)) {
                mine[id] = copies[id].id;
            }
        }
        d.copies[market] = mine;
    }

    PGLocalised.holdsConnected = function (comp) {
        return holdsConnectedLayer(comp, connectedNames(), 0, {});
    };

    /* The copy of this comp a market already has, or null. */
    PGLocalised.copyOf = function (market, comp, data) {
        var mine = PGGet(data.copies, market) || {};
        var known = PGHas(mine, String(comp.id)) ? itemById(mine[String(comp.id)]) : null;
        var proj = app.project;
        var i, item, where, name;
        if (known && known instanceof CompItem) {
            where = ancestorNames(known);
            if (where[0] === ROOT && where[1] === market) {
                return known;
            }
        }
        /* copied before copies were written down: by name */
        name = PGName.nameFor(comp.name, market, PGName.scheme(data));
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (item instanceof CompItem && item.name === name) {
                where = ancestorNames(item);
                if (where[0] === ROOT && where[1] === market && where[2] === PRECOMPS) {
                    return item;
                }
            }
        }
        return null;
    };

    /* What a market uses when it is given this comp: the comp itself
       when nothing in it is connected, and otherwise the market's own
       copy, since the words in it will be the market's. The copy made
       the last time is used again. */
    PGLocalised.copyFor = function (market, comp) {
        if (!PGLocalised.holdsConnected(comp)) {
            return { comp: comp, own: false, made: false };
        }
        var data = PGStore.read();
        var mine = PGGet(data.copies, market) || {};
        var known = PGLocalised.copyOf(market, comp, data);
        if (known) {
            return { comp: known, own: true, made: false };
        }

        var how = PGName.scheme(data);
        var copies = {};
        var made = { comps: [], precomps: [] };
        var folders = {
            market: market,
            precompsAt: ROOT + "/" + market + "/" + PRECOMPS,
            top: masterTop(outputComps()),
            made: {}
        };
        var id, item, copy;
        /* a precomp of it the market has already is shared, as it is
           between the market's own outputs */
        for (id in mine) {
            item = PGHas(mine, id) ? itemById(mine[id]) : null;
            if (item && item instanceof CompItem && ancestorNames(item)[1] === market) {
                copies[id] = item;
            }
        }
        copy = comp.duplicate();
        copy.name = PGName.nameFor(comp.name, market, how);
        copy.parentFolder = precompsFolder(folders, pathOf(comp, market, folders.top));
        copies[comp.id] = copy;
        relink(copy, market, connectedNames(), copies, made, folders, how, 0);
        PGStore.update(function (d) {
            noteCopies(d, market, copies);
        });
        return { comp: copy, own: true, made: true };
    };

    /* Give a market its own copy of every comp it shares that has come
       to hold a connected layer. Returns the copies put in. */
    PGLocalised.separate = function (market) {
        var names = PGLocalised.compsOf(market);
        var put = [];
        var seen = {};
        var i;
        for (i = 0; i < names.length; i++) {
            part(findComp(names[i]), 0);
        }
        return put;

        function part(comp, depth) {
            var k, layer, where, use;
            if (!comp || depth > MAX_DEPTH || PGHas(seen, String(comp.id))) {
                return;
            }
            seen[String(comp.id)] = true;
            for (k = 1; k <= comp.numLayers; k++) {
                layer = comp.layer(k);
                if (!layer.source || !(layer.source instanceof CompItem)) {
                    continue;
                }
                where = ancestorNames(layer.source);
                if (where[0] === ROOT && where[1] === market) {
                    part(layer.source, depth + 1);
                } else {
                    use = PGLocalised.copyFor(market, layer.source);
                    if (use.own) {
                        layer.replaceSource(use.comp, false);
                        put.push(use);
                    }
                }
            }
        }
    };

    /* The master's comp behind a market's: the output it was made from,
       the precomp it is a copy of, or itself when it is shared. */
    PGLocalised.masterOf = function (comp, market, data) {
        var how = PGName.scheme(data);
        var mine = PGGet(data.copies, market) || {};
        var proj = app.project;
        var i, id, item;
        for (i = 0; i < data.outputs.length; i++) {
            if (PGName.nameFor(data.outputs[i].name, market, how) === comp.name) {
                return data.outputs[i].id;
            }
        }
        for (id in mine) {
            if (PGHas(mine, id) && mine[id] === comp.id) {
                return Number(id);
            }
        }
        if (ancestorNames(comp)[0] !== ROOT) {
            return comp.id;
        }
        /* copied before copies were written down: by name */
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (item instanceof CompItem && item.id !== comp.id && ancestorNames(item)[0] !== ROOT &&
                    PGName.nameFor(item.name, market, how) === comp.name) {
                return item.id;
            }
        }
        return null;
    };

    /* Depth first: a precomp holding a connected layer is copied and the
       copy is pointed at, so no two markets share one. A precomp with
       nothing connected inside is left alone and stays shared. */
    function relink(comp, market, names, copies, made, folders, how, depth) {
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
            copy.name = PGName.nameFor(source.name, market, how);
            /* in the shape it had, as the outputs are: a market with
               forty precomp copies in one folder is a folder nobody
               reads twice */
            copy.parentFolder = precompsFolder(folders, pathOf(source, market, folders.top));
            copies[source.id] = copy;
            made.precomps.push(copy.name);

            layer.replaceSource(copy, false);
            relink(copy, market, names, copies, made, folders, how, depth + 1);
        }
    }

    /* Made the first time a precomp is actually copied, so a market
       whose outputs have no precomps of ours is not given an empty
       folder to wonder about - and one per sub-folder the precomps came
       from, so the copies sit the way the originals did. */
    function precompsFolder(folders, path) {
        var at = folders.precompsAt + withPath(path);
        if (!PGHas(folders.made, at)) {
            folders.made[at] = ensureFolder(at);
        }
        return folders.made[at];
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

    /* The folders an item sits under, outermost first. */
    function ancestorNames(item) {
        var parts = [];
        var folder = item.parentFolder;
        while (folder && folder !== app.project.rootFolder) {
            parts.unshift(folder.name);
            folder = folder.parentFolder;
        }
        return parts;
    }

    /* The folder the master's own comps live in, when they all live in
       one: often "EN", "Master" or the campaign's name. It is the
       master's marker, and it is what a market's folder replaces - so
       it has no business being copied inside one. Null when the outputs
       are spread across several top folders or sit at the root, because
       then there is nothing that means "the master". */
    function masterTop(outputs) {
        var top = null;
        var i, parts;
        for (i = 0; i < outputs.length; i++) {
            parts = ancestorNames(outputs[i]);
            if (!parts.length) {
                return null;
            }
            if (top === null) {
                top = parts[0];
            } else if (top !== parts[0]) {
                return null;
            }
        }
        return top;
    }

    function sameName(a, b) {
        return String(a).toLowerCase() === String(b).toLowerCase();
    }

    /* Where an item sits, so the market copy can sit in the same shape.
       The project root is not repeated, nor the Output or Precomps
       folder itself, nor the master's own top folder: a project whose
       comps live in EN was making Localised/SE/Output/EN, which reads
       as the wrong market inside the right one. A folder deeper down
       with that same name is the same marker, so it is renamed to the
       market rather than dropped. */
    function pathOf(item, market, top) {
        var parts = ancestorNames(item);
        var i;

        if (top && parts.length && parts[0] === top) {
            parts.shift();
        }
        if (parts.length && (parts[0] === OUTPUT || parts[0] === PRECOMPS)) {
            parts.shift();
        }
        if (top && market) {
            for (i = 0; i < parts.length; i++) {
                if (sameName(parts[i], top)) {
                    parts[i] = market;
                }
            }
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
        var how = PGName.scheme(data);
        var i, j, present, cells, name;

        for (i = 0; i < data.markets.length; i++) {
            cells = [];
            present = 0;
            for (j = 0; j < outputs.length; j++) {
                name = PGName.nameFor(outputs[j].name, data.markets[i], how);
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

    /* A market's comps, by name, in the order the outputs are listed.
       Check needs one to open, and building the name is not enough: an
       output comp that was never localised has no comp to open. */
    PGLocalised.compsOf = function (market) {
        var data = PGStore.read();
        var how = PGName.scheme(data);
        var index = compIndex();
        var outputs = outputComps();
        var out = [];
        var i, name;
        for (i = 0; i < outputs.length; i++) {
            name = PGName.nameFor(outputs[i].name, market, how);
            if (PGHas(index, name)) {
                out.push(name);
            }
        }
        return out;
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
        var how = PGName.scheme(PGStore.read());
        var refused = [];
        var forgot = [];
        var i, j, name, found;

        for (i = 0; i < wanted.length; i++) {
            found = false;
            for (j = 0; j < outputs.length; j++) {
                name = PGName.nameFor(outputs[j].name, wanted[i], how);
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

    /* ---------- what the comps are called ---------- */

    PGHost.register("namingSettings", function () {
        var data = PGStore.read();
        var how = PGName.scheme(data);
        var outputs = outputComps();
        var names = nameList(outputs);
        var market = data.markets.length ? data.markets[0] : "SE";
        var index = compIndex();
        var made = 0;
        var i, j;

        for (i = 0; i < data.markets.length; i++) {
            for (j = 0; j < outputs.length; j++) {
                if (PGHas(index, PGName.nameFor(outputs[j].name, data.markets[i], how))) {
                    made++;
                }
            }
        }

        return PGHost.ok({
            place: how.place,
            strip: how.strip,
            chosen: how.set,
            /* what a prefix would do to real comps, rather than to an
               example nobody has */
            preview: PGName.preview(names, market, how),
            market: market,
            outputs: names.length,
            /* the prefix every output already shares, if there is one */
            /* how many comps a change would rename */
            localised: made
        });
    });

    /* Changing the scheme renames the comps that are already made. It is
       not offered as a choice: the panel finds a localised comp by
       building its name, so comps left under the old scheme would read
       as missing, and the project would hold two schemes at once. */
    PGHost.register("setNaming", function (args) {
        var place = (args && args.place === "suffix") ? "suffix" : "prefix";
        var data = PGStore.read();
        /* Polyglot no longer offers to take a prefix off the master's
           names - "remove from the start" fitted too many names to be
           safe advice - but a project that was given one keeps it, or
           every comp it has made would want renaming. It is read and
           carried, never set. */
        var strip = (args && args.strip !== undefined && args.strip !== null)
            ? String(args.strip)
            : (PGName.scheme(data).strip || "");
        var was = PGName.scheme(data);
        var now = { place: place, strip: strip, set: true };

        if (was.place === now.place && was.strip === now.strip && was.set) {
            return PGHost.ok({ renamed: 0, place: place, strip: strip });
        }

        var outputs = outputComps();

        return PGHost.undoGroup("Polyglot: rename the localised comps", function () {
            var renames = {};
            var renamed = 0;
            var i, j, from, to, comp, folder;

            for (i = 0; i < data.markets.length; i++) {
                for (j = 0; j < outputs.length; j++) {
                    from = PGName.nameFor(outputs[j].name, data.markets[i], was);
                    to = PGName.nameFor(outputs[j].name, data.markets[i], now);
                    comp = findComp(from);
                    if (comp && from !== to) {
                        comp.name = to;
                        renames[from] = to;
                        renamed++;
                    }
                }

                /* The precomp copies, which are named the same way. They
                   are found in the market's own Precomps folder rather
                   than by guessing at names, because their base names
                   are whatever the designer called them. */
                folder = folderAt(ROOT + "/" + data.markets[i] + "/" + PRECOMPS);
                renamed += renameInside(folder, data.markets[i], was, now, renames);
            }

            PGStore.update(function (d) {
                d.naming = { place: place, strip: strip };
                rekey(d, renames);
            });

            return PGHost.ok({ renamed: renamed, place: place, strip: strip });
        });
    });

    /* A folder of precomp copies, renamed in place. Only comps whose
       name carries this market under the old scheme are touched. */
    function renameInside(folder, market, was, now, renames) {
        if (!folder) {
            return 0;
        }
        var n = 0;
        var i, item, base, to;

        for (i = 1; i <= folder.numItems; i++) {
            item = folder.item(i);
            if (item instanceof FolderItem) {
                n += renameInside(item, market, was, now, renames);
                continue;
            }
            if (!(item instanceof CompItem) || !PGName.carries(item.name, market, was)) {
                continue;
            }
            base = baseUnder(item.name, market, was);
            to = PGName.nameFor(base, market, now);
            if (to !== item.name) {
                renames[item.name] = to;
                item.name = to;
                n++;
            }
        }
        return n;
    }

    /* The name without this market's part. The strip is not put back:
       it was taken off when the copy was made, and the new scheme takes
       its own off again. */
    function baseUnder(name, market, how) {
        var text = String(name);
        var cut = market.length + PGName.separator.length;
        return how.place === "suffix"
            ? text.substring(0, text.length - cut)
            : text.substring(cut);
    }

    /* The store keys that are comp names: the designed size of a layer,
       keyed "<comp>\u0000<layer>", and the fit percentage per comp.
       Left behind, they would hand a rebuilt comp a stale size and leave
       Check reading percentages for comps that no longer exist. */
    function rekey(d, renames) {
        var moved = {};
        var key, comp, layer, at, market, variable, cell, fit, name;

        if (d.designed) {
            for (key in d.designed) {
                if (!d.designed.hasOwnProperty(key)) {
                    continue;
                }
                at = key.indexOf("\u0000");
                comp = at === -1 ? key : key.substring(0, at);
                layer = at === -1 ? "" : key.substring(at);
                moved[PGHas(renames, comp) ? renames[comp] + layer : key] = d.designed[key];
            }
            d.designed = moved;
        }

        if (!d.content) {
            return;
        }
        for (market in d.content) {
            if (!d.content.hasOwnProperty(market)) {
                continue;
            }
            for (variable in d.content[market]) {
                if (!d.content[market].hasOwnProperty(variable)) {
                    continue;
                }
                cell = d.content[market][variable];
                if (!cell || !cell.fit) {
                    continue;
                }
                fit = {};
                for (name in cell.fit) {
                    if (!cell.fit.hasOwnProperty(name)) {
                        continue;
                    }
                    fit[PGHas(renames, name) ? renames[name] : name] = cell.fit[name];
                }
                cell.fit = fit;
            }
        }
    }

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
                /* its font goes with it: a market that is not there
                   has no text to set */
                if (d.marketFonts) {
                    delete d.marketFonts[code];
                }
                if (d.marketFontsPS) {
                    delete d.marketFontsPS[code];
                }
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
                for (k = 0; k < markets.length; k++) {
                    delete d.copies[markets[k]];
                }

                /* The designed sizes belonged to comps that no longer
                   exist. Leaving them would hand a stale size to the next
                   localise, which rebuilds those comps from the source. */
                var key, comp;
                var how = PGName.scheme(d);
                if (!d.designed) {
                    d.designed = {};
                }
                for (key in d.designed) {
                    if (!d.designed.hasOwnProperty(key)) {
                        continue;
                    }
                    comp = key.split("\u0000")[0];
                    for (k = 0; k < markets.length; k++) {
                        if (PGName.carries(comp, markets[k], how)) {
                            delete d.designed[key];
                            break;
                        }
                    }
                }
            });

            return PGHost.ok({ removed: removed, markets: markets });
        });
    });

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
