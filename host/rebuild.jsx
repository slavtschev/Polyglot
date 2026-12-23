/*
    rebuild.jsx  -  a market's comps made again from the master (D-07).

    For when the master changes after the markets exist. The comps are
    copied again from the master as it is now, and what belongs to the
    market is put back in them: its words, files, pre-comps and font.
    What somebody changed by hand inside the old comps is not, and the
    panel says so before it asks for this.

    The new comps are finished before the old ones go. If anything stops
    it half way, what was made is taken out again and the market is as it
    was - a market with neither its old comps nor its new ones is the one
    outcome nobody can work with.

    One market per call, so one undo step, as localising is.
*/

(function () {

    PGHost.register("rebuildMarket", function (args) {
        var market = args ? String(args.market) : "";
        var data = PGStore.read();

        if (!has(data.markets, market)) {
            return PGHost.fail("'" + market + "' has not been localised yet.");
        }
        if (!PGLocalised.outputs().length) {
            return PGHost.fail("The master's output comps are not in this project any more, so there is nothing to rebuild from.");
        }

        return PGHost.undoGroup("Polyglot: rebuild " + market, function () {
            var kept = keepOrphans(market, data);
            var old = oldComps(market, data, kept);
            var there = compIds();
            var i;

            /* out of the way: a market's comps are found by their names */
            for (i = 0; i < old.length; i++) {
                old[i].comp.name = old[i].name + " (before)";
            }

            try {
                clearRecord(market, old);
                var made = PGLocalised.make(market);
                var said = putBack(market, data, kept);
                var used = handOver(old, there);
                removeAll(old, used);
                return PGHost.ok({
                    market: market,
                    comps: made.comps.length,
                    precomps: made.precomps.length,
                    words: said.texts,
                    files: said.files,
                    missing: said.missing,
                    left: used.stay
                });
            } catch (e) {
                takeBack(there, old, data);
                return PGHost.fail("'" + market + "' was not rebuilt, and is as it was. " + (e.message || e));
            }
        });
    });

    /* ---------- what goes ---------- */

    /* The market's own comps: the ones made from outputs, the copies on
       record, and whatever else in the market's folder those use. A comp
       somebody put in that folder by hand is not one of them. */
    function oldComps(market, data, kept) {
        var out = [];
        var seen = {};
        var comps = PGContent.marketComps(market);
        var mine = PGGet(data.copies, market) || {};
        var i, id, item;
        for (i = 0; i < comps.length; i++) {
            gather(comps[i], 0);
        }
        for (id in mine) {
            if (PGHas(mine, id)) {
                item = PGContent.itemById(mine[id]);
                if (item instanceof CompItem && PGLocalised.isIn(item, market)) {
                    gather(item, 0);
                }
            }
        }
        return out;

        function gather(comp, depth) {
            var j, source;
            if (depth > 12 || PGHas(seen, String(comp.id)) || PGHas(kept.ids, String(comp.id))) {
                return;
            }
            seen[String(comp.id)] = true;
            out.push({ comp: comp, name: comp.name });
            for (j = 1; j <= comp.numLayers; j++) {
                source = comp.layer(j).source;
                if (source && source instanceof CompItem && PGLocalised.isIn(source, market)) {
                    gather(source, depth + 1);
                }
            }
        }
    }

    /* A pre-comp chosen for this market and deleted since lives on only
       as the market's copy. It cannot be made again, so it is kept and
       put back as it is. */
    function keepOrphans(market, data) {
        var kept = { ids: {}, byName: {} };
        var comps = PGContent.marketComps(market);
        var mine = PGGet(data.content, market) || {};
        var i, j, v, cell, layers;
        for (i = 0; i < data.variables.length; i++) {
            v = data.variables[i];
            cell = PGGet(mine, v.name);
            if (v.type !== "Pre-comp" || !cell || !cell.comp || PGContent.itemById(cell.comp) instanceof CompItem) {
                continue;
            }
            for (j = 0; j < comps.length && !PGHas(kept.byName, v.name); j++) {
                layers = PGContent.markedLayers(comps[j], v.name, 0, {}, []);
                if (layers.length && layers[0].source instanceof CompItem) {
                    kept.byName[v.name] = layers[0].source;
                    keep(layers[0].source, 0);
                }
            }
        }
        return kept;

        function keep(comp, depth) {
            var k, source;
            if (depth > 12 || PGHas(kept.ids, String(comp.id))) {
                return;
            }
            kept.ids[String(comp.id)] = true;
            for (k = 1; k <= comp.numLayers; k++) {
                source = comp.layer(k).source;
                if (source && source instanceof CompItem && PGLocalised.isIn(source, market)) {
                    keep(source, depth + 1);
                }
            }
        }
    }

    /* What was known about comps that are going: their copies, what their
       layers were designed at, and how files sat in them. The market's
       files and pre-comps are taken out too, and written again as they
       go in, because a layer with one on record is not measured against
       the master's design (see knownOf in content.jsx). */
    function clearRecord(market, old) {
        PGStore.update(function (d) {
            var names = {};
            var ids = {};
            var mine = PGGet(d.content, market) || {};
            var i, k;
            for (i = 0; i < old.length; i++) {
                names[old[i].name] = true;
                ids[String(old[i].comp.id)] = true;
            }
            delete d.copies[market];
            for (k in d.designed) {
                if (PGHas(d.designed, k) && PGHas(names, k.split("\u0000")[0])) {
                    delete d.designed[k];
                }
            }
            for (k in d.placed) {
                if (PGHas(d.placed, k) && PGHas(ids, k.split(":")[0])) {
                    delete d.placed[k];
                }
            }
            for (i = 0; i < d.variables.length; i++) {
                if (d.variables[i].type !== "Text") {
                    delete mine[d.variables[i].name];
                }
            }
        });
    }

    /* ---------- what comes back ---------- */

    /* Pre-comps first, since they bring layers with them; then files;
       then the words, which reach every layer there is by then. */
    function putBack(market, data, kept) {
        var mine = PGGet(data.content, market) || {};
        var said = { touched: 0, enlarged: [], animated: [], fitted: 0, placed: {}, words: 0, scaled: [], copied: [],
            texts: 0, files: 0, missing: [] };
        var pass, i, v, cell, item, resolved, now;

        for (pass = 0; pass < 3; pass++) {
            for (i = 0; i < data.variables.length; i++) {
                v = data.variables[i];
                cell = PGGet(mine, v.name);
                if (pass === 0 && v.type === "Pre-comp" && cell) {
                    item = cell.comp ? PGContent.itemById(cell.comp) : null;
                    if (item instanceof CompItem) {
                        PGPrecomps.give(market, v, item, said, 0, null);
                        said.files++;
                    } else {
                        if (PGHas(kept.byName, v.name)) {
                            put(v, kept.byName[v.name], cell);
                            said.files++;
                        } else {
                            record(v.name, cell);
                            said.missing.push(cell.name || v.name);
                        }
                    }
                }
                if (pass === 1 && v.type === "Footage" && cell && cell.file) {
                    item = PGContent.itemForFile(String(cell.file), market);
                    if (item) {
                        put(v, item, cell);
                        said.files++;
                    } else {
                        record(v.name, cell);
                        said.missing.push(String(cell.file).split(/[\/\\]/).pop());
                    }
                }
                if (pass === 2 && v.type === "Text") {
                    now = PGStore.read();
                    resolved = PGContent.resolve(now.content, market, v.name, 0);
                    if (!resolved.loop && resolved.text) {
                        PGContent.writeInto(market, v.name, resolved.text, now);
                        said.texts++;
                    }
                }
            }
        }
        return said;

        function put(variable, source, was) {
            var d = PGStore.read();
            var scale;
            said.placed = {};
            scale = PGContent.placeInto(PGContent.marketComps(market), source, variable,
                PGGet(d.settings, variable.name) || {}, market, d, said);
            PGStore.update(function (s) {
                PGContent.notePlaced(s, said.placed);
            });
            was.scale = scale;
            record(variable.name, was);
        }

        function record(name, was) {
            PGStore.update(function (s) {
                if (!PGHas(s.content, market)) {
                    s.content[market] = {};
                }
                s.content[market][name] = was;
            });
        }
    }

    /* A comp of somebody's own that used one of the old ones is given
       the new one in its place. Where there is no new one - the master
       has lost that format or that precomp - the old one stays, since
       taking it out would leave a hole in their comp. */
    function handOver(old, there) {
        var going = {};
        var used = { ids: {}, stay: [] };
        var i, j, k, users, layer, next;
        for (i = 0; i < old.length; i++) {
            going[String(old[i].comp.id)] = true;
        }
        for (i = 0; i < old.length; i++) {
            users = old[i].comp.usedIn;
            for (j = 0; j < users.length; j++) {
                if (PGHas(going, String(users[j].id))) {
                    continue;
                }
                next = freshCalled(old[i].name, there);
                if (!next) {
                    stay(old[i], 0);
                    break;
                }
                for (k = 1; k <= users[j].numLayers; k++) {
                    layer = users[j].layer(k);
                    if (layer.source && layer.source.id === old[i].comp.id) {
                        layer.replaceSource(next, false);
                    }
                }
            }
        }
        return used;

        /* with everything inside it */
        function stay(entry, depth) {
            var m, n, source;
            if (depth > 12 || PGHas(used.ids, String(entry.comp.id))) {
                return;
            }
            used.ids[String(entry.comp.id)] = true;
            used.stay.push(entry.name);
            for (m = 1; m <= entry.comp.numLayers; m++) {
                source = entry.comp.layer(m).source;
                for (n = 0; source && n < old.length; n++) {
                    if (old[n].comp.id === source.id) {
                        stay(old[n], depth + 1);
                    }
                }
            }
        }
    }

    function freshCalled(name, there) {
        var proj = app.project;
        var i, item;
        for (i = 1; i <= proj.numItems; i++) {
            item = proj.item(i);
            if (item instanceof CompItem && item.name === name && !PGHas(there, String(item.id))) {
                return item;
            }
        }
        return null;
    }

    /* One that stays keeps "(before)" in its name, so it is never taken
       for the market's own. */
    function removeAll(old, used) {
        var i;
        for (i = 0; i < old.length; i++) {
            if (!PGHas(used.ids, String(old[i].comp.id))) {
                old[i].comp.remove();
            }
        }
    }

    /* ---------- if it stops half way ---------- */

    function takeBack(there, old, data) {
        var proj = app.project;
        var i;
        for (i = proj.numItems; i >= 1; i--) {
            if (proj.item(i) instanceof CompItem && !PGHas(there, String(proj.item(i).id))) {
                proj.item(i).remove();
            }
        }
        for (i = 0; i < old.length; i++) {
            old[i].comp.name = old[i].name;
        }
        PGStore.update(function (d) {
            var k;
            for (k in data) {
                if (PGHas(data, k)) {
                    d[k] = data[k];
                }
            }
        });
    }

    function compIds() {
        var proj = app.project;
        var out = {};
        var i;
        for (i = 1; i <= proj.numItems; i++) {
            if (proj.item(i) instanceof CompItem) {
                out[String(proj.item(i).id)] = true;
            }
        }
        return out;
    }

    function has(list, v) {
        var i;
        for (i = 0; i < list.length; i++) {
            if (list[i] === v) {
                return true;
            }
        }
        return false;
    }
}());
